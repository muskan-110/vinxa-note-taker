import logging
from typing import Generator, Optional
from fastapi import HTTPException
from sqlalchemy import MetaData, create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

logger = logging.getLogger("vinxa.database")

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


_engine: Optional[Engine] = None
_session_factory: Optional[sessionmaker[Session]] = None


def get_database_url() -> str:
    url = settings.DATABASE_URL
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set a PostgreSQL URL such as "
            "postgresql+psycopg://username:password@localhost:5432/vinxa."
        )
    if not url.startswith("postgresql"):
        raise RuntimeError(
            "Unsupported DATABASE_URL scheme. Vinxa requires PostgreSQL "
            "(e.g. postgresql+psycopg://username:password@localhost:5432/vinxa)."
        )
    return url


def get_engine() -> Engine:
    global _engine
    if _engine is None:
        url = get_database_url()
        _engine = create_engine(
            url,
            pool_pre_ping=True,
            pool_size=settings.DB_POOL_SIZE,
            max_overflow=settings.DB_MAX_OVERFLOW,
            pool_timeout=settings.DB_POOL_TIMEOUT,
            echo=settings.DB_ECHO,
        )
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    global _session_factory
    if _session_factory is None:
        _session_factory = sessionmaker(
            bind=get_engine(),
            autocommit=False,
            autoflush=False,
            expire_on_commit=False,
        )
    return _session_factory


def get_db() -> Generator[Session, None, None]:
    try:
        session_factory = get_session_factory()
    except RuntimeError as exc:
        logger.error("Database configuration error: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    db = session_factory()
    try:
        yield db
    except OperationalError as exc:
        db.rollback()
        logger.error("PostgreSQL connection error: %s", exc)
        raise HTTPException(
            status_code=503,
            detail="Database connection failed. Ensure PostgreSQL is running and DATABASE_URL is valid.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        logger.exception("Database transaction error: %s", exc)
        raise
    finally:
        db.close()


def check_database_connection() -> bool:
    engine = get_engine()
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return True
