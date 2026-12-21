class DemoOrderNotFound(Exception):
    """Учебная заявка отсутствует."""


class DemoInvoiceNotFound(Exception):
    """Запрошенный счёт отсутствует среди доступных учебных документов."""
