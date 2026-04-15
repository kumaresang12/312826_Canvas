FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy source, project metadata, and Alembic config
COPY pyproject.toml .
COPY alembic.ini .
COPY app/ app/
COPY entrypoint.sh /entrypoint.sh

# Fix line endings and permissions
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

RUN pip install --no-cache-dir -e .

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://localhost:{os.getenv(\"NOTIF_PORT\", \"8000\")}/health')" || exit 1

# Run via entrypoint script (handles Alembic migrations before app start)
ENTRYPOINT ["/entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "${NOTIF_PORT:-8000}"]
