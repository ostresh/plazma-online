# Выбор инструментов
React и TypeScript позволяют разделить длинную страницу на компоненты с типизированным контрактом. Vite собирает статику без сервера рендеринга. Tailwind и собственные компоненты с вариантами стилей задают общие правила оформления, Lucide предоставляет пиктограммы. TanStack Query разделяет запросы по сценарию, Zod проверяет ответы. npm ci воспроизводит lock-файл.

Согласованный серверный стек — Python 3.14, pip, FastAPI, Pydantic Settings, SQLAlchemy 2 async, asyncpg, PostgreSQL, Alembic. Готовый PDF не требует очереди задач. Celery и Redis отложены.

Docker Compose изолирует сервисы. Nginx отдаёт статику и проксирует запросы к API с того же домена. Проверки интерфейса — ESLint, Vitest, Testing Library и Playwright. Для сервера запланированы pytest, pytest-asyncio, HTTPX и Ruff.
