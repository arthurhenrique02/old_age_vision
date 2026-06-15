"""Implementação concreta do UsuarioRepository usando SQLAlchemy async."""

import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.entities.usuario import UserRole, Usuario
from app.domain.ports.usuario_repository import UsuarioRepository
from app.adapters.repositories.models import UsuarioModel


def _model_to_entity(m: UsuarioModel) -> Usuario:
    return Usuario(
        usuario_id=m.usuario_id,
        nome=m.nome,
        email=m.email,
        senha_hash=m.senha_hash,
        papel=UserRole(m.papel),
        telefone=m.telefone,
        endereco=m.endereco,
        data_nascimento=m.data_nascimento,
        ativo=m.ativo,
        criado_em=m.criado_em,
        atualizado_em=m.atualizado_em,
    )


def _entity_to_model(u: Usuario) -> UsuarioModel:
    return UsuarioModel(
        usuario_id=u.usuario_id,
        nome=u.nome,
        email=u.email,
        senha_hash=u.senha_hash,
        papel=u.papel.value,
        telefone=u.telefone,
        endereco=u.endereco,
        data_nascimento=u.data_nascimento,
        ativo=u.ativo,
        criado_em=u.criado_em,
        atualizado_em=u.atualizado_em,
    )


class SQLAlchemyUsuarioRepository(UsuarioRepository):
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def criar(self, usuario: Usuario) -> Usuario:
        model = _entity_to_model(usuario)
        self._session.add(model)
        await self._session.flush()
        return usuario

    async def buscar_por_email(self, email: str) -> Usuario | None:
        result = await self._session.execute(
            select(UsuarioModel).where(UsuarioModel.email == email)
        )
        model = result.scalar_one_or_none()
        return _model_to_entity(model) if model else None

    async def buscar_por_id(self, usuario_id: str) -> Usuario | None:
        result = await self._session.execute(
            select(UsuarioModel).where(UsuarioModel.usuario_id == usuario_id)
        )
        model = result.scalar_one_or_none()
        return _model_to_entity(model) if model else None

    async def atualizar(self, usuario: Usuario) -> Usuario:
        result = await self._session.execute(
            select(UsuarioModel).where(UsuarioModel.usuario_id == usuario.usuario_id)
        )
        model = result.scalar_one()
        model.nome = usuario.nome
        model.email = usuario.email
        model.senha_hash = usuario.senha_hash
        model.papel = usuario.papel.value
        model.telefone = usuario.telefone
        model.endereco = usuario.endereco
        model.data_nascimento = usuario.data_nascimento
        model.ativo = usuario.ativo
        model.atualizado_em = datetime.utcnow()
        await self._session.flush()
        return usuario
