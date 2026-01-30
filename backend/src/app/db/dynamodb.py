import logging
import os

from app.core.config import settings

logger = logging.getLogger(__name__)

try:
    from abnosql import table
except Exception as e:
    logger.error(f"Failed to import abnosql: {e}")
    table = None


# Ensure environment variables expected by abnosql are set from settings
os.environ.setdefault("ABNOSQL_DB", settings.abnosql_db)
os.environ.setdefault("ABNOSQL_KEY_ATTRS", settings.abnosql_key_attrs)
os.environ.setdefault("ABNOSQL_TABLE", settings.abnosql_table)

if settings.aws_access_key_id:
    os.environ.setdefault("AWS_ACCESS_KEY_ID", settings.aws_access_key_id)
if settings.aws_secret_access_key:
    os.environ.setdefault("AWS_SECRET_ACCESS_KEY", settings.aws_secret_access_key)
if settings.aws_default_region:
    os.environ.setdefault("AWS_DEFAULT_REGION", settings.aws_default_region)
if settings.aws_endpoint_url:
    os.environ.setdefault("AWS_ENDPOINT_URL", settings.aws_endpoint_url)

logger.info(
    f"DB config: ABNOSQL_DB={os.environ.get('ABNOSQL_DB')}, "
    f"AWS_ENDPOINT_URL={os.environ.get('AWS_ENDPOINT_URL')}, "
    f"AWS_DEFAULT_REGION={os.environ.get('AWS_DEFAULT_REGION')}"
)


def get_table():
    """Return an AbNoSQL table instance or raise ImportError.

    This function centralizes DB wiring so other modules can import
    `get_table` and avoid setting env vars themselves.
    """
    if table is None:
        raise ImportError("abnosql library is not available")

    # abnosql.table reads configuration from env; pass the configured table name
    return table(os.environ.get("ABNOSQL_TABLE", settings.abnosql_table))


# create a module-level table instance for convenience; callers may import `tb`
tb = None
tb_init_error = None
try:
    tb = get_table()
    logger.info("Successfully initialized DynamoDB table")
except Exception as e:
    tb_init_error = str(e)
    logger.error(f"Failed to initialize DynamoDB table: {e}", exc_info=True)
