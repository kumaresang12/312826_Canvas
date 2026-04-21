#!/bin/sh

set -eu

echo "Initializing database..."

max_retries="${ALEMBIC_MAX_RETRIES:-12}"
retry_delay_seconds="${ALEMBIC_RETRY_DELAY_SECONDS:-5}"
attempt=1

# Run Python init_db() which calls create_all() then Alembic migrations
while ! python -c "from app.db.init_db import init_db; init_db()"; do
	if [ "$attempt" -ge "$max_retries" ]; then
		echo "Database initialization failed after ${attempt} attempts"
		exit 1
	fi

	echo "Database initialization attempt ${attempt}/${max_retries} failed, retrying in ${retry_delay_seconds}s..."
	attempt=$((attempt + 1))
	sleep "$retry_delay_seconds"
done

echo "Database initialization complete. Starting application..."

exec "$@"
