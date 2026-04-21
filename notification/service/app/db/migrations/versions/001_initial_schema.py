"""Initial notification schema

Revision ID: 001_initial_schema
Revises: 
Create Date: 2024-04-15 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '001_initial_schema'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create notifications table
    op.create_table(
        'notifications',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('title', sa.String(500), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('priority', sa.String(10), nullable=False),
        sa.Column('type', sa.String(100), nullable=False),
        sa.Column('source_product', sa.String(100), nullable=False),
        sa.Column('org_id', sa.String(100), nullable=False),
        sa.Column('org_name', sa.String(255), nullable=False),
        sa.Column('recipient_user_id', sa.String(100), nullable=False),
        sa.Column('read', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('action_url', sa.Text(), nullable=True),
        sa.Column('action_label', sa.String(100), nullable=True),
        sa.Column('detail_body', sa.Text(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('actor_name', sa.String(255), nullable=True),
        sa.Column('actor_id', sa.String(100), nullable=True),
        sa.Column('entity_id', sa.String(255), nullable=True),
        sa.Column('entity_type', sa.String(100), nullable=True),
        sa.Column('tags', postgresql.ARRAY(sa.String()), nullable=False, server_default='{}'),
        sa.Column('created_at', sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('read_at', sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column('expires_at', sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column('deleted_at', sa.TIMESTAMP(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    
    # Create indexes on notifications table
    op.create_index('idx_notifications_recipient', 'notifications', ['recipient_user_id', 'created_at'])
    op.create_index('idx_notifications_org', 'notifications', ['org_id', 'created_at'])
    op.create_index('idx_notifications_unread', 'notifications', ['recipient_user_id', 'read'])
    op.create_index('idx_notifications_expires', 'notifications', ['expires_at'])

    # Create notification_key_details table
    op.create_table(
        'notification_key_details',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('notification_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('label', sa.String(255), nullable=False),
        sa.Column('value', sa.Text(), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
        sa.ForeignKeyConstraint(['notification_id'], ['notifications.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    
    # Create index on notification_key_details
    op.create_index('idx_notification_key_details_notification_id', 'notification_key_details', ['notification_id'])

    # Create notification_attachments table
    op.create_table(
        'notification_attachments',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('notification_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('filename', sa.String(500), nullable=False),
        sa.Column('url', sa.Text(), nullable=False),
        sa.Column('size_bytes', sa.Integer(), nullable=False),
        sa.Column('mime_type', sa.String(100), nullable=False),
        sa.ForeignKeyConstraint(['notification_id'], ['notifications.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    
    # Create index on notification_attachments
    op.create_index('idx_notification_attachments_notification_id', 'notification_attachments', ['notification_id'])


def downgrade() -> None:
    # Drop indexes
    op.drop_index('idx_notification_attachments_notification_id', table_name='notification_attachments')
    op.drop_index('idx_notification_key_details_notification_id', table_name='notification_key_details')
    op.drop_index('idx_notifications_expires', table_name='notifications')
    op.drop_index('idx_notifications_unread', table_name='notifications')
    op.drop_index('idx_notifications_org', table_name='notifications')
    op.drop_index('idx_notifications_recipient', table_name='notifications')
    
    # Drop tables
    op.drop_table('notification_attachments')
    op.drop_table('notification_key_details')
    op.drop_table('notifications')
