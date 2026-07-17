import logging
import os
from sqlmodel import SQLModel
from sqlalchemy import inspect, Column, text
from sqlalchemy.sql import quoted_name
from app.db.engine import engine
from app.db.audit_engine import audit_engine
# Import models to register them with metadata
from app.db import models  # noqa: F401
from app.db.audit_models import audit_metadata

logger = logging.getLogger(__name__)

def sync_db():
    """Synchronize the database schema with the SQLModel metadata."""
    logger.info("Synchronizing database schema with SQLModel...")

    try:
        # Reflect the current database schema
        inspector = inspect(engine)
        existing_tables = inspector.get_table_names()

        for table_name, table in SQLModel.metadata.tables.items():
            quoted_table_name = quoted_name(table_name, quote=True)
            if table_name not in existing_tables:
                # Create tables that do not exist
                logger.info(f"Creating table: {table_name}")
                table.create(engine)
            else:
                # Check for column differences in existing tables
                existing_columns = {col['name']: col for col in inspector.get_columns(table_name)}
                for column_name, column in table.columns.items():
                    quoted_column_name = quoted_name(column_name, quote=True)
                    if column_name not in existing_columns:
                        # Add new columns
                        logger.info(f"Adding new column '{column_name}' to table '{table_name}'")
                        with engine.connect() as connection:
                            connection.execute(
                                text(f"ALTER TABLE \"{table_name}\" ADD COLUMN \"{column_name}\" {column.type.compile(dialect=engine.dialect)}")
                            )
                    else:
                        existing_column = existing_columns[column_name]
                        if column.type.compile() != existing_column['type'] or column.nullable != existing_column['nullable']:
                            logger.info(f"Updating column '{column_name}' in table '{table_name}'")
                            with engine.connect() as connection:
                                connection.execute(
                                    text(f"ALTER TABLE \"{table_name}\" ALTER COLUMN \"{column_name}\" TYPE {column.type.compile(dialect=engine.dialect)}")
                                )
                                if column.nullable != existing_column['nullable']:
                                    nullable_action = "DROP NOT NULL" if column.nullable else "SET NOT NULL"
                                    connection.execute(
                                        text(f"ALTER TABLE \"{table_name}\" ALTER COLUMN \"{column_name}\" {nullable_action}")
                                    )

                # Check for columns to delete
                model_columns = set(table.columns.keys())
                for existing_column_name in existing_columns.keys():
                    if existing_column_name not in model_columns:
                        quoted_existing_column_name = quoted_name(existing_column_name, quote=True)
                        logger.info(f"Deleting column '{existing_column_name}' from table '{table_name}'")
                        with engine.connect() as connection:
                            connection.execute(
                                text(f"ALTER TABLE \"{table_name}\" DROP COLUMN \"{existing_column_name}\"")
                            )

        logger.info("Database schema synchronized successfully.")

    except Exception as e:
        logger.error(f"Failed to synchronize database schema: {e}")
        raise

def init_db():
    """Initialize the database using SQLModel metadata."""
    logger.info("Initializing database with SQLModel...")

    try:
        if os.getenv("CANVAS_ALLOW_CREATE_ALL", "true").lower() == "true":
            canvas_tables = [
                t for name, t in SQLModel.metadata.tables.items() if name != "agent"
            ]
            SQLModel.metadata.create_all(engine, tables=canvas_tables)

            audit_metadata.create_all(audit_engine)
        else:
            logger.info("Skipping SQLModel.metadata.create_all(); use Alembic migrations instead.")

        logger.info("Database initialized successfully.")

    except Exception as e:
        logger.error(f"Failed to initialize database: {e}")
        raise


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    init_db()