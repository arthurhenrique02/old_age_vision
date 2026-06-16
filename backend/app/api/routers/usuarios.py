"""Endpoints de perfil, vínculos guardião e registro de dispositivo."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.middlewares.auth import get_current_user_id
from app.adapters.repositories.models import DispositivoModel, VinculoGuardiaoModel, UsuarioModel
from app.adapters.repositories.usuario_repository import SQLAlchemyUsuarioRepository
from app.core.database import get_db
from app.domain.entities.usuario import UserRole

router = APIRouter(prefix="/usuarios", tags=["usuarios"])


# ── Schemas ───────────────────────────────────────────────────────────────────

class VinculoRequest(BaseModel):
    guardiao_email: str


class VinculoResponse(BaseModel):
    vinculo_id: str
    idoso_id: str
    guardiao_id: str
    guardiao_nome: str
    guardiao_email: str
    ativo: bool
    criado_em: datetime


class DispositivoRequest(BaseModel):
    tipo: str = "smartphone"
    sistema_operacional: str | None = None
    modelo: str | None = None
    versao_app: str | None = None
    expo_push_token: str | None = None


class DispositivoResponse(BaseModel):
    dispositivo_id: str
    tipo: str
    sistema_operacional: str | None
    modelo: str | None
    versao_app: str | None
    expo_push_token: str | None
    conectado: bool
    confiavel: bool


# ── Perfil ────────────────────────────────────────────────────────────────────

class AtualizarPerfilRequest(BaseModel):
    nome: str | None = None
    telefone: str | None = None
    endereco: str | None = None


@router.patch("/me", status_code=status.HTTP_200_OK)
async def atualizar_perfil(
    body: AtualizarPerfilRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    repo = SQLAlchemyUsuarioRepository(db)
    usuario = await repo.buscar_por_id(user_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

    if body.nome is not None:
        usuario.nome = body.nome
    if body.telefone is not None:
        usuario.telefone = body.telefone
    if body.endereco is not None:
        usuario.endereco = body.endereco

    await repo.atualizar(usuario)
    await db.commit()
    return {"mensagem": "Perfil atualizado com sucesso."}


# ── Vínculos guardião ─────────────────────────────────────────────────────────

@router.post("/me/vinculos", response_model=VinculoResponse, status_code=status.HTTP_201_CREATED)
async def criar_vinculo(
    body: VinculoRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> VinculoResponse:
    """Idoso vincula um guardião (familiar/cuidador) pelo e-mail."""
    repo = SQLAlchemyUsuarioRepository(db)

    solicitante = await repo.buscar_por_id(user_id)
    if not solicitante or solicitante.papel != UserRole.IDOSO:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Apenas usuários com papel 'idoso' podem criar vínculos de guardião.",
        )

    guardiao = await repo.buscar_por_email(body.guardiao_email)
    if not guardiao:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guardião não encontrado com esse e-mail.",
        )
    if guardiao.papel not in (UserRole.FAMILIAR, UserRole.CUIDADOR):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="O usuário indicado não possui papel de familiar ou cuidador.",
        )
    if guardiao.usuario_id == user_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Não é possível vincular a si mesmo.",
        )

    # Verifica se vínculo ativo já existe
    existing = await db.execute(
        select(VinculoGuardiaoModel).where(
            VinculoGuardiaoModel.idoso_id == user_id,
            VinculoGuardiaoModel.guardiao_id == guardiao.usuario_id,
            VinculoGuardiaoModel.ativo == True,  # noqa: E712
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vínculo já existe.",
        )

    vinculo = VinculoGuardiaoModel(
        vinculo_id=str(uuid.uuid4()),
        idoso_id=user_id,
        guardiao_id=guardiao.usuario_id,
        ativo=True,
        criado_em=datetime.utcnow(),
    )
    db.add(vinculo)
    await db.commit()
    await db.refresh(vinculo)

    return VinculoResponse(
        vinculo_id=vinculo.vinculo_id,
        idoso_id=vinculo.idoso_id,
        guardiao_id=vinculo.guardiao_id,
        guardiao_nome=guardiao.nome,
        guardiao_email=guardiao.email,
        ativo=vinculo.ativo,
        criado_em=vinculo.criado_em,
    )


@router.get("/me/vinculos", response_model=list[VinculoResponse])
async def listar_vinculos(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[VinculoResponse]:
    """Retorna vínculos do idoso (como idoso) ou pacientes monitorados (como guardião)."""
    result = await db.execute(
        select(VinculoGuardiaoModel).where(
            (VinculoGuardiaoModel.idoso_id == user_id) | (VinculoGuardiaoModel.guardiao_id == user_id),
            VinculoGuardiaoModel.ativo == True,  # noqa: E712
        )
    )
    vinculos = result.scalars().all()

    repo = SQLAlchemyUsuarioRepository(db)
    resposta = []
    for v in vinculos:
        outro_id = v.guardiao_id if v.idoso_id == user_id else v.idoso_id
        outro = await repo.buscar_por_id(outro_id)
        if outro:
            resposta.append(
                VinculoResponse(
                    vinculo_id=v.vinculo_id,
                    idoso_id=v.idoso_id,
                    guardiao_id=v.guardiao_id,
                    guardiao_nome=outro.nome,
                    guardiao_email=outro.email,
                    ativo=v.ativo,
                    criado_em=v.criado_em,
                )
            )
    return resposta


@router.delete("/me/vinculos/{vinculo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remover_vinculo(
    vinculo_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        select(VinculoGuardiaoModel).where(VinculoGuardiaoModel.vinculo_id == vinculo_id)
    )
    vinculo = result.scalar_one_or_none()
    if not vinculo or vinculo.idoso_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vínculo não encontrado.")
    vinculo.ativo = False
    await db.commit()


# ── Dispositivos ──────────────────────────────────────────────────────────────

@router.post("/me/dispositivos", response_model=DispositivoResponse, status_code=status.HTTP_201_CREATED)
async def registrar_dispositivo(
    body: DispositivoRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> DispositivoResponse:
    tipo_valido = {"tablet", "smartphone"}
    if body.tipo not in tipo_valido:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"tipo deve ser um de: {tipo_valido}",
        )

    # Atualiza push token se dispositivo com mesmo modelo já existe
    if body.modelo and body.expo_push_token:
        existing_result = await db.execute(
            select(DispositivoModel).where(
                DispositivoModel.usuario_id == user_id,
                DispositivoModel.modelo == body.modelo,
            )
        )
        existing = existing_result.scalar_one_or_none()
        if existing:
            existing.expo_push_token = body.expo_push_token
            existing.versao_app = body.versao_app
            existing.conectado = True
            await db.commit()
            await db.refresh(existing)
            return DispositivoResponse(
                dispositivo_id=existing.dispositivo_id,
                tipo=existing.tipo,
                sistema_operacional=existing.sistema_operacional,
                modelo=existing.modelo,
                versao_app=existing.versao_app,
                expo_push_token=existing.expo_push_token,
                conectado=existing.conectado,
                confiavel=existing.confiavel,
            )

    dispositivo = DispositivoModel(
        dispositivo_id=str(uuid.uuid4()),
        usuario_id=user_id,
        tipo=body.tipo,
        sistema_operacional=body.sistema_operacional,
        modelo=body.modelo,
        versao_app=body.versao_app,
        expo_push_token=body.expo_push_token,
        conectado=True,
        confiavel=False,
    )
    db.add(dispositivo)
    await db.commit()
    await db.refresh(dispositivo)

    return DispositivoResponse(
        dispositivo_id=dispositivo.dispositivo_id,
        tipo=dispositivo.tipo,
        sistema_operacional=dispositivo.sistema_operacional,
        modelo=dispositivo.modelo,
        versao_app=dispositivo.versao_app,
        expo_push_token=dispositivo.expo_push_token,
        conectado=dispositivo.conectado,
        confiavel=dispositivo.confiavel,
    )


@router.get("/me/dispositivos", response_model=list[DispositivoResponse])
async def listar_dispositivos(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[DispositivoResponse]:
    result = await db.execute(
        select(DispositivoModel).where(
            DispositivoModel.usuario_id == user_id,
            DispositivoModel.conectado == True,  # noqa: E712
        )
    )
    dispositivos = result.scalars().all()
    return [
        DispositivoResponse(
            dispositivo_id=d.dispositivo_id,
            tipo=d.tipo,
            sistema_operacional=d.sistema_operacional,
            modelo=d.modelo,
            versao_app=d.versao_app,
            expo_push_token=d.expo_push_token,
            conectado=d.conectado,
            confiavel=d.confiavel,
        )
        for d in dispositivos
    ]
