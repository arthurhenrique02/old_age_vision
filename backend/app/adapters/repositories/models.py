"""Modelos SQLAlchemy — espelham as entidades do domínio para o PostgreSQL."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


class UsuarioModel(Base):
    __tablename__ = "usuarios"

    usuario_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    nome: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    telefone: Mapped[str | None] = mapped_column(String(20))
    endereco: Mapped[str | None] = mapped_column(String(500))
    data_nascimento: Mapped[datetime | None] = mapped_column(DateTime)
    papel: Mapped[str] = mapped_column(
        Enum("idoso", "familiar", "cuidador", name="user_role"), nullable=False, default="idoso"
    )
    senha_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    consentimento_lgpd: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consentimento_em: Mapped[datetime | None] = mapped_column(DateTime)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    lembretes: Mapped[list["LembreteModel"]] = relationship(back_populates="usuario")
    imagens: Mapped[list["ImagemModel"]] = relationship(back_populates="usuario")


class LembreteModel(Base):
    __tablename__ = "lembretes"

    lembrete_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    usuario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False, index=True)
    titulo: Mapped[str] = mapped_column(String(255), nullable=False)
    descricao: Mapped[str | None] = mapped_column(Text)
    categoria: Mapped[str] = mapped_column(
        Enum("medicacao", "consulta", "alimentacao", "geral", name="reminder_category"),
        nullable=False,
        default="geral",
    )
    data_hora: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    recorrencia: Mapped[str | None] = mapped_column(String(50))
    origem: Mapped[str] = mapped_column(
        Enum("manual", "ocr", "ia", name="reminder_origin"), nullable=False, default="manual"
    )
    notificado: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )
    excluido: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    usuario: Mapped["UsuarioModel"] = relationship(back_populates="lembretes")


class ImagemModel(Base):
    __tablename__ = "imagens"

    imagem_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    usuario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False, index=True)
    # Nulo quando `privada=True`: o arquivo nunca sai do dispositivo (T9 — privacidade),
    # o servidor recebe apenas os metadados nesse caso.
    caminho_arquivo: Mapped[str | None] = mapped_column(String(500), nullable=True)
    mime_type: Mapped[str] = mapped_column(String(50), default="image/jpeg")
    tamanho_bytes: Mapped[int | None] = mapped_column(Integer)
    capturada_em: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    finalidade: Mapped[str] = mapped_column(
        Enum("reconhecimento-objeto", "ajuda-memoria", "incidente", name="image_purpose"),
        nullable=False,
    )
    rotulos_ia: Mapped[str | None] = mapped_column(Text)  # JSON serializado
    confianca_media: Mapped[float | None] = mapped_column(Float)
    privada: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    usuario: Mapped["UsuarioModel"] = relationship(back_populates="imagens")


class MensagemModel(Base):
    __tablename__ = "mensagens"

    mensagem_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    remetente_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False)
    destinatario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False)
    canal: Mapped[str] = mapped_column(
        Enum("chat", "lembrete", "alerta", name="message_channel"), nullable=False
    )
    conteudo: Mapped[str] = mapped_column(Text, nullable=False)
    enviada_em: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    lida: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    imagem_relacionada_id: Mapped[str | None] = mapped_column(String(36))
    contexto: Mapped[str] = mapped_column(
        Enum("medicacao", "consulta", "objeto", "geral", name="message_context"),
        nullable=False,
        default="geral",
    )
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )


class EventoRiscoModel(Base):
    __tablename__ = "eventos_risco"

    evento_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    usuario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False, index=True)
    tipo: Mapped[str] = mapped_column(
        Enum("queda", "inatividade", "anomalia", name="risk_event_type"), nullable=False
    )
    confianca: Mapped[float] = mapped_column(Float, nullable=False)
    frames_confirmacao: Mapped[int] = mapped_column(Integer, default=0)
    imagem_relacionada_id: Mapped[str | None] = mapped_column(String(36))
    detectado_em: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    notificado_em: Mapped[datetime | None] = mapped_column(DateTime)
    falso_positivo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )


class DispositivoModel(Base):
    __tablename__ = "dispositivos"

    dispositivo_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    usuario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False, index=True)
    tipo: Mapped[str] = mapped_column(Enum("tablet", "smartphone", name="device_type"), nullable=False)
    sistema_operacional: Mapped[str | None] = mapped_column(String(50))
    modelo: Mapped[str | None] = mapped_column(String(100))
    versao_app: Mapped[str | None] = mapped_column(String(20))
    expo_push_token: Mapped[str | None] = mapped_column(String(200))
    conectado: Mapped[bool] = mapped_column(Boolean, default=True)
    confiavel: Mapped[bool] = mapped_column(Boolean, default=False)


class VinculoGuardiaoModel(Base):
    __tablename__ = "vinculos_guardiao"

    vinculo_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    idoso_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False, index=True)
    guardiao_id: Mapped[str] = mapped_column(ForeignKey("usuarios.usuario_id"), nullable=False, index=True)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
