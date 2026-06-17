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


# ── Dispositivo confiável (T1.6 FA3) ────────────────────────────────────────


@router.patch("/dispositivos/{dispositivo_id}/confiavel", status_code=status.HTTP_200_OK)
async def marcar_dispositivo_confiavel(
    dispositivo_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """T1.6 FA3 — guardião marca dispositivo do idoso como confiável.

    O guardião precisa ter vínculo ativo com o idoso dono do dispositivo.
    """
    result = await db.execute(
        select(DispositivoModel).where(DispositivoModel.dispositivo_id == dispositivo_id)
    )
    dispositivo = result.scalar_one_or_none()
    if not dispositivo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo não encontrado.")

    # O próprio dono pode marcar como confiável
    if dispositivo.usuario_id == user_id:
        dispositivo.confiavel = True
        await db.commit()
        return {"dispositivo_id": dispositivo_id, "confiavel": True}

    # Caso contrário, precisa ser um guardião vinculado ao dono do dispositivo
    vinculo_result = await db.execute(
        select(VinculoGuardiaoModel).where(
            VinculoGuardiaoModel.idoso_id == dispositivo.usuario_id,
            VinculoGuardiaoModel.guardiao_id == user_id,
            VinculoGuardiaoModel.ativo == True,  # noqa: E712
        )
    )
    if not vinculo_result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sem permissão para aprovar este dispositivo.",
        )

    dispositivo.confiavel = True
    await db.commit()
    return {"dispositivo_id": dispositivo_id, "confiavel": True}


@router.get("/monitorados/{idoso_id}/dispositivos", response_model=list[DispositivoResponse])
async def listar_dispositivos_do_idoso(
    idoso_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> list[DispositivoResponse]:
    """Guardião lista dispositivos do idoso que monitora (para aprovar confiança)."""
    vinculo_result = await db.execute(
        select(VinculoGuardiaoModel).where(
            VinculoGuardiaoModel.idoso_id == idoso_id,
            VinculoGuardiaoModel.guardiao_id == user_id,
            VinculoGuardiaoModel.ativo == True,  # noqa: E712
        )
    )
    if not vinculo_result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sem vínculo ativo com este idoso.",
        )
    result = await db.execute(
        select(DispositivoModel).where(DispositivoModel.usuario_id == idoso_id)
    )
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
        for d in result.scalars().all()
    ]


# ── LGPD — Consentimento e Exclusão de Dados (T9.3) ─────────────────────────


@router.post("/me/lgpd/consentimento", status_code=status.HTTP_200_OK)
async def registrar_consentimento(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """T9.3 — Registra consentimento LGPD do usuário para tratamento de dados."""
    result = await db.execute(select(UsuarioModel).where(UsuarioModel.usuario_id == user_id))
    usuario = result.scalar_one_or_none()
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")
    usuario.consentimento_lgpd = True
    usuario.consentimento_em = datetime.utcnow()
    await db.commit()
    return {"consentimento_lgpd": True, "consentimento_em": usuario.consentimento_em.isoformat()}


@router.delete("/me/lgpd/revogar", status_code=status.HTTP_200_OK)
async def revogar_consentimento(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """T9.3 — Revoga o consentimento LGPD. Dados são retidos por 30 dias antes
    da exclusão definitiva, conforme legislação."""
    result = await db.execute(select(UsuarioModel).where(UsuarioModel.usuario_id == user_id))
    usuario = result.scalar_one_or_none()
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")
    usuario.consentimento_lgpd = False
    usuario.consentimento_em = None
    await db.commit()
    return {"consentimento_lgpd": False, "mensagem": "Consentimento revogado. Seus dados serão excluídos em até 30 dias."}


@router.delete("/me/lgpd/excluir-dados", status_code=status.HTTP_200_OK)
async def excluir_dados_pessoais(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """T9.3 — Exclusão imediata de todos os dados do usuário (LGPD Art. 18).

    Remove lembretes, mensagens, eventos de risco, imagens (metadados) e
    dispositivos. O usuário fica com `ativo=False` e dados pessoais anonimizados.
    """
    from app.adapters.repositories.models import (
        EventoRiscoModel,
        ImagemModel,
        LembreteModel,
        MensagemModel,
    )

    # Exclui dados vinculados
    for model, col in [
        (LembreteModel, "usuario_id"),
        (ImagemModel, "usuario_id"),
        (EventoRiscoModel, "usuario_id"),
        (DispositivoModel, "usuario_id"),
    ]:
        await db.execute(
            model.__table__.delete().where(getattr(model, col) == user_id)
        )

    # Mensagens onde é remetente ou destinatário
    await db.execute(
        MensagemModel.__table__.delete().where(
            (MensagemModel.remetente_id == user_id) | (MensagemModel.destinatario_id == user_id)
        )
    )

    # Vínculos de guardião
    await db.execute(
        VinculoGuardiaoModel.__table__.delete().where(
            (VinculoGuardiaoModel.idoso_id == user_id) | (VinculoGuardiaoModel.guardiao_id == user_id)
        )
    )

    # Anonimiza o usuário
    result = await db.execute(select(UsuarioModel).where(UsuarioModel.usuario_id == user_id))
    usuario = result.scalar_one_or_none()
    if usuario:
        usuario.nome = "Usuário Removido"
        usuario.email = f"removido_{user_id[:8]}@excluido.lgpd"
        usuario.telefone = None
        usuario.endereco = None
        usuario.data_nascimento = None
        usuario.ativo = False
        usuario.consentimento_lgpd = False
        usuario.consentimento_em = None
        usuario.senha_hash = "EXCLUIDO"

    await db.commit()
    return {"mensagem": "Todos os seus dados pessoais foram excluídos conforme a LGPD."}
