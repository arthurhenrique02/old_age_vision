from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # App
    APP_NAME: str = "Cognitive Companion API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False

    # Banco de dados
    DATABASE_URL: str = "postgresql+asyncpg://cc_user:cc_pass@localhost:5432/cognitive_companion"

    # JWT
    JWT_SECRET_KEY: str = "CHANGE_ME_IN_PRODUCTION"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # Hugging Face (modelos abertos — chave fica APENAS no backend)
    HF_TOKEN: str = ""
    HF_MODEL: str = "Qwen/Qwen2.5-7B-Instruct"
    HF_VISION_MODEL: str = "Qwen/Qwen2.5-VL-7B-Instruct"

    # Alternativa: Ollama / TGI (self-hosted, sem credencial externa)
    OLLAMA_BASE_URL: str = ""  # ex.: http://ollama:11434
    OLLAMA_MODEL: str = "qwen2.5:7b"

    # Provedor de IA ativo: "huggingface" | "ollama" | "rules"
    AI_PROVIDER: str = "huggingface"

    # Push notifications (Expo)
    EXPO_PUSH_ACCESS_TOKEN: str = ""

    # CORS
    CORS_ORIGINS: list[str] = ["http://localhost:8081", "http://localhost:19006"]


settings = Settings()
