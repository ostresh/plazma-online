import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api.v1.endpoints.demo_order import router
from app.core.db.session import UnitOfWork, create_db_engine
from app.core.exceptions.demo_order import DemoInvoiceNotFound, DemoOrderNotFound
from app.core.settings import DatabaseSettings

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Создаёт движок БД и освобождает его при остановке."""
    engine = create_db_engine(DatabaseSettings())
    application.state.unit_of_work = UnitOfWork(engine)
    try:
        yield
    finally:
        await engine.dispose()


app = FastAPI(title="Кабинет покупателя", lifespan=lifespan)
app.include_router(router)


@app.exception_handler(DemoOrderNotFound)
async def order_not_found(request: Request, error: DemoOrderNotFound) -> JSONResponse:
    """Преобразует отсутствие заявки в безопасный ответ."""
    return JSONResponse(status_code=404, content={"detail": "Заявка не найдена"})


@app.exception_handler(DemoInvoiceNotFound)
async def invoice_not_found(
    request: Request, error: DemoInvoiceNotFound
) -> JSONResponse:
    """Преобразует отсутствие счёта в безопасный ответ."""
    return JSONResponse(status_code=404, content={"detail": "Счёт не найден"})


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception) -> JSONResponse:
    """Записывает ошибку в журнал и скрывает детали от клиента."""
    logger.error("Unhandled API error", exc_info=error)
    return JSONResponse(
        status_code=500, content={"detail": "Внутренняя ошибка сервера"}
    )


@app.get("/health")
async def health() -> dict[str, str]:
    """Возвращает состояние HTTP-приложения."""
    return {"status": "ok"}
