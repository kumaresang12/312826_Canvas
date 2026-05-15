#!/bin/sh

set -eu
 
echo "Running Alembic migrations..."

alembic upgrade head
 
echo "Migrations complete. Starting application..."
 
exec "$@"
