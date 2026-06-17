"""Endpoints de sincronização offline-first (T2.4).

Estratégia: last-write-wins por `atualizado_em`. Cada push do mobile é
idempotente — reenviar o mesmo entidade_id não duplica: se o registro já
existe no servidor com `atualizado_em` mais recente que o payload recebido,
o servidor mantém sua versão (o cliente vence apenas se for "mais novo").
"""

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.middlewares.auth import get_current_user_id
from app.adapters.repositories.models import (
    EventoRiscoModel,
    ImagemModel,
    LembreteModel,
    MensagemModel,
)
from app.core.database import get_db

router = APIRouter(prefix="/sync", tags=["sync"])

Entidade = Literal["lembrete", "mensagem", "evento_risco", "imagem"]
Operacao = Literal["criar", "atualizar", "excluir"]

# Entidades sem coluna atualizado_em — não participam do last-write-wins,
# apenas criação idempotente (não são editadas pelo cliente após captura).
_SEM_ATUALIZADO_EM = {"imagem"}

_MODELOS: dict[str, type] = {
    "lembrete": LembreteModel,
    "mensagem": MensagemModel,
    "evento_risco": EventoRiscoModel,
    "imagem": ImagemModel,
}

_PK: dict[str, str] = {
    "lembrete": "lembrete_id",
    "mensagem": "mensagem_id",
    "evento_risco": "evento_id",
    "imagem": "imagem_id",
}


class SyncPushRequest(BaseModel):
    entidade: Entidade
    entidade_id: str
    operacao: Operacao
    payload: dict[str, Any]


class SyncPushResponse(BaseModel):
    status: Literal["aplicado", "ignorado_mais_recente_no_servidor"]
    entidade_id: str


def _parse_datetime(value: Any) -> datetime:
    if isinstance(value, datetime):
        return value
    return datetime.fromisoformat(str(value).replace("Z", "+00:00")).replace(tzinfo=None)


@router.post("/push", response_model=SyncPushResponse, status_code=status.HTTP_200_OK)
async def push(
    body: SyncPushRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> SyncPushResponse:
    model_cls = _MODELOS.get(body.entidade)
    pk_field = _PK.get(body.entidade)
    if not model_cls or not pk_field:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Entidade desconhecida.")

    payload = dict(body.payload)
    payload.setdefault("usuario_id", user_id)
    payload[pk_field] = body.entidade_id

    sem_versionamento = body.entidade in _SEM_ATUALIZADO_EM
    if not sem_versionamento:
        cliente_atualizado_em = _parse_datetime(payload.get("atualizado_em", datetime.utcnow()))
        payload["atualizado_em"] = cliente_atualizado_em

    result = await db.execute(
        select(model_cls).where(getattr(model_cls, pk_field) == body.entidade_id)
    )
    existente = result.scalar_one_or_none()

    if body.operacao == "excluir":
        if not existente:
            return SyncPushResponse(status="aplicado", entidade_id=body.entidade_id)
        if body.entidade == "lembrete":
            existente.excluido = True
            existente.atualizado_em = cliente_atualizado_em
            await db.commit()
            return SyncPushResponse(status="aplicado", entidade_id=body.entidade_id)
        await db.delete(existente)
        await db.commit()
        return SyncPushResponse(status="aplicado", entidade_id=body.entidade_id)

    if existente:
        if sem_versionamento:
            # Já existe e não é versionada (ex.: imagem) — reenvio idempotente, sem alterar.
            return SyncPushResponse(status="aplicado", entidade_id=body.entidade_id)
        servidor_atualizado_em = getattr(existente, "atualizado_em", None)
        if servidor_atualizado_em and servidor_atualizado_em >= cliente_atualizado_em:
            # Last-write-wins: servidor já tem versão igual ou mais recente.
            return SyncPushResponse(
                status="ignorado_mais_recente_no_servidor", entidade_id=body.entidade_id
            )
        for campo, valor in payload.items():
            if hasattr(existente, campo):
                setattr(existente, campo, valor)
        await db.commit()
        return SyncPushResponse(status="aplicado", entidade_id=body.entidade_id)

    # Criação (idempotente: id vem do cliente, normalmente um uuid gerado offline)
    campos_validos = {c.key for c in model_cls.__table__.columns}
    novo = model_cls(**{k: v for k, v in payload.items() if k in campos_validos})
    db.add(novo)
    await db.commit()
    return SyncPushResponse(status="aplicado", entidade_id=body.entidade_id)


class SyncPullResponse(BaseModel):
    lembretes: list[dict[str, Any]]
    mensagens: list[dict[str, Any]]
    eventos_risco: list[dict[str, Any]]
    imagens: list[dict[str, Any]]
    sincronizado_em: datetime


@router.get("/pull", response_model=SyncPullResponse)
async def pull(
    desde: datetime | None = None,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> SyncPullResponse:
    """Retorna alterações do servidor desde o último timestamp de sync do cliente."""
    marco = desde or datetime(1970, 1, 1)

    lembretes_result = await db.execute(
        select(LembreteModel).where(
            LembreteModel.usuario_id == user_id,
            LembreteModel.atualizado_em > marco,
        )
    )
    mensagens_result = await db.execute(
        select(MensagemModel).where(
            (MensagemModel.remetente_id == user_id) | (MensagemModel.destinatario_id == user_id),
            MensagemModel.atualizado_em > marco,
        )
    )
    eventos_result = await db.execute(
        select(EventoRiscoModel).where(
            EventoRiscoModel.usuario_id == user_id,
            EventoRiscoModel.atualizado_em > marco,
        )
    )
    # Imagens não têm atualizado_em (write-once); usamos capturada_em para o pull.
    imagens_result = await db.execute(
        select(ImagemModel).where(
            ImagemModel.usuario_id == user_id,
            ImagemModel.capturada_em > marco,
        )
    )

    def _serialize(obj: Any) -> dict[str, Any]:
        return {c.key: getattr(obj, c.key) for c in obj.__table__.columns}

    return SyncPullResponse(
        lembretes=[_serialize(o) for o in lembretes_result.scalars().all()],
        mensagens=[_serialize(o) for o in mensagens_result.scalars().all()],
        eventos_risco=[_serialize(o) for o in eventos_result.scalars().all()],
        imagens=[_serialize(o) for o in imagens_result.scalars().all()],
        sincronizado_em=datetime.utcnow(),
    )
