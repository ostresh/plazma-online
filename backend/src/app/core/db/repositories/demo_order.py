from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.db.models.order import Invoice, Order, OrderItem


async def get_order(session: AsyncSession, number: str) -> Order | None:
    """Читает заявку со всеми данными снимка в текущей транзакции."""
    result = await session.execute(
        select(Order)
        .where(Order.number == number)
        .options(
            selectinload(Order.payer),
            selectinload(Order.items).selectinload(OrderItem.offer),
            selectinload(Order.invoices),
        )
    )
    return result.scalar_one_or_none()


async def get_invoice(
    session: AsyncSession, order_number: str, invoice_id: int
) -> Invoice | None:
    """Читает счёт только в пределах указанной заявки."""
    result = await session.execute(
        select(Invoice)
        .join(Order, Invoice.order_id == Order.id)
        .where(Order.number == order_number, Invoice.id == invoice_id)
    )
    return result.scalar_one_or_none()
