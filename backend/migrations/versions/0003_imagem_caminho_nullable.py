"""allow null caminho_arquivo on imagens (private images never leave device)

Revision ID: 0003
Revises: 0002
Create Date: 2024-01-03 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "imagens",
        "caminho_arquivo",
        existing_type=sa.String(length=500),
        nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "imagens",
        "caminho_arquivo",
        existing_type=sa.String(length=500),
        nullable=False,
    )
