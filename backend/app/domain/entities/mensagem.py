from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from uuid import uuid4


class MessageChannel(str, Enum):
    CHAT = "chat"
    LEMBRETE = "lembrete"
    ALERTA = "alerta"


class MessageContext(str, Enum):
    MEDICACAO = "medicacao"
    CONSULTA = "consulta"
    OBJETO = "objeto"
    GERAL = "geral"


@dataclass
class Mensagem:
    remetente_id: str
    destinatario_id: str
    canal: MessageChannel
    conteudo: str
    contexto: MessageContext = MessageContext.GERAL
    mensagem_id: str = field(default_factory=lambda: str(uuid4()))
    enviada_em: datetime = field(default_factory=datetime.utcnow)
    lida: bool = False
    imagem_relacionada_id: str | None = None
