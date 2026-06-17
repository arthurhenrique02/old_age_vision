"""CRUD de Lembrete (T5.1) + regras de fluxo (T5.4).

Complementar ao /sync (que existe para a fila offline-first do outbox): este
router serve chamadas diretas — usado pela Home (fase-8) e por integrações
que não passam pelo fluxo de captura offline, além de validar regras de
negócio (duplicado, horário padrão) no momento da criação.
"""

from datetime import datetime, time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.repositories.models import LembreteModel
from app.api.middlewares.auth import get_current_user_id
from app.core.database import get_db

router = APIRouter(prefix="/lembretes", tags=["lembretes"])

Categoria = Literal["medicacao", "consulta", "alimentacao", "geral"]
Origem = Literal["manual", "ocr", "ia"]

# FA2 — sugestão de horário padrão quando o usuário/IA não informa um.
_HORARIO_PADRAO = time(9, 0)


class LembreteRequest(BaseModel):
    titulo: str
    descricao: str | None = None
    categoria: Categoria = "geral"
    data_hora: datetime | None = None
    recorrencia: str | None = None
    origem: Origem = "manual"
    forcar_duplicado: bool = False


class LembreteResponse(BaseModel):
    lembrete_id: str
    usuario_id: str
    titulo: str
    descricao: str | None
    categoria: str
    data_hora: datetime
    recorrencia: str | None
    origem: str
    notificado: bool
    criado_em: datetime


def _to_response(m: LembreteModel) -> LembreteResponse:
    return LembreteResponse(
        lembrete_id=m.lembrete_id,
        usuario_id=m.usuario_id,
        titulo=m.titulo,
        descricao=m.descricao,
        categoria=m.categoria,
        data_hora=m.data_hora,
        recorrencia=m.recorrencia,
        origem=m.origem,
        notificado=m.notificado,
        criado_em=m.criado_em,
    )


@router.get("", response_model=list[LembreteResponse])
async def listar_lembretes(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[LembreteResponse]:
    result = await db.execute(
        select(LembreteModel)
        .where(LembreteModel.usuario_id == user_id, LembreteModel.excluido == False)  # noqa: E712
        .order_by(LembreteModel.data_hora.asc())
    )
    return [_to_response(m) for m in result.scalars().all()]


@router.post("", response_model=LembreteResponse, status_code=status.HTTP_201_CREATED)
async def criar_lembrete(
    body: LembreteRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> LembreteResponse:
    """Cria lembrete aplicando as regras de fluxo (T5.4):

    - FA1: se já existir um lembrete com o mesmo título no mesmo dia, exige
      confirmação explícita (`forcar_duplicado=true`) para evitar duplicidade
      acidental — sobretudo quando a origem é IA/OCR.
    - FA2: se `data_hora` não for informada, usa um horário padrão (09:00) no
      dia seguinte, para que o usuário sempre tenha algo editável.
    """
    data_hora = body.data_hora or datetime.combine(
        (datetime.utcnow() + timedelta(days=1)).date(), _HORARIO_PADRAO
    )

    if not body.forcar_duplicado:
        inicio_dia = datetime.combine(data_hora.date(), time.min)
        fim_dia = datetime.combine(data_hora.date(), time.max)
        duplicado = await db.execute(
            select(LembreteModel).where(
                LembreteModel.usuario_id == user_id,
                LembreteModel.titulo == body.titulo,
                LembreteModel.excluido == False,  # noqa: E712
                LembreteModel.data_hora >= inicio_dia,
                LembreteModel.data_hora <= fim_dia,
            )
        )
        if duplicado.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Já existe um lembrete com este título neste dia. "
                "Envie forcar_duplicado=true para criar mesmo assim.",
            )

    lembrete = LembreteModel(
        usuario_id=user_id,
        titulo=body.titulo,
        descricao=body.descricao,
        categoria=body.categoria,
        data_hora=data_hora,
        recorrencia=body.recorrencia,
        origem=body.origem,
    )
    db.add(lembrete)
    await db.commit()
    await db.refresh(lembrete)
    return _to_response(lembrete)


@router.delete("/{lembrete_id}", status_code=status.HTTP_204_NO_CONTENT)
async def excluir_lembrete(
    lembrete_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(select(LembreteModel).where(LembreteModel.lembrete_id == lembrete_id))
    lembrete = result.scalar_one_or_none()
    if not lembrete or lembrete.usuario_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lembrete não encontrado.")
    lembrete.excluido = True
    await db.commit()
