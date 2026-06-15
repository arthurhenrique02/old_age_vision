import json
from collections.abc import AsyncIterator
from typing import Any

from app.core.config import settings
from app.domain.ports.model_inference_port import ModelInferencePort

# System prompt fixo no servidor para reuso de KV cache (T4.2)
_SYSTEM_PROMPT = """Você é o Assistente Cognitivo, um ajudante acessível para pessoas idosas.

Regras:
- Fale sempre em português do Brasil.
- Use frases curtas e simples.
- Seja acolhedor, paciente e encorajador.
- Nunca use jargões técnicos ou médicos.
- Se não souber algo, diga com gentileza e sugira falar com um cuidador.
- Confirme ações importantes antes de executar."""


class HuggingFaceAdapter(ModelInferencePort):
    """Adapter que usa HF Inference API (InferenceClient) com o modelo aberto principal.

    O HF_TOKEN vive APENAS aqui (variável de ambiente do backend) — nunca no app mobile.
    """

    def __init__(self) -> None:
        from huggingface_hub import AsyncInferenceClient

        self._client = AsyncInferenceClient(
            model=settings.HF_MODEL,
            token=settings.HF_TOKEN or None,
        )
        self._vision_client = AsyncInferenceClient(
            model=settings.HF_VISION_MODEL,
            token=settings.HF_TOKEN or None,
        )

    async def chat_stream(
        self,
        messages: list[dict[str, str]],
        max_new_tokens: int = 512,
    ) -> AsyncIterator[str]:
        full_messages = [{"role": "system", "content": _SYSTEM_PROMPT}, *messages]
        stream = await self._client.chat_completion(
            messages=full_messages,
            max_tokens=max_new_tokens,
            stream=True,
        )
        async for chunk in stream:
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta

    async def extract_structured(
        self,
        prompt: str,
        schema: dict[str, Any],
    ) -> dict[str, Any]:
        instruction = (
            f"{prompt}\n\nResponda SOMENTE com JSON válido seguindo este schema:\n"
            f"{json.dumps(schema, ensure_ascii=False)}"
        )
        response = await self._client.chat_completion(
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": instruction},
            ],
            max_tokens=256,
        )
        raw = response.choices[0].message.content or "{}"
        # Extrai JSON mesmo que o modelo adicione texto ao redor
        start, end = raw.find("{"), raw.rfind("}") + 1
        json_str = raw[start:end] if start != -1 else "{}"
        return json.loads(json_str)

    async def describe_image(self, image_b64: str, prompt: str) -> str:
        response = await self._vision_client.chat_completion(
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{image_b64}"}},
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
            max_tokens=256,
        )
        return response.choices[0].message.content or ""
