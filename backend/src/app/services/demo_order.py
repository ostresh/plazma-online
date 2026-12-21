from pathlib import Path

from app.api.schemas.order import (
    InvoiceView,
    MatchedItemView,
    OfferView,
    OrderView,
    PayerView,
    PendingItemView,
    Scenario,
)
from app.core.db.models.order import Invoice, OrderItem
from app.core.db.repositories import demo_order as repository
from app.core.db.session import UnitOfWork
from app.core.exceptions.demo_order import DemoInvoiceNotFound, DemoOrderNotFound

DEMO_ORDER_NUMBER = "853933"
DEMO_INVOICE_NUMBER = "DEMO-853933"
DEMO_INVOICE_FILENAME = "invoice-demo.pdf"
DEMO_INVOICE_PATH = (
    Path(__file__).resolve().parents[4] / "materials" / DEMO_INVOICE_FILENAME
)
DEMO_API_PREFIX = "/api/v1/demo"


def is_demo_invoice(invoice: Invoice) -> bool:
    """Сверяет номер учебного счёта и имя утверждённого файла."""
    return (
        invoice.number == DEMO_INVOICE_NUMBER
        and invoice.file_path == DEMO_INVOICE_FILENAME
    )


def item_view(item: OrderItem, scenario: Scenario) -> PendingItemView | MatchedItemView:
    """Формирует снимок позиции без изменения сохранённого предложения."""
    fields = {
        "id": item.position,
        "client_name": item.client_name,
        "quantity": item.quantity,
        "unit": item.unit,
    }
    if scenario in ("received", "processing"):
        return PendingItemView(**fields)

    if item.offer is not None:
        offer = OfferView.model_validate(item.offer)
    elif scenario == "completed" and item.position == 10:
        offer = OfferView(
            supplier_name="Тройник ПВХ DN160/110, 45°",
            supplier_sku="DEMO-010",
            unit_price_kopecks=125_000,
            shipping_eta="5-7 рабочих дней после оплаты",
        )
    else:
        return PendingItemView(**fields)

    return MatchedItemView(
        **fields,
        offer=offer,
        line_total_kopecks=item.quantity * offer.unit_price_kopecks,
    )


async def read_order(uow: UnitOfWork, scenario: Scenario) -> OrderView:
    """Получает учебную заявку и вычисляет суммы выбранного снимка."""
    async with uow.transaction() as session:
        order = await repository.get_order(session, DEMO_ORDER_NUMBER)
        if order is None:
            raise DemoOrderNotFound()

        items = [item_view(item, scenario) for item in order.items]
        matched = [item for item in items if isinstance(item, MatchedItemView)]
        invoices = [
            InvoiceView.model_validate(
                {
                    "id": invoice.id,
                    "number": invoice.number,
                    "payment_status": invoice.payment_status,
                    "total_kopecks": invoice.total_kopecks,
                    "download_url": f"{DEMO_API_PREFIX}/invoices/{invoice.id}/download",
                }
            )
            for invoice in order.invoices
            if scenario in ("partially_matched", "completed")
            and is_demo_invoice(invoice)
        ]
        return OrderView(
            number=order.number,
            status=scenario,
            currency=order.currency,
            processed_count=len(matched),
            total_count=len(items),
            total_kopecks=sum(item.line_total_kopecks for item in matched),
            payer=PayerView.model_validate(order.payer),
            items=items,
            invoices=invoices,
        )


async def invoice_path(uow: UnitOfWork, invoice_id: int) -> Path:
    """Возвращает фиксированный PDF для подтверждённого учебного счёта."""
    if not 0 < invoice_id <= 2**63 - 1:
        raise DemoInvoiceNotFound()

    async with uow.transaction() as session:
        invoice = await repository.get_invoice(session, DEMO_ORDER_NUMBER, invoice_id)
        if invoice is None or not is_demo_invoice(invoice):
            raise DemoInvoiceNotFound()

    return DEMO_INVOICE_PATH
