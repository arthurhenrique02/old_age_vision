from app.core.config import settings
from app.domain.ports.model_inference_port import ModelInferencePort


def get_inference_adapter() -> ModelInferencePort:
    """Retorna o adapter de IA conforme AI_PROVIDER configurado."""
    match settings.AI_PROVIDER:
        case "huggingface":
            from app.adapters.ia.huggingface_adapter import HuggingFaceAdapter
            return HuggingFaceAdapter()
        case "ollama":
            from app.adapters.ia.ollama_adapter import OllamaAdapter
            return OllamaAdapter()
        case _:
            from app.adapters.ia.rules_adapter import RulesAdapter
            return RulesAdapter()
