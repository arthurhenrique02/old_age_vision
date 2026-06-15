from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.adapters.ia.factory import get_inference_adapter
from app.api.middlewares.auth import get_current_user_id
from app.domain.ports.model_inference_port import ModelInferencePort

router = APIRouter(prefix="/assistant", tags=["assistant"])


class ChatRequest(BaseModel):
    messages: list[dict[str, str]]  # [{"role": "user"|"assistant", "content": "..."}]
    max_new_tokens: int = 512


@router.post("/chat")
async def chat_stream(
    body: ChatRequest,
    _user_id: str = Depends(get_current_user_id),
    ai: ModelInferencePort = Depends(get_inference_adapter),
) -> StreamingResponse:
    """Endpoint de chat com streaming SSE (RNF02 < 3s via tokens incrementais)."""

    async def token_generator():
        async for token in ai.chat_stream(body.messages, body.max_new_tokens):
            yield f"data: {token}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(token_generator(), media_type="text/event-stream")
