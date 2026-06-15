"""initial schema

Revision ID: 0001
Revises:
Create Date: 2024-01-01 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "usuarios",
        sa.Column("usuario_id", sa.String(36), primary_key=True),
        sa.Column("nome", sa.String(255), nullable=False),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("telefone", sa.String(20), nullable=True),
        sa.Column("endereco", sa.String(500), nullable=True),
        sa.Column("data_nascimento", sa.DateTime(), nullable=True),
        sa.Column(
            "papel",
            sa.Enum("idoso", "familiar", "cuidador", name="user_role"),
            nullable=False,
            server_default="idoso",
        ),
        sa.Column("senha_hash", sa.String(255), nullable=False),
        sa.Column("ativo", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_usuarios_email", "usuarios", ["email"])

    op.create_table(
        "dispositivos",
        sa.Column("dispositivo_id", sa.String(36), primary_key=True),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column(
            "tipo",
            sa.Enum("tablet", "smartphone", name="device_type"),
            nullable=False,
        ),
        sa.Column("sistema_operacional", sa.String(50), nullable=True),
        sa.Column("modelo", sa.String(100), nullable=True),
        sa.Column("versao_app", sa.String(20), nullable=True),
        sa.Column("expo_push_token", sa.String(200), nullable=True),
        sa.Column("conectado", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("confiavel", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.create_index("ix_dispositivos_usuario_id", "dispositivos", ["usuario_id"])

    op.create_table(
        "vinculos_guardiao",
        sa.Column("vinculo_id", sa.String(36), primary_key=True),
        sa.Column("idoso_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column("guardiao_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column("ativo", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_vinculos_idoso_id", "vinculos_guardiao", ["idoso_id"])
    op.create_index("ix_vinculos_guardiao_id", "vinculos_guardiao", ["guardiao_id"])

    op.create_table(
        "lembretes",
        sa.Column("lembrete_id", sa.String(36), primary_key=True),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column("titulo", sa.String(255), nullable=False),
        sa.Column("descricao", sa.Text(), nullable=True),
        sa.Column(
            "categoria",
            sa.Enum("medicacao", "consulta", "alimentacao", "geral", name="reminder_category"),
            nullable=False,
            server_default="geral",
        ),
        sa.Column("data_hora", sa.DateTime(), nullable=False),
        sa.Column("recorrencia", sa.String(50), nullable=True),
        sa.Column(
            "origem",
            sa.Enum("manual", "ocr", "ia", name="reminder_origin"),
            nullable=False,
            server_default="manual",
        ),
        sa.Column("notificado", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_lembretes_usuario_id", "lembretes", ["usuario_id"])

    op.create_table(
        "imagens",
        sa.Column("imagem_id", sa.String(36), primary_key=True),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column("caminho_arquivo", sa.String(500), nullable=False),
        sa.Column("mime_type", sa.String(50), nullable=True, server_default="image/jpeg"),
        sa.Column("tamanho_bytes", sa.Integer(), nullable=True),
        sa.Column("capturada_em", sa.DateTime(), nullable=False),
        sa.Column(
            "finalidade",
            sa.Enum(
                "reconhecimento-objeto", "ajuda-memoria", "incidente", name="image_purpose"
            ),
            nullable=False,
        ),
        sa.Column("rotulos_ia", sa.Text(), nullable=True),
        sa.Column("confianca_media", sa.Float(), nullable=True),
        sa.Column("privada", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.create_index("ix_imagens_usuario_id", "imagens", ["usuario_id"])

    op.create_table(
        "mensagens",
        sa.Column("mensagem_id", sa.String(36), primary_key=True),
        sa.Column("remetente_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column(
            "destinatario_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False
        ),
        sa.Column(
            "canal",
            sa.Enum("chat", "lembrete", "alerta", name="message_channel"),
            nullable=False,
        ),
        sa.Column("conteudo", sa.Text(), nullable=False),
        sa.Column("enviada_em", sa.DateTime(), nullable=False),
        sa.Column("lida", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("imagem_relacionada_id", sa.String(36), nullable=True),
        sa.Column(
            "contexto",
            sa.Enum("medicacao", "consulta", "objeto", "geral", name="message_context"),
            nullable=False,
            server_default="geral",
        ),
    )

    op.create_table(
        "eventos_risco",
        sa.Column("evento_id", sa.String(36), primary_key=True),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.usuario_id"), nullable=False),
        sa.Column(
            "tipo",
            sa.Enum("queda", "inatividade", "anomalia", name="risk_event_type"),
            nullable=False,
        ),
        sa.Column("confianca", sa.Float(), nullable=False),
        sa.Column("frames_confirmacao", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("imagem_relacionada_id", sa.String(36), nullable=True),
        sa.Column("detectado_em", sa.DateTime(), nullable=False),
        sa.Column("notificado_em", sa.DateTime(), nullable=True),
        sa.Column("falso_positivo", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.create_index("ix_eventos_risco_usuario_id", "eventos_risco", ["usuario_id"])


def downgrade() -> None:
    op.drop_table("eventos_risco")
    op.drop_table("mensagens")
    op.drop_table("imagens")
    op.drop_table("lembretes")
    op.drop_table("vinculos_guardiao")
    op.drop_table("dispositivos")
    op.drop_table("usuarios")
    op.execute("DROP TYPE IF EXISTS risk_event_type")
    op.execute("DROP TYPE IF EXISTS message_context")
    op.execute("DROP TYPE IF EXISTS message_channel")
    op.execute("DROP TYPE IF EXISTS image_purpose")
    op.execute("DROP TYPE IF EXISTS reminder_origin")
    op.execute("DROP TYPE IF EXISTS reminder_category")
    op.execute("DROP TYPE IF EXISTS device_type")
    op.execute("DROP TYPE IF EXISTS user_role")
