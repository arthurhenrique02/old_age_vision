"""add atualizado_em / excluido columns for sync (last-write-wins)

Revision ID: 0002
Revises: 0001
Create Date: 2024-01-02 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "lembretes",
        sa.Column("atualizado_em", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.add_column(
        "lembretes",
        sa.Column("excluido", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "mensagens",
        sa.Column("atualizado_em", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.add_column(
        "eventos_risco",
        sa.Column("atualizado_em", sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_column("eventos_risco", "atualizado_em")
    op.drop_column("mensagens", "atualizado_em")
    op.drop_column("lembretes", "excluido")
    op.drop_column("lembretes", "atualizado_em")
