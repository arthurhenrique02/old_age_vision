"""Envio e listagem de Mensagens (T6.1–T6.5).

A mensagem é persistida imediatamente (online) e também flui pelo outbox para
sincronização offline (T6.3 — o mobile enfileira no outbox quando offline,
e a mensagem é enviada ao reconectar via /sync/push).

T6.2 — após salvar, dispara push notification ao destinatário via Expo Push
API. Falhas de push são silenciosas e não afetam a resposta 201.

T6.5 — endpoint especial POST /mensagens/ajuda: envia uma mensagem de
emergência para TODOS os guardiões ativos do idoso.
"""

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.push.expo_push_adapter import enviar_push
from app.adapters.repositories.models import (
    DispositivoModel,
    MensagemModel,
    VinculoGuardiaoModel,
)
from app.api.middlewares.auth import get_current_user_id
from app.core.database import get_db

router = APIRouter(prefix="/mensagens", tags=["mensagens"])

Canal = Literal["chat", "lembrete", "alerta"]
Contexto = Literal["medicacao", "consulta", "objeto", "geral"]


class MensagemRequest(BaseModel):
    destinatario_id: str
    canal: Canal = "chat"
    conteudo: str
    contexto: Contexto = "geral"
    imagem_relacionada_id: str | None = None


class MensagemResponse(BaseModel):
    mensagem_id: str
    remetente_id: str
    destinatario_id: str
    canal: str
    conteudo: str
    enviada_em: datetime
    lida: bool
    contexto: str
    imagem_relacionada_id: str | None


def _to_response(m: MensagemModel) -> MensagemResponse:
    return MensagemResponse(
        mensagem_id=m.mensagem_id,
        remetente_id=m.remetente_id,
        destinatario_id=m.destinatario_id,
        canal=m.canal,
        conteudo=m.conteudo,
        enviada_em=m.enviada_em,
        lida=m.lida,
        contexto=m.contexto,
        imagem_relacionada_id=m.imagem_relacionada_id,
    )


async def _push_tokens_de(user_id: str, db: AsyncSession) -> list[str]:
    result = await db.execute(
        select(DispositivoModel.expo_push_token).where(
            DispositivoModel.usuario_id == user_id,
            DispositivoModel.conectado == True,  # noqa: E712
            DispositivoModel.expo_push_token.isnot(None),
        )
    )
    return [t for (t,) in result.all() if t]


@router.post("", response_model=MensagemResponse, status_code=status.HTTP_201_CREATED)
async def enviar_mensagem(
    body: MensagemRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> MensagemResponse:
    if not body.conteudo.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="O conteúdo da mensagem não pode ser vazio.",
        )
    mensagem = MensagemModel(
        mensagem_id=str(uuid.uuid4()),
        remetente_id=user_id,
        destinatario_id=body.destinatario_id,
        canal=body.canal,
        conteudo=body.conteudo,
        lida=False,
        contexto=body.contexto,
        imagem_relacionada_id=body.imagem_relacionada_id,
    )
    db.add(mensagem)
    await db.commit()
    await db.refresh(mensagem)

    # T6.2 — push best-effort ao destinatário
    tokens = await _push_tokens_de(body.destinatario_id, db)
    await enviar_push(tokens, titulo="Nova mensagem", corpo=body.conteudo[:200])

    return _to_response(mensagem)


@router.get("", response_model=list[MensagemResponse])
async def listar_mensagens(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[MensagemResponse]:
    """Retorna todas as mensagens em que o usuário é remetente ou destinatário."""
    result = await db.execute(
        select(MensagemModel)
        .where(
            (MensagemModel.remetente_id == user_id)
            | (MensagemModel.destinatario_id == user_id)
        )
        .order_by(MensagemModel.enviada_em.desc())
    )
    return [_to_response(m) for m in result.scalars().all()]


@router.patch("/{mensagem_id}/lida", status_code=status.HTTP_200_OK)
async def marcar_lida(
    mensagem_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await db.execute(
        select(MensagemModel).where(MensagemModel.mensagem_id == mensagem_id)
    )
    mensagem = result.scalar_one_or_none()
    if not mensagem or mensagem.destinatario_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mensagem não encontrada.")
    mensagem.lida = True
    await db.commit()
    return {"mensagem_id": mensagem_id, "lida": True}


class AjudaRequest(BaseModel):
    conteudo: str = "Preciso de ajuda!"


@router.post("/ajuda", response_model=list[MensagemResponse], status_code=status.HTTP_201_CREATED)
async def pedir_ajuda(
    body: AjudaRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[MensagemResponse]:
    """T6.5 — Botão grande de ajuda: envia mensagem de alerta para TODOS os
    guardiões ativos do idoso e dispara push notification para cada um."""
    result = await db.execute(
        select(VinculoGuardiaoModel).where(
            VinculoGuardiaoModel.idoso_id == user_id,
            VinculoGuardiaoModel.ativo == True,  # noqa: E712
        )
    )
    vinculos = result.scalars().all()

    if not vinculos:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Nenhum guardião cadastrado. Cadastre um familiar ou cuidador primeiro.",
        )

    criadas: list[MensagemModel] = []
    for vinculo in vinculos:
        mensagem = MensagemModel(
            mensagem_id=str(uuid.uuid4()),
            remetente_id=user_id,
            destinatario_id=vinculo.guardiao_id,
            canal="alerta",
            conteudo=body.conteudo,
            lida=False,
            contexto="geral",
        )
        db.add(mensagem)
        criadas.append(mensagem)

    await db.commit()

    # Push para cada guardião
    for vinculo in vinculos:
        tokens = await _push_tokens_de(vinculo.guardiao_id, db)
        await enviar_push(
            tokens,
            titulo="🚨 Pedido de Ajuda",
            corpo=body.conteudo,
            dados={"tipo": "ajuda", "idoso_id": user_id},
        )

    return [_to_response(m) for m in criadas]
