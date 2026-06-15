from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from typing import Any


class ModelInferencePort(ABC):
    """Porta de saída de IA — isolando o domínio do provedor concreto (HF, Ollama, regras)."""

    @abstractmethod
    async def chat_stream(
        self,
        messages: list[dict[str, str]],
        max_new_tokens: int = 512,
    ) -> AsyncIterator[str]:
        """Retorna tokens em streaming para exibição incremental (RNF02 < 3s)."""
        ...

    @abstractmethod
    async def extract_structured(
        self,
        prompt: str,
        schema: dict[str, Any],
    ) -> dict[str, Any]:
        """Extrai campos estruturados (ex.: lembrete) via constrained decoding ou prompting+pydantic."""
        ...

    @abstractmethod
    async def describe_image(self, image_b64: str, prompt: str) -> str:
        """Descreve imagem via VLM aberto (ex.: Qwen2.5-VL). Offline devolve string vazia."""
        ...
