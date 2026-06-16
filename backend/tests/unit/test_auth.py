"""Testes unitários dos endpoints de autenticação."""

import pytest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient

from app.main import app
from app.domain.entities.usuario import UserRole, Usuario
from datetime import datetime

client = TestClient(app)

_USUARIO_FAKE = Usuario(
    usuario_id="abc-123",
    nome="Maria Teste",
    email="maria@teste.com",
    senha_hash="$argon2id$v=19$m=65536,t=3,p=4$test$hash",
    papel=UserRole.IDOSO,
    ativo=True,
    criado_em=datetime(2024, 1, 1),
    atualizado_em=datetime(2024, 1, 1),
)


class TestRegister:
    def test_register_email_duplicado(self):
        with patch(
            "app.api.routers.auth.SQLAlchemyUsuarioRepository"
        ) as MockRepo:
            instance = MockRepo.return_value
            instance.buscar_por_email = AsyncMock(return_value=_USUARIO_FAKE)

            resp = client.post(
                "/auth/register",
                json={"nome": "Maria", "email": "maria@teste.com", "senha": "Senha123!"},
            )
            assert resp.status_code == 409
            assert "já cadastrado" in resp.json()["detail"]

    def test_register_senha_curta(self):
        resp = client.post(
            "/auth/register",
            json={"nome": "Maria", "email": "nova@teste.com", "senha": "curta"},
        )
        assert resp.status_code == 422

    def test_register_papel_invalido(self):
        resp = client.post(
            "/auth/register",
            json={"nome": "Maria", "email": "nova@teste.com", "senha": "Senha123!", "papel": "admin"},
        )
        assert resp.status_code == 422


class TestLogin:
    def test_login_credenciais_invalidas(self):
        with patch(
            "app.api.routers.auth.SQLAlchemyUsuarioRepository"
        ) as MockRepo:
            instance = MockRepo.return_value
            instance.buscar_por_email = AsyncMock(return_value=None)

            resp = client.post(
                "/auth/login",
                json={"email": "naoexiste@teste.com", "senha": "qualquer"},
            )
            assert resp.status_code == 401
            assert "Credenciais inválidas" in resp.json()["detail"]

    def test_login_conta_desativada(self):
        usuario_inativo = Usuario(
            usuario_id="xyz",
            nome="Inativo",
            email="inativo@teste.com",
            senha_hash="$argon2id$v=19$m=65536,t=3,p=4$test$hash",
            papel=UserRole.IDOSO,
            ativo=False,
            criado_em=datetime(2024, 1, 1),
            atualizado_em=datetime(2024, 1, 1),
        )
        with patch(
            "app.api.routers.auth.SQLAlchemyUsuarioRepository"
        ) as MockRepo, patch(
            "app.api.routers.auth._verificar_senha", return_value=True
        ):
            instance = MockRepo.return_value
            instance.buscar_por_email = AsyncMock(return_value=usuario_inativo)

            resp = client.post(
                "/auth/login",
                json={"email": "inativo@teste.com", "senha": "Senha123!"},
            )
            assert resp.status_code == 403


class TestRefresh:
    def test_refresh_token_invalido(self):
        resp = client.post("/auth/refresh", json={"refresh_token": "token.invalido.aqui"})
        assert resp.status_code == 401
