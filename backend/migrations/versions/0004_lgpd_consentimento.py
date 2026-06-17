"""add LGPD consent columns to usuarios (T9.3)

Revision ID: 0004
Revises: 0003
Create Date: 2024-01-04 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "usuarios",
        sa.Column("consentimento_lgpd", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "usuarios",
        sa.Column("consentimento_em", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("usuarios", "consentimento_em")
    op.drop_column("usuarios", "consentimento_lgpd")
