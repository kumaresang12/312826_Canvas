FROM python:3.11-slim

WORKDIR /app

# Increase pip timeout globally for slow/proxied networks
ENV PIP_DEFAULT_TIMEOUT=120 \
    PIP_RETRIES=5

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install local notification library from workspace (not on PyPI)
COPY library/ /tmp/reinvention-notifications/
RUN sh -c 'for i in 1 2 3; do pip install --no-cache-dir /tmp/reinvention-notifications/ && exit 0; echo "Retrying local lib install ($i/3)"; sleep 5; done; exit 1'

# Copy remaining service files
COPY service/pyproject.toml .
COPY service/alembic.ini .
COPY service/app/ app/
COPY service/entrypoint.sh /entrypoint.sh

# Fix line endings and permissions
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

# Install the service itself (no network calls needed — deps already installed above)
RUN sh -c 'for i in 1 2 3; do pip install --no-cache-dir -e . && exit 0; echo "Retrying service install ($i/3)"; sleep 5; done; exit 1'

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://localhost:{os.getenv(\"NOTIF_PORT\", \"8000\")}/health')" || exit 1

# Run via entrypoint script (handles Alembic migrations before app start)
ENTRYPOINT ["/entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "${NOTIF_PORT:-8000}"]
