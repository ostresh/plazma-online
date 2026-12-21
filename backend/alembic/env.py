import asyncio

from alembic import context
from sqlalchemy import Connection, pool, text
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.db.models.order import Base
from app.core.settings import DatabaseSettings


def configure_migrations(connection: Connection) -> None:
    """Применяет миграции после получения блокировки запуска."""
    connection.execute(text("SELECT pg_advisory_lock(853933)"))
    connection.commit()
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_online() -> None:
    """Запускает миграции через отдельное асинхронное подключение."""
    engine = create_async_engine(DatabaseSettings().url, poolclass=pool.NullPool)
    try:
        async with engine.connect() as connection:
            await connection.run_sync(configure_migrations)
    finally:
        await engine.dispose()


def run_offline() -> None:
    """Формирует PostgreSQL SQL без подключения к базе."""
    context.configure(
        dialect_name="postgresql",
        target_metadata=Base.metadata,
        literal_binds=True,
    )
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    run_offline()
else:
    asyncio.run(run_online())
