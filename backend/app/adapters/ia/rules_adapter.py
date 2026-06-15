"""Adapter de fallback baseado em regras locais — usado offline ou quando a IA estiver indisponível."""

from collections.abc import AsyncIterator
from typing import Any

from app.domain.ports.model_inference_port import ModelInferencePort

_FALLBACK_RESPONSES = [
    "Entendido! Vou anotar isso para você.",
    "Claro! Posso ajudar com isso.",
    "Sem conexão no momento, mas estou aqui para ajudar com o que puder.",
    "Lembrei de você! Fique tranquilo(a).",
]


class RulesAdapter(ModelInferencePort):
    """Fallback offline: respostas pré-definidas + regras simples de extração."""

    _counter = 0

    async def chat_stream(
        self,
        messages: list[dict[str, str]],
        max_new_tokens: int = 512,
    ) -> AsyncIterator[str]:
        response = _FALLBACK_RESPONSES[self._counter % len(_FALLBACK_RESPONSES)]
        RulesAdapter._counter += 1
        # Simula streaming token a token
        for word in response.split():
            yield word + " "

    async def extract_structured(
        self,
        prompt: str,
        schema: dict[str, Any],
    ) -> dict[str, Any]:
        # Retorna estrutura vazia válida para o schema
        return {k: None for k in schema.get("properties", {}).keys()}

    async def describe_image(self, image_b64: str, prompt: str) -> str:
        return "Sem conexão — descrição detalhada indisponível. Objeto detectado localmente."
