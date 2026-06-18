import json
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ValidationError

from app.adapters.ia.factory import get_inference_adapter
from app.api.middlewares.auth import get_current_user_id
from app.domain.ports.model_inference_port import ModelInferencePort

router = APIRouter(prefix="/assistant", tags=["assistant"])


class ChatRequest(BaseModel):
    messages: list[dict[str, str]]  # [{"role": "user"|"assistant", "content": "..."}]
    max_new_tokens: int = 512


@router.post("/chat")
async def chat_stream(
    body: ChatRequest,
    _user_id: str = Depends(get_current_user_id),
    ai: ModelInferencePort = Depends(get_inference_adapter),
) -> StreamingResponse:
    """Endpoint de chat com streaming SSE (RNF02 < 3s via tokens incrementais)."""

    async def token_generator():
        try:
            async for token in ai.chat_stream(body.messages, body.max_new_tokens):
                yield f"data: {token}\n\n"
        except Exception:
            # T4.7 — resiliência: rate limit/timeout do provedor não derruba o
            # stream; o cliente recebe um aviso e pode cair para o fallback local.
            from app.adapters.ia.rules_adapter import RulesAdapter

            fallback = RulesAdapter()
            async for token in fallback.chat_stream(body.messages, body.max_new_tokens):
                yield f"data: {token}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(token_generator(), media_type="text/event-stream")


# T4.4 — Saída estruturada para extração ---------------------------------

_LEMBRETE_SCHEMA = {
    "type": "object",
    "properties": {
        "titulo": {"type": "string"},
        "dataHora": {"type": "string", "description": "ISO 8601"},
        "categoria": {"type": "string", "description": "geral|medicacao|consulta|tarefa"},
        "recorrencia": {"type": "string", "description": "nenhuma|diaria|semanal|mensal"},
    },
    "required": ["titulo"],
}

_CONTEXTO_MENSAGEM_SCHEMA = {
    "type": "object",
    "properties": {
        "contexto": {"type": "string", "description": "medicacao|consulta|objeto|geral"},
    },
    "required": ["contexto"],
}


class LembreteExtraido(BaseModel):
    titulo: str
    dataHora: str | None = None
    categoria: str = "geral"
    recorrencia: str | None = None


class ContextoMensagem(BaseModel):
    contexto: Literal["medicacao", "consulta", "objeto", "geral"] = "geral"


class ExtractRequest(BaseModel):
    texto: str
    tipo: Literal["lembrete", "contexto_mensagem"]


class ExtractResponse(BaseModel):
    tipo: str
    dados: dict[str, Any]


@router.post("/extract", response_model=ExtractResponse)
async def extract_structured(
    body: ExtractRequest,
    _user_id: str = Depends(get_current_user_id),
    ai: ModelInferencePort = Depends(get_inference_adapter),
) -> ExtractResponse:
    """Extrai campos estruturados via constrained decoding/prompting (T4.4).

    Usado para gerar lembretes a partir de texto/OCR (fase-5, T5.3) e para
    classificar o contexto de mensagens (fase-6). Valida com pydantic e tenta
    novamente uma vez antes de desistir, devolvendo um resultado vazio seguro.
    """
    if body.tipo == "lembrete":
        schema, modelo = _LEMBRETE_SCHEMA, LembreteExtraido
        prompt = (
            "Extraia um lembrete a partir do texto a seguir. "
            f"Texto: \"{body.texto}\""
        )
    else:
        schema, modelo = _CONTEXTO_MENSAGEM_SCHEMA, ContextoMensagem
        prompt = (
            "Classifique o contexto da mensagem a seguir em uma das categorias "
            f"medicacao, consulta, objeto ou geral. Mensagem: \"{body.texto}\""
        )

    ultimo_erro: Exception | None = None
    for _tentativa in range(2):
        try:
            bruto = await ai.extract_structured(prompt, schema)
            validado = modelo.model_validate(bruto)
            return ExtractResponse(tipo=body.tipo, dados=validado.model_dump())
        except (ValidationError, json.JSONDecodeError, KeyError) as exc:
            ultimo_erro = exc
            continue
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning("extract_structured: provedor falhou (%s), tentando fallback", exc)
            ultimo_erro = exc
            break

    # Fallback: tenta com RulesAdapter antes de desistir
    from app.adapters.ia.rules_adapter import RulesAdapter
    try:
        bruto = await RulesAdapter().extract_structured(prompt, schema)
        validado = modelo.model_validate(bruto)
        return ExtractResponse(tipo=body.tipo, dados=validado.model_dump())
    except (ValidationError, json.JSONDecodeError, KeyError) as exc:
        ultimo_erro = exc

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=f"Não foi possível extrair dados estruturados: {ultimo_erro}",
    )


# T4.5 — Visão com VLM aberto (descrição rica online) ----------------------


class DescribeImageRequest(BaseModel):
    image_b64: str
    prompt: str = "Descreva esta imagem de forma simples e objetiva, em português do Brasil."


class DescribeImageResponse(BaseModel):
    descricao: str


@router.post("/describe-image", response_model=DescribeImageResponse)
async def describe_image(
    body: DescribeImageRequest,
    _user_id: str = Depends(get_current_user_id),
    ai: ModelInferencePort = Depends(get_inference_adapter),
) -> DescribeImageResponse:
    """Enriquece a análise on-device (ML Kit) com descrição de um VLM aberto
    quando online (T4.5). Offline, o app usa apenas o resultado do ML Kit —
    este endpoint não é chamado nesse caso."""
    try:
        descricao = await ai.describe_image(body.image_b64, body.prompt)
    except Exception:
        descricao = ""
    return DescribeImageResponse(descricao=descricao)
