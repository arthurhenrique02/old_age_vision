"""Testes unitários do endpoint /assistant (T4.3/T4.4 — chat e extração estruturada)."""
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.api.middlewares.auth import get_current_user_id
from app.adapters.ia.factory import get_inference_adapter
from app.adapters.ia.rules_adapter import RulesAdapter

client = TestClient(app)

_FAKE_USER_ID = "user-assistant-test"
app.dependency_overrides[get_current_user_id] = lambda: _FAKE_USER_ID
app.dependency_overrides[get_inference_adapter] = lambda: RulesAdapter()


class TestChatEndpoint:
    def test_chat_retorna_stream(self):
        resp = client.post(
            "/assistant/chat",
            json={"messages": [{"role": "user", "content": "Olá"}]},
            headers={"Authorization": "Bearer fake"},
        )
        assert resp.status_code == 200
        assert "text/event-stream" in resp.headers.get("content-type", "")

    def test_chat_payload_invalido(self):
        resp = client.post(
            "/assistant/chat",
            json={"sem_campo": "messages"},
            headers={"Authorization": "Bearer fake"},
        )
        assert resp.status_code == 422


class TestExtractEndpoint:
    def test_extract_lembrete(self):
        resp = client.post(
            "/assistant/extract",
            json={"texto": "Tomar remédio às 8h amanhã", "tipo": "lembrete"},
            headers={"Authorization": "Bearer fake"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["tipo"] == "lembrete"
        assert "dados" in data

    def test_extract_tipo_invalido(self):
        resp = client.post(
            "/assistant/extract",
            json={"texto": "Qualquer coisa", "tipo": "invalido"},
            headers={"Authorization": "Bearer fake"},
        )
        assert resp.status_code == 422

    def test_extract_contexto_mensagem(self):
        resp = client.post(
            "/assistant/extract",
            json={"texto": "Consulta no médico na terça", "tipo": "contexto_mensagem"},
            headers={"Authorization": "Bearer fake"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["tipo"] == "contexto_mensagem"


def teardown_module():
    app.dependency_overrides.pop(get_current_user_id, None)
    app.dependency_overrides.pop(get_inference_adapter, None)
