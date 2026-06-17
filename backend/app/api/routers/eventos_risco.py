"""Endpoints de EventoRisco (T7.3/T7.4 — histórico de anomalias detectadas).

Os eventos são criados principalmente pelo mobile via /sync/push (outbox),
mas este router expõe:
  - GET /eventos-risco — histórico do idoso autenticado
  - PATCH /eventos-risco/{id}/falso-positivo — marca evento como falso positivo
    (T7.5 FA1)

Guardiões também podem consultar eventos de idosos que monitoram via vínculo.
"""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.repositories.models import EventoRiscoModel, VinculoGuardiaoModel
from app.api.middlewares.auth import get_current_user_id
from app.core.database import get_db

router = APIRouter(prefix="/eventos-risco", tags=["eventos_risco"])


class EventoRiscoResponse(BaseModel):
    evento_id: str
    usuario_id: str
    tipo: str
    confianca: float
    frames_confirmacao: int
    detectado_em: datetime
    notificado_em: datetime | None
    falso_positivo: bool


def _to_response(m: EventoRiscoModel) -> EventoRiscoResponse:
    return EventoRiscoResponse(
        evento_id=m.evento_id,
        usuario_id=m.usuario_id,
        tipo=m.tipo,
        confianca=m.confianca,
        frames_confirmacao=m.frames_confirmacao,
        detectado_em=m.detectado_em,
        notificado_em=m.notificado_em,
        falso_positivo=m.falso_positivo,
    )


@router.get("", response_model=list[EventoRiscoResponse])
async def listar_eventos(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[EventoRiscoResponse]:
    """Retorna eventos do próprio idoso OU de idosos monitorados pelo guardião."""
    # Eventos próprios
    proprios = await db.execute(
        select(EventoRiscoModel)
        .where(EventoRiscoModel.usuario_id == user_id)
        .order_by(EventoRiscoModel.detectado_em.desc())
        .limit(200)
    )
    resultados = list(proprios.scalars().all())

    # Eventos dos idosos vinculados (guardião monitorando)
    vinculos_result = await db.execute(
        select(VinculoGuardiaoModel).where(
            VinculoGuardiaoModel.guardiao_id == user_id,
            VinculoGuardiaoModel.ativo == True,  # noqa: E712
        )
    )
    for vinculo in vinculos_result.scalars().all():
        monitored = await db.execute(
            select(EventoRiscoModel)
            .where(EventoRiscoModel.usuario_id == vinculo.idoso_id)
            .order_by(EventoRiscoModel.detectado_em.desc())
            .limit(50)
        )
        resultados.extend(monitored.scalars().all())

    resultados.sort(key=lambda e: e.detectado_em, reverse=True)
    return [_to_response(e) for e in resultados]


@router.patch("/{evento_id}/falso-positivo", status_code=status.HTTP_200_OK)
async def marcar_falso_positivo(
    evento_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """T7.5 FA1 — usuário/guardião confirma que o evento foi falso positivo."""
    result = await db.execute(
        select(EventoRiscoModel).where(EventoRiscoModel.evento_id == evento_id)
    )
    evento = result.scalar_one_or_none()
    if not evento:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evento não encontrado.")
    if evento.usuario_id != user_id:
        # Também permite que guardião marque — verifica vínculo
        vinculo_result = await db.execute(
            select(VinculoGuardiaoModel).where(
                VinculoGuardiaoModel.idoso_id == evento.usuario_id,
                VinculoGuardiaoModel.guardiao_id == user_id,
                VinculoGuardiaoModel.ativo == True,  # noqa: E712
            )
        )
        if not vinculo_result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Sem permissão para alterar este evento.",
            )
    evento.falso_positivo = True
    await db.commit()
    return {"evento_id": evento_id, "falso_positivo": True}
