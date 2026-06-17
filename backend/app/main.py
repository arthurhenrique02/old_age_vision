from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.middlewares.rate_limit import RateLimitMiddleware
from app.api.routers import assistant, auth, eventos_risco, health, lembretes, mensagens, sync, usuarios
from app.core.config import settings

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
)

# Rate limiting (T9.2 — hardening da API; deve vir antes do CORS)
app.add_middleware(RateLimitMiddleware)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(usuarios.router)
app.include_router(sync.router)
app.include_router(assistant.router)
app.include_router(lembretes.router)
app.include_router(mensagens.router)
app.include_router(eventos_risco.router)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"erro": "Erro interno do servidor.", "detalhe": str(exc)},
    )
