#!/bin/bash
set -x

if [ "$#" -eq 0 ]; then
	alembic upgrade head
	exec uvicorn src.app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips *
else
	exec "$@"
fi
