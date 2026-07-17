#!/bin/sh

set -eu
 
echo "Running Alembic migrations..."

alembic upgrade head
alembic -c alembic_audit.ini upgrade head

echo "Migrations complete. Starting application..."

if [ "${OTEL_AUTO_INSTRUMENTATION_ENABLED:-false}" = "true" ]; then
	if command -v opentelemetry-instrument >/dev/null 2>&1; then
		echo "OpenTelemetry auto-instrumentation enabled."
		exec opentelemetry-instrument "$@"
	fi
	echo "OTEL_AUTO_INSTRUMENTATION_ENABLED=true but opentelemetry-instrument is not available; starting without instrumentation."
fi

exec "$@"
