"""chat_threads + chat_messages — живой чат клиент↔мастер

Revision ID: b7c41f0a9d10
Revises: d934c9db723b
Create Date: 2026-07-28

Пара собеседников хранится упорядоченно (user_lo < user_hi) и уникальна:
иначе два клика «Написать» с разных сторон заводят два диалога, и
половина переписки уезжает в невидимую ветку.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7c41f0a9d10'
down_revision: Union[str, None] = 'd934c9db723b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'chat_threads',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_lo', sa.Integer(), nullable=False),
        sa.Column('user_hi', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('last_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_lo'], ['users.id'],
                                ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_hi'], ['users.id'],
                                ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_lo', 'user_hi', name='uq_chat_pair'),
    )
    op.create_index('ix_chat_threads_user_lo', 'chat_threads', ['user_lo'])
    op.create_index('ix_chat_threads_user_hi', 'chat_threads', ['user_hi'])
    op.create_index('ix_chat_threads_last_at', 'chat_threads', ['last_at'])

    op.create_table(
        'chat_messages',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('thread_id', sa.Integer(), nullable=False),
        sa.Column('author_id', sa.Integer(), nullable=False),
        sa.Column('text', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['thread_id'], ['chat_threads.id'],
                                ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['author_id'], ['users.id'],
                                ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chat_messages_thread_id', 'chat_messages',
                    ['thread_id'])
    op.create_index('ix_chat_messages_author_id', 'chat_messages',
                    ['author_id'])
    op.create_index('ix_chat_messages_created_at', 'chat_messages',
                    ['created_at'])


def downgrade() -> None:
    op.drop_table('chat_messages')
    op.drop_table('chat_threads')
