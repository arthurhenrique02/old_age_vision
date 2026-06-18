from app.core.config import settings
from app.domain.ports.model_inference_port import ModelInferencePort

_instance: ModelInferencePort | None = None


def get_inference_adapter() -> ModelInferencePort:
    """Retorna o adapter de IA conforme AI_PROVIDER configurado (singleton)."""
    global _instance
    if _instance is not None:
        return _instance

    match settings.AI_PROVIDER:
        case "huggingface":
            from app.adapters.ia.huggingface_adapter import HuggingFaceAdapter
            _instance = HuggingFaceAdapter()
        case "ollama":
            from app.adapters.ia.ollama_adapter import OllamaAdapter
            _instance = OllamaAdapter()
        case _:
            from app.adapters.ia.rules_adapter import RulesAdapter
            _instance = RulesAdapter()

    return _instance
