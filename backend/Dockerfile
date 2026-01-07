# ═══════════════════════════════════════════════════════════════════════════
# Canvas Backend - Python FastAPI
# ═══════════════════════════════════════════════════════════════════════════

FROM python:3.13-slim AS base

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONFAULTHANDLER=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install UV for fast package management
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# ═══════════════════════════════════════════════════════════════════════════
# Dependencies stage
# ═══════════════════════════════════════════════════════════════════════════

FROM base AS dependencies

# Copy dependency files and README (required by hatchling)
COPY packages/canvas/backend/pyproject.toml packages/canvas/backend/README.md ./packages/canvas/backend/
COPY packages/canvas/backend/src ./packages/canvas/backend/src
COPY pyproject.toml ./

# Create virtual environment and install dependencies
RUN uv venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

WORKDIR /app/packages/canvas/backend
RUN uv pip install ".[dev]"

# ═══════════════════════════════════════════════════════════════════════════
# Production stage
# ═══════════════════════════════════════════════════════════════════════════

FROM base AS production

# Copy virtual environment from dependencies stage
COPY --from=dependencies /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Copy application code
COPY packages/canvas/backend/src ./src

WORKDIR /app

# Create non-root user for security
RUN useradd --create-home --shell /bin/bash appuser
USER appuser

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Run the application
CMD ["uvicorn", "reinvention_ai_canvas_backend.main:app", "--host", "0.0.0.0", "--port", "8000"]

