"""Adapter de fallback baseado em regras locais — usado offline ou quando a IA estiver indisponível."""

import re
from collections.abc import AsyncIterator
from typing import Any

from app.domain.ports.model_inference_port import ModelInferencePort

_FALLBACK_RESPONSES = [
    "Entendido! Vou anotar isso para você.",
    "Claro! Posso ajudar com isso.",
    "Sem conexão no momento, mas estou aqui para ajudar com o que puder.",
    "Lembrei de você! Fique tranquilo(a).",
]

_CATEGORIA_KEYWORDS: dict[str, list[str]] = {
    "medicacao": ["remédio", "remedio", "medicação", "medicacao", "comprimido", "losartana", "dipirona", "paracetamol", "insulina", "tomar"],
    "consulta": ["consulta", "médico", "medico", "doutor", "doutora", "exame", "retorno", "dentista"],
    "alimentacao": ["comer", "comida", "alimentação", "alimentacao", "almoço", "almoco", "jantar", "café", "cafe", "lanche", "refeição"],
}


def _extrair_titulo(prompt: str) -> str:
    """Extrai um título legível do prompt de extração."""
    match = re.search(r'Texto:\s*"(.+?)"', prompt)
    texto = match.group(1) if match else prompt
    titulo = texto.strip().split("\n")[0][:60]
    return titulo or "Lembrete"


def _detectar_categoria(texto: str) -> str:
    lower = texto.lower()
    for cat, keywords in _CATEGORIA_KEYWORDS.items():
        if any(kw in lower for kw in keywords):
            return cat
    return "geral"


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
        for word in response.split():
            yield word + " "

    async def extract_structured(
        self,
        prompt: str,
        schema: dict[str, Any],
    ) -> dict[str, Any]:
        props = schema.get("properties", {})
        result: dict[str, Any] = {}
        for key in props:
            result[key] = None

        if "titulo" in result:
            result["titulo"] = _extrair_titulo(prompt)
            result["categoria"] = _detectar_categoria(prompt)
            result["recorrencia"] = None
            result["dataHora"] = None

        if "contexto" in result:
            result["contexto"] = _detectar_categoria(prompt)
            if result["contexto"] == "alimentacao":
                result["contexto"] = "geral"

        return result

    async def describe_image(self, image_b64: str, prompt: str) -> str:
        return "Sem conexão — descrição detalhada indisponível. Objeto detectado localmente."
