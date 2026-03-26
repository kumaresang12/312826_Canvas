#!/bin/sh
set -eu

echo "Creating base tables (if not exist)..."
python -c "from app.db.init_db import init_db; init_db()" 2>&1 || true

echo "Running Alembic migrations..."
alembic upgrade head

echo "Migrations complete. Starting application..."
if [ "$#" -eq 0 ]; then
	exec uvicorn src.app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips *
else
	exec "$@"
fi
