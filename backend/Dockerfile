# Use specific version for reproducibility and slim for size
FROM python:3.11-slim

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=off \
    PIP_DISABLE_PIP_VERSION_CHECK=on \
    POETRY_VERSION=1.8.2 \
    POETRY_HOME="/opt/poetry" \
    POETRY_VIRTUALENVS_CREATE=false \
    POETRY_NO_INTERACTION=1 \
    PYTHONPATH="/app/src"

# Add poetry to PATH
ENV PATH="$POETRY_HOME/bin:$PATH"

# Install system dependencies
# curl for poetry installation
# build-essential and libpq-dev for potential compilation of python packages (e.g. psycopg2)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# NOTE: LibreOffice and wkhtmltopdf were removed from this image to avoid
# large installs and apt failures in slim images. Use one of the following
# approaches for document conversion at runtime:
#  - Run a separate conversion service/container (recommended) based on a
#    LibreOffice image and call it from this app.
#  - Install `libreoffice`/`wkhtmltopdf` on the host or a separate image
#    and mount/use it from the app container.

# Install Poetry
RUN curl -sSL https://install.python-poetry.org | python3 -

# Set working directory
WORKDIR /app

COPY pyproject.toml poetry.lock* ./
# Copy Alembic config and migrations
COPY alembic.ini ./
COPY migrations ./migrations

# Install dependencies
# --without dev: Prod only
# --no-root: Don't install the project package itself yet, just dependencies
RUN poetry lock --no-update && poetry install --without dev --no-root

# Copy application code
COPY src ./src
# Copy entrypoint
COPY entrypoint.sh /entrypoint.sh

# Fix line endings + permissions (run as root)
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

# Create user
RUN addgroup --system --gid 1001 appgroup && \
    adduser --system --uid 1001 --gid 1001 appuser


# Change ownership of the app directory
RUN chown -R appuser:appgroup /app

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 8000

# Health check (Adjust path to your actual health check endpoint)
HEALTHCHECK --interval=30s --timeout=30s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:8000/v1/health/ || exit 1
  
ENTRYPOINT ["/entrypoint.sh"]
CMD ["uvicorn", "src.app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]