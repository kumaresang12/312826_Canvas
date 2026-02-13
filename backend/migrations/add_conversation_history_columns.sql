-- Add columns to conversation_history if they were missing (e.g. table created before type/model_used/token_count were in the schema).
-- Run once: psql or use the run_conversation_history_migration.py script.

ALTER TABLE conversation_history ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'chatMessage';
ALTER TABLE conversation_history ADD COLUMN IF NOT EXISTS model_used VARCHAR(100);
ALTER TABLE conversation_history ADD COLUMN IF NOT EXISTS token_count INTEGER;
