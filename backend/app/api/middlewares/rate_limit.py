"""Rate limiting in-process (T9.2 — hardening da API).

Implementação com janela deslizante em memória — adequada para instância
única. Para produção com múltiplas instâncias, usar Redis + `slowapi` ou
similar. Cada instância mantém seu próprio contador, o que é aceitável para
o estágio atual do projeto.

Limites configurados:
  - /auth/login e /auth/register: 10 req/min por IP (anti brute-force)
  - /assistant/chat: 30 req/min por IP (controla uso do free tier HF)
  - /sync/push: 60 req/min por IP (clientes mobile sync)
  - Default: 120 req/min por IP
"""
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status
from starlette.middleware.base import BaseHTTPMiddleware

# (ip, route_prefix) → deque de timestamps
_janelas: defaultdict[tuple[str, str], deque] = defaultdict(deque)

# Limite (requisições, janela_segundos) por prefixo de rota
_LIMITES: dict[str, tuple[int, int]] = {
    "/auth/login": (10, 60),
    "/auth/register": (10, 60),
    "/assistant/chat": (30, 60),
    "/sync/push": (60, 60),
}
_DEFAULT_LIMITE = (120, 60)


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        ip = request.client.host if request.client else "unknown"
        path = request.url.path

        # Determina o limite para esta rota
        limite, janela = _DEFAULT_LIMITE
        for prefixo, config in _LIMITES.items():
            if path.startswith(prefixo):
                limite, janela = config
                break

        chave = (ip, path[:32])  # trunca para evitar key gigante
        agora = time.monotonic()
        fila = _janelas[chave]

        # Remove timestamps fora da janela
        while fila and fila[0] < agora - janela:
            fila.popleft()

        if len(fila) >= limite:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Muitas requisições. Aguarde um momento e tente novamente.",
            )

        fila.append(agora)
        return await call_next(request)
