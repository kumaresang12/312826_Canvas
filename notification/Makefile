.help-command:
	@echo "Available commands:"
	@echo "  make help             Show this help"
	@echo "  make install          Install dependencies"
	@echo "  make dev              Start development services (with notification service on 8001)"
	@echo "  make dev-down         Stop development services"
	@echo "  make run              Run the service (local dev on port 8001)"
	@echo "  make run-prod         Run the service (production on port 8000)"
	@echo "  make test             Run tests"
	@echo "  make migrations       Run database migrations"
	@echo "  make format           Format code with ruff"
	@echo "  make lint             Lint code with ruff"
	@echo "  make type-check       Type check with mypy"

.PHONY: help
help: .help-command

.PHONY: install
install:
	pip install -e ".[dev]"

.PHONY: dev
dev:
	docker-compose up -d
	@echo "Services started. Waiting for health checks..."
	sleep 10

.PHONY: dev-down
dev-down:
	docker-compose down

.PHONY: run
run:
	NOTIF_PORT=8001 uvicorn app.main:app --reload --host 0.0.0.0

.PHONY: run-prod
run-prod:
	uvicorn app.main:app --host 0.0.0.0 --port 8000

.PHONY: test
test:
	pytest tests/ -v

.PHONY: migrations
migrations:
	alembic upgrade head

.PHONY: format
format:
	ruff format app tests

.PHONY: lint
lint:
	ruff check app tests

.PHONY: type-check
type-check:
	mypy app tests
