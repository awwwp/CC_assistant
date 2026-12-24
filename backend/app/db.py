from sqlalchemy import Connection, Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings


def configure_sqlite(target: Engine) -> None:
    """Apply the same connection policy to the application and Alembic."""
    if target.dialect.name != "sqlite":
        return

    @event.listens_for(target, "connect")
    def enable_foreign_keys(connection, _record) -> None:
        connection.execute("PRAGMA foreign_keys = ON")
        if connection.execute("PRAGMA foreign_keys").fetchone() != (1,):
            raise RuntimeError("SQLite foreign-key enforcement is disabled")


def check_sqlite_integrity(connection: Connection) -> None:
    if connection.dialect.name != "sqlite":
        return
    try:
        if connection.exec_driver_sql("PRAGMA foreign_keys").scalar() != 1:
            raise RuntimeError("SQLite foreign-key enforcement is disabled")
        if connection.exec_driver_sql("PRAGMA foreign_key_check").first() is not None:
            raise RuntimeError(
                "SQLite foreign key violations found. Check the database before writing."
            )
    finally:
        # SQLite starts an implicit read transaction for the pragma query.
        # Leave the connection clean so Alembic can open its migration transaction.
        connection.rollback()


connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args)
configure_sqlite(engine)

with engine.connect() as _connection:
    if _connection.dialect.name == "sqlite":
        check_sqlite_integrity(_connection)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass
