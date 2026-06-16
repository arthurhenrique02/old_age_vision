"""Endpoints de autenticação: register, login, refresh e me."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.middlewares.auth import (
    create_access_token,
    create_refresh_token,
    get_current_user_id,
)
from app.adapters.repositories.usuario_repository import SQLAlchemyUsuarioRepository
from app.core.config import settings
from app.core.database import get_db
from app.domain.entities.usuario import UserRole, Usuario

router = APIRouter(prefix="/auth", tags=["auth"])

_pwd_ctx = CryptContext(schemes=["argon2"], deprecated="auto")


def _hash_senha(senha: str) -> str:
    return _pwd_ctx.hash(senha)


def _verificar_senha(senha: str, hash_: str) -> bool:
    return _pwd_ctx.verify(senha, hash_)


# ── Schemas ──────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    nome: str
    email: EmailStr
    senha: str
    papel: str = "idoso"
    telefone: str | None = None

    @field_validator("papel")
    @classmethod
    def papel_valido(cls, v: str) -> str:
        validos = {r.value for r in UserRole}
        if v not in validos:
            raise ValueError(f"papel deve ser um de: {validos}")
        return v

    @field_validator("senha")
    @classmethod
    def senha_minima(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("A senha deve ter no mínimo 8 caracteres.")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    senha: str


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UsuarioResponse(BaseModel):
    usuario_id: str
    nome: str
    email: str
    papel: str
    telefone: str | None
    ativo: bool
    criado_em: datetime


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/register", response_model=UsuarioResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)) -> UsuarioResponse:
    repo = SQLAlchemyUsuarioRepository(db)

    existente = await repo.buscar_por_email(body.email)
    if existente:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="E-mail já cadastrado.",
        )

    usuario = Usuario(
        usuario_id=str(uuid.uuid4()),
        nome=body.nome,
        email=body.email,
        senha_hash=_hash_senha(body.senha),
        papel=UserRole(body.papel),
        telefone=body.telefone,
    )
    criado = await repo.criar(usuario)
    await db.commit()

    return UsuarioResponse(
        usuario_id=criado.usuario_id,
        nome=criado.nome,
        email=criado.email,
        papel=criado.papel.value,
        telefone=criado.telefone,
        ativo=criado.ativo,
        criado_em=criado.criado_em,
    )


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    repo = SQLAlchemyUsuarioRepository(db)

    usuario = await repo.buscar_por_email(body.email)
    if not usuario or not _verificar_senha(body.senha, usuario.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciais inválidas.",
        )
    if not usuario.ativo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Conta desativada. Entre em contato com o suporte.",
        )

    return TokenResponse(
        access_token=create_access_token(
            subject=usuario.usuario_id,
            extra={"papel": usuario.papel.value},
        ),
        refresh_token=create_refresh_token(subject=usuario.usuario_id),
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(body: RefreshRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    try:
        payload = jwt.decode(
            body.refresh_token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        if payload.get("type") != "refresh":
            raise ValueError("não é refresh token")
        user_id: str = payload["sub"]
    except (JWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token inválido ou expirado.",
        )

    repo = SQLAlchemyUsuarioRepository(db)
    usuario = await repo.buscar_por_id(user_id)
    if not usuario or not usuario.ativo:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuário não encontrado.")

    return TokenResponse(
        access_token=create_access_token(
            subject=usuario.usuario_id,
            extra={"papel": usuario.papel.value},
        ),
        refresh_token=create_refresh_token(subject=usuario.usuario_id),
    )


@router.get("/me", response_model=UsuarioResponse)
async def me(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> UsuarioResponse:
    repo = SQLAlchemyUsuarioRepository(db)
    usuario = await repo.buscar_por_id(user_id)
    if not usuario:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuário não encontrado.")

    return UsuarioResponse(
        usuario_id=usuario.usuario_id,
        nome=usuario.nome,
        email=usuario.email,
        papel=usuario.papel.value,
        telefone=usuario.telefone,
        ativo=usuario.ativo,
        criado_em=usuario.criado_em,
    )
