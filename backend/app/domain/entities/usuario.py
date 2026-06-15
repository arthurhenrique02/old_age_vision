from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from uuid import uuid4


class UserRole(str, Enum):
    IDOSO = "idoso"
    FAMILIAR = "familiar"
    CUIDADOR = "cuidador"


@dataclass
class Usuario:
    nome: str
    email: str
    senha_hash: str
    papel: UserRole = UserRole.IDOSO
    usuario_id: str = field(default_factory=lambda: str(uuid4()))
    telefone: str | None = None
    endereco: str | None = None
    data_nascimento: datetime | None = None
    ativo: bool = True
    criado_em: datetime = field(default_factory=datetime.utcnow)
    atualizado_em: datetime = field(default_factory=datetime.utcnow)
