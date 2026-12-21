from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings
from sqlalchemy import URL


class DatabaseSettings(BaseSettings):
    """Читает параметры PostgreSQL из окружения приложения."""

    postgres_host: str = "localhost"
    postgres_port: int = Field(default=5432, ge=1, le=65535)
    postgres_db: str = "plazma"
    postgres_user: str = "plazma"
    postgres_password: SecretStr = Field(min_length=1)

    @property
    def url(self) -> URL:
        """Собирает адрес подключения для SQLAlchemy."""
        return URL.create(
            "postgresql+asyncpg",
            username=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )
