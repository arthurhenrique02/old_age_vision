"""Adapter para Ollama (self-hosted, API compatível com OpenAI) — sem credencial externa."""

import json
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.core.config import settings
from app.domain.ports.model_inference_port import ModelInferencePort

_SYSTEM_PROMPT = """Você é o Assistente Cognitivo, um ajudante acessível para pessoas idosas.
Use frases curtas e simples em português do Brasil. Seja acolhedor e paciente."""


class OllamaAdapter(ModelInferencePort):
    """Chama Ollama em http://ollama:11434 (ou OLLAMA_BASE_URL) com API /api/chat."""

    def __init__(self) -> None:
        self._base = settings.OLLAMA_BASE_URL.rstrip("/")
        self._model = settings.OLLAMA_MODEL

    async def chat_stream(
        self,
        messages: list[dict[str, str]],
        max_new_tokens: int = 512,
    ) -> AsyncIterator[str]:
        full_messages = [{"role": "system", "content": _SYSTEM_PROMPT}, *messages]
        async with httpx.AsyncClient(timeout=60) as client:
            async with client.stream(
                "POST",
                f"{self._base}/api/chat",
                json={"model": self._model, "messages": full_messages, "stream": True},
            ) as resp:
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    data = json.loads(line)
                    token = data.get("message", {}).get("content", "")
                    if token:
                        yield token
                    if data.get("done"):
                        break

    async def extract_structured(
        self,
        prompt: str,
        schema: dict[str, Any],
    ) -> dict[str, Any]:
        instruction = (
            f"{prompt}\n\nResponda SOMENTE com JSON válido seguindo este schema:\n"
            f"{json.dumps(schema, ensure_ascii=False)}"
        )
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                f"{self._base}/api/chat",
                json={
                    "model": self._model,
                    "messages": [{"role": "user", "content": instruction}],
                    "stream": False,
                },
            )
        raw = resp.json().get("message", {}).get("content", "{}")
        start, end = raw.find("{"), raw.rfind("}") + 1
        return json.loads(raw[start:end] if start != -1 else "{}")

    async def describe_image(self, image_b64: str, prompt: str) -> str:
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                f"{self._base}/api/chat",
                json={
                    "model": self._model,
                    "messages": [{"role": "user", "content": prompt, "images": [image_b64]}],
                    "stream": False,
                },
            )
        return resp.json().get("message", {}).get("content", "")
