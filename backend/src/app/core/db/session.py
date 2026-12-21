from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.settings import DatabaseSettings


def create_db_engine(settings: DatabaseSettings) -> AsyncEngine:
    """Создаёт асинхронный движок PostgreSQL."""
    return create_async_engine(settings.url, pool_pre_ping=True)


class UnitOfWork:
    """Управляет сессией и транзакцией одной операции с БД."""

    def __init__(self, engine: AsyncEngine) -> None:
        """Создаёт фабрику сессий для переданного движка."""
        self.session_factory = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[AsyncSession]:
        """Подтверждает успешную операцию и откатывает её при исключении."""
        async with self.session_factory.begin() as session:
            yield session
