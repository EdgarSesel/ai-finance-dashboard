"""initial

Revision ID: 0001_initial
Revises: 
Create Date: 2025-09-23 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = '0001_initial'
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('email', sa.String(length=255), nullable=False, unique=True),
        sa.Column('hashed_password', sa.String(length=255), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
    )

    op.create_table(
        'accounts',
        sa.Column('id', sa.String(length=255), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('account_name', sa.String(length=255), nullable=True),
        sa.Column('account_type', sa.String(length=100), nullable=True),
        sa.Column('current_balance', sa.Float(), nullable=True),
    )

    op.create_table(
        'transactions',
        sa.Column('id', sa.String(length=255), primary_key=True),
        sa.Column('account_id', sa.String(length=255), sa.ForeignKey('accounts.id'), nullable=True),
        sa.Column('transaction_date', sa.DateTime(), nullable=True),
        sa.Column('merchant_name', sa.String(length=500), nullable=True),
        sa.Column('amount', sa.Float(), nullable=True),
        sa.Column('category_manual', sa.String(length=100), nullable=True),
        sa.Column('category_predicted', sa.String(length=100), nullable=True),
    )


def downgrade():
    op.drop_table('transactions')
    op.drop_table('accounts')
    op.drop_table('users')
