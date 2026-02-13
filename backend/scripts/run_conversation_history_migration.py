#!/usr/bin/env python3
"""Add missing conversation_history columns (type, model_used, token_count). Run from backend dir with PYTHONPATH=src."""
import os
import sys

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src_dir = os.path.join(backend_dir, "src")
sys.path.insert(0, src_dir)
os.chdir(backend_dir)

from app.db.postgres import get_connection

SQL = """
ALTER TABLE conversation_history ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'chatMessage';
ALTER TABLE conversation_history ADD COLUMN IF NOT EXISTS model_used VARCHAR(100);
ALTER TABLE conversation_history ADD COLUMN IF NOT EXISTS token_count INTEGER;
"""

def main():
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            for stmt in SQL.strip().split(";"):
                stmt = stmt.strip()
                if stmt:
                    cur.execute(stmt)
        conn.commit()
        print("Migration completed: conversation_history columns added (if missing).")
    finally:
        conn.close()

if __name__ == "__main__":
    main()
