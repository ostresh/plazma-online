# Backend
До записи согласуй с Александром код и тесты. Python, pip, FastAPI, Pydantic v2, PostgreSQL, asyncpg, SQLAlchemy 2 async, Alembic, pytest, HTTPX, Ruff. Без Celery и Redis.
В src/app размещай api/schemas, api/v1/endpoints, core/db/models, core/db/repositories, services, core/exceptions. DTO при необходимости в core/dto. Сессия передаётся репозиториям, транзакцией управляет UnitOfWork. Сервисы выбрасывают собственные исключения, FastAPI возвращает безопасный detail. Аннотации типов, русские докстринги, английские логи.
