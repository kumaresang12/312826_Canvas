FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy source and project metadata, then install package
COPY pyproject.toml .
COPY app/ app/
RUN pip install --no-cache-dir -e .

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://localhost:{os.getenv(\"NOTIF_PORT\", \"8000\")}/health')" || exit 1

# Run the application (port configurable via NOTIF_PORT env var, defaults to 8000 for production)
# For local dev with port conflict, override with: docker run -e NOTIF_PORT=8001
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${NOTIF_PORT:-8000}"]
