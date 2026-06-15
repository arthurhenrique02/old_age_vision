from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from uuid import uuid4


class ReminderCategory(str, Enum):
    MEDICACAO = "medicacao"
    CONSULTA = "consulta"
    ALIMENTACAO = "alimentacao"
    GERAL = "geral"


class ReminderOrigin(str, Enum):
    MANUAL = "manual"
    OCR = "ocr"
    IA = "ia"


@dataclass
class Lembrete:
    usuario_id: str
    titulo: str
    categoria: ReminderCategory
    data_hora: datetime
    lembrete_id: str = field(default_factory=lambda: str(uuid4()))
    descricao: str | None = None
    recorrencia: str | None = None
    origem: ReminderOrigin = ReminderOrigin.MANUAL
    notificado: bool = False
    criado_em: datetime = field(default_factory=datetime.utcnow)
