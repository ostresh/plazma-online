from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse

from app.api.schemas.order import OrderView, Scenario
from app.core.db.session import UnitOfWork
from app.services import demo_order

router = APIRouter(prefix=demo_order.DEMO_API_PREFIX)


def get_unit_of_work(request: Request) -> UnitOfWork:
    """Получает диспетчер транзакций приложения."""
    return request.app.state.unit_of_work


UowDependency = Annotated[UnitOfWork, Depends(get_unit_of_work)]


@router.get("/order")
async def get_order(
    uow: UowDependency, scenario: Scenario = "partially_matched"
) -> OrderView:
    """Возвращает один демонстрационный снимок заявки."""
    return await demo_order.read_order(uow, scenario)


@router.get(
    "/invoices/{invoice_id}/download",
    response_class=FileResponse,
    responses={200: {"content": {"application/pdf": {}}}},
)
async def download_invoice(invoice_id: int, uow: UowDependency) -> FileResponse:
    """Выдаёт учебный PDF как вложение."""
    path = await demo_order.invoice_path(uow, invoice_id)
    return FileResponse(path, media_type="application/pdf", filename=path.name)
