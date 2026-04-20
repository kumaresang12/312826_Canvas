#!/bin/sh

set -eu

echo "Running Alembic migrations..."

max_retries="${ALEMBIC_MAX_RETRIES:-12}"
retry_delay_seconds="${ALEMBIC_RETRY_DELAY_SECONDS:-5}"
attempt=1

while ! alembic upgrade head; do
	if [ "$attempt" -ge "$max_retries" ]; then
		echo "Alembic migration failed after ${attempt} attempts"
		exit 1
	fi

	echo "Alembic migration attempt ${attempt}/${max_retries} failed, retrying in ${retry_delay_seconds}s..."
	attempt=$((attempt + 1))
	sleep "$retry_delay_seconds"
done

echo "Migrations complete. Starting application..."

exec "$@"
