import asyncio
import json
from pathlib import Path

from sqlalchemy import select, text

from app.core.db.models.order import Invoice, Order, OrderItem, Payer, ProductOffer
from app.core.db.session import UnitOfWork, create_db_engine
from app.core.settings import DatabaseSettings

DEMO_ORDER_NUMBER = "853933"
DEMO_INVOICE_FILE = "invoice-demo.pdf"
ORDER_FILE = Path(__file__).resolve().parents[5] / "materials" / "order.json"


def load_demo_order() -> Order:
    """Подготавливает учебную заявку из JSON и сверяет рассчитанный итог."""
    data = json.loads(ORDER_FILE.read_text(encoding="utf-8"))
    payer = data["payer"]
    invoice = data["invoice"]
    if (
        data["number"] != DEMO_ORDER_NUMBER
        or not payer["isFictional"]
        or not invoice["isTraining"]
        or invoice["filename"] != DEMO_INVOICE_FILE
    ):
        raise ValueError("Unexpected demo order or training document")

    items: list[OrderItem] = []
    matched_count = 0
    total_kopecks = 0
    for line in data["items"]:
        item = OrderItem(
            position=line["id"],
            client_name=line["clientName"],
            quantity=line["quantity"],
            unit=line["unit"],
        )
        if line["status"] == "matched":
            item.offer = ProductOffer(
                supplier_name=line["supplierName"],
                supplier_sku=line["supplierSku"],
                unit_price_kopecks=line["unitPriceKopecks"],
                shipping_eta=line["shippingEta"],
            )
            matched_count += 1
            total_kopecks += item.quantity * item.offer.unit_price_kopecks
        elif line["status"] != "pending":
            raise ValueError("Unknown demo item status")
        items.append(item)

    if (len(items), matched_count, total_kopecks) != (
        data["totalCount"],
        data["processedCount"],
        data["totalKopecks"],
    ):
        raise ValueError("Demo order totals do not match the fixture")

    return Order(
        number=DEMO_ORDER_NUMBER,
        status="partially_matched",
        currency=data["currency"],
        payer=Payer(
            name=payer["name"],
            inn=payer["inn"],
            kpp=payer["kpp"],
            address=payer["address"],
            email=payer["email"],
        ),
        items=items,
        invoices=[
            Invoice(
                number=invoice["number"],
                payment_status=data["paymentStatus"],
                total_kopecks=total_kopecks,
                file_path=DEMO_INVOICE_FILE,
            )
        ],
    )


async def seed_demo_order(uow: UnitOfWork) -> None:
    """Записывает учебную заявку одной транзакцией при её отсутствии."""
    async with uow.transaction() as session:
        # Используем тот же ключ блокировки, что и при миграции.
        await session.execute(text("SELECT pg_advisory_xact_lock(853933)"))
        existing = await session.scalar(
            select(Order.id).where(Order.number == DEMO_ORDER_NUMBER)
        )
        if existing is None:
            session.add(load_demo_order())


async def main() -> None:
    """Загружает учебную заявку и освобождает подключения."""
    engine = create_db_engine(DatabaseSettings())
    try:
        await seed_demo_order(UnitOfWork(engine))
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
