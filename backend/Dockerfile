# Use specific version for reproducibility and slim for size
FROM python:3.11-slim

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=off \
    PIP_DISABLE_PIP_VERSION_CHECK=on \
    PYTHONPATH="/app/src:$PYTHONPATH"

# Install system dependencies
# build-essential and libpq-dev for potential compilation of python packages (e.g. psycopg)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy dependency file first to leverage Docker cache
COPY pyproject.toml ./

# Install production dependencies and this package (PEP 621 / pyproject.toml)
RUN pip install --no-cache-dir .

# Copy application code
COPY src ./src

# Create a non-root user for security (ECS Best Practice)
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

# Run the application
# --proxy-headers: trustworthy headers from the reverse proxy (ALB/Nginx)
# --forwarded-allow-ips: allow all IPs (for ECS/ALB) or specify CIDR
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
