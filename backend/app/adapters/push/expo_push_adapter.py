"""Adapter de push notifications via Expo Push API (T6.2).

Documentação: https://docs.expo.dev/push-notifications/sending-notifications/

O token Expo de cada dispositivo é registrado quando o app abre, via
POST /usuarios/me/dispositivos (endpoint já existente em usuarios.py).
Aqui consultamos esses tokens e enviamos a notificação diretamente à API
pública do Expo — sem SDK pago, somente HTTPS.
"""
import httpx

from app.core.config import settings

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


async def enviar_push(
    expo_tokens: list[str],
    titulo: str,
    corpo: str,
    dados: dict | None = None,
) -> None:
    """Dispara push para uma lista de tokens Expo de forma best-effort.

    Falhas de push são silenciosas — não devem impedir que a mensagem seja
    salva no banco e retornada ao chamador com sucesso.
    """
    if not expo_tokens:
        return

    mensagens = [
        {
            "to": token,
            "title": titulo,
            "body": corpo,
            "data": dados or {},
            "sound": "default",
        }
        for token in expo_tokens
        if token and token.startswith("ExponentPushToken")
    ]
    if not mensagens:
        return

    headers: dict[str, str] = {"Content-Type": "application/json"}
    if settings.EXPO_PUSH_ACCESS_TOKEN:
        headers["Authorization"] = f"Bearer {settings.EXPO_PUSH_ACCESS_TOKEN}"

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            await client.post(EXPO_PUSH_URL, json=mensagens, headers=headers)
    except Exception:
        # Push é best-effort — log na produção via structlog, não lança aqui.
        pass
