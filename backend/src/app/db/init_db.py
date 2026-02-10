import logging
from sqlmodel import SQLModel
from app.db.engine import engine
# Import models to register them with metadata
from app.db import models  # noqa: F401

logger = logging.getLogger(__name__)

def init_db():
    """Initialize the database using SQLModel metadata."""
    logger.info("Initializing database with SQLModel...")
    
    try:
        # Create all tables defined in SQLModel classes
        SQLModel.metadata.create_all(engine)
            
        logger.info("Database initialized successfully.")
        
    except Exception as e:
        logger.error(f"Failed to initialize database: {e}")
        raise

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    init_db()
