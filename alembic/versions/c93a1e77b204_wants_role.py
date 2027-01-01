"""users.wants_role — заявка на роль исполнителя

Revision ID: c93a1e77b204
Revises: b7c41f0a9d10
Create Date: 2026-07-29

Человек не может назначить себя мастером сам: за брак отвечает
репутация площадки. Но и заставлять его звонить владельцу — способ
потерять мастера. Он оставляет заявку, администратор подтверждает.

Тип `user_role` уже существует (его создала первая миграция), поэтому
`create_type=False`: иначе Postgres упадёт на «type already exists».
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'c93a1e77b204'
down_revision: Union[str, None] = 'b7c41f0a9d10'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

user_role = postgresql.ENUM(
    'client', 'master', 'factory', 'admin',
    name='user_role', create_type=False)


def upgrade() -> None:
    op.add_column('users', sa.Column('wants_role', user_role, nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'wants_role')
