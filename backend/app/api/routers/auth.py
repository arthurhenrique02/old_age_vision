from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.middlewares.auth import create_access_token, create_refresh_token
from app.core.database import get_db

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    nome: str
    email: EmailStr
    senha: str
    papel: str = "idoso"


class LoginRequest(BaseModel):
    email: EmailStr
    senha: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)) -> dict:
    # TODO (fase-1 T1.2): criar Usuario via repositório, hashear senha com argon2
    return {"mensagem": "Cadastro será implementado na fase 1.", "email": body.email}


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    # TODO (fase-1 T1.3): verificar credenciais, retornar tokens reais
    # Placeholder para validar o endpoint
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Login será implementado na fase 1.",
    )
