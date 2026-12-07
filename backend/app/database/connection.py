"""Reusable MySQL / TiDB Cloud connection helper using mysql-connector-python."""

from contextlib import contextmanager
import logging
from pathlib import Path
from typing import Any, Generator
import certifi
import mysql.connector
from mysql.connector import errorcode

from app.config.settings import Settings, get_settings

logger = logging.getLogger("founderreach.db")


class DatabaseConnectionError(Exception):
    """Raised when the MySQL server cannot be reached or authentication fails."""


class DatabaseQueryError(Exception):
    """Raised when a MySQL query or transaction fails."""


def _sanitize_mysql_error(err: mysql.connector.Error) -> str:
    """Return a safe, user-readable MySQL error without leaking credentials."""
    errno = getattr(err, "errno", None)
    if errno == errorcode.ER_ACCESS_DENIED_ERROR:
        return "MySQL authentication failed. Verify DB_USER and DB_PASSWORD in .env."
    if errno == errorcode.ER_BAD_DB_ERROR:
        return "Configured MySQL database does not exist. Verify DB_NAME in .env."
    if errno in (errorcode.CR_CONN_HOST_ERROR, errorcode.CR_CONNECTION_ERROR, 2003):
        return "Unable to connect to the MySQL server. Ensure MySQL is running and reachable."
    if errno == errorcode.ER_DUP_ENTRY:
        return "Duplicate record violates a unique constraint."
    if errno in (errorcode.ER_NO_REFERENCED_ROW_2, errorcode.ER_ROW_IS_REFERENCED_2):
        return "Operation violates a foreign key constraint."
    return "A database error occurred while processing the request."


def _resolve_ca_path(configured_ca: str) -> str | None:
    """Resolve a CA certificate bundle path for TLS verification."""
    if configured_ca:
        return configured_ca
    system_ca = Path("/etc/ssl/certs/ca-certificates.crt")
    if system_ca.is_file():
        return str(system_ca)
    return certifi.where()


def _resolve_ssl_kwargs(cfg: Settings) -> dict[str, Any]:
    """Build mysql-connector-python TLS parameters compatible with local MySQL and TiDB Cloud."""
    mode = cfg.db_ssl_mode
    if not mode:
        if cfg.db_host.lower().endswith(".tidbcloud.com") or cfg.db_port == 4000:
            mode = "VERIFY_IDENTITY"
        else:
            return {}

    if mode == "DISABLED":
        return {"ssl_disabled": True}

    kwargs: dict[str, Any] = {"ssl_disabled": False}
    ca_path = _resolve_ca_path(cfg.db_ssl_ca)

    if mode == "REQUIRED":
        if cfg.db_ssl_ca:
            kwargs["ssl_ca"] = cfg.db_ssl_ca
    elif mode == "VERIFY_CA":
        kwargs["ssl_verify_cert"] = True
        if ca_path:
            kwargs["ssl_ca"] = ca_path
    elif mode == "VERIFY_IDENTITY":
        kwargs["ssl_verify_cert"] = True
        kwargs["ssl_verify_identity"] = True
        if ca_path:
            kwargs["ssl_ca"] = ca_path

    return kwargs


def get_connection():
    """Open and return a new MySQL/TiDB connection using configured settings."""
    cfg = get_settings()
    if not cfg.db_user:
        raise DatabaseConnectionError(
            "Database user (DB_USER) is not configured in environment variables."
        )

    connect_kwargs: dict[str, Any] = {
        "host": cfg.db_host,
        "port": cfg.db_port,
        "user": cfg.db_user,
        "password": cfg.db_password,
        "database": cfg.db_name,
        "charset": "utf8mb4",
        "use_unicode": True,
        "autocommit": False,
        "connection_timeout": cfg.db_connect_timeout,
        **_resolve_ssl_kwargs(cfg),
    }

    try:
        conn = mysql.connector.connect(**connect_kwargs)
        return conn
    except mysql.connector.Error as err:
        logger.error(
            "Database connection error (errno=%s): %s",
            getattr(err, "errno", None),
            getattr(err, "msg", type(err).__name__),
        )
        raise DatabaseConnectionError(_sanitize_mysql_error(err)) from err


@contextmanager
def get_db_cursor(
    dictionary: bool = True,
    commit: bool = False,
) -> Generator[tuple[Any, Any], None, None]:
    """Context manager yielding (connection, cursor) with safe transaction & cleanup."""
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor(dictionary=dictionary)
        yield conn, cursor
        if commit:
            conn.commit()
    except mysql.connector.Error as err:
        logger.error(
            "Database query error (errno=%s): %s",
            getattr(err, "errno", None),
            getattr(err, "msg", type(err).__name__),
        )
        if conn.is_connected():
            conn.rollback()
        raise DatabaseQueryError(_sanitize_mysql_error(err)) from err
    except Exception:
        if conn.is_connected():
            conn.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        if conn.is_connected():
            conn.close()


def test_db_connection() -> dict[str, Any]:
    """Verify MySQL connectivity and inspect expected table row counts."""
    with get_db_cursor(dictionary=True, commit=False) as (_, cursor):
        cursor.execute("SELECT 1 AS ok")
        ping_row = cursor.fetchone()

        cursor.execute("SHOW TABLES")
        raw_tables = cursor.fetchall()
        tables = [next(iter(row.values())) for row in raw_tables]

        counts: dict[str, int] = {}
        for table_name in ("startups", "founders", "user_profiles", "outreach_records"):
            if table_name in tables:
                cursor.execute(f"SELECT COUNT(*) AS total FROM `{table_name}`")
                counts[table_name] = int(cursor.fetchone()["total"])

    cfg = get_settings()
    return {
        "connected": bool(ping_row and ping_row.get("ok") == 1),
        "database": cfg.db_name,
        "tables": sorted(tables),
        "record_counts": counts,
    }
