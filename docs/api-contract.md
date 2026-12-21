# Контракт чтения
GET /api/v1/demo/order?scenario=partially_matched возвращает один снимок. Допустимые значения перечислены в [описании заявки](domain.md). Без параметра открывается partially_matched. Некорректный параметр даёт 422. Одна структура для статического адаптера и API.

```ts
type Order = {
  number: string
  status: 'received' | 'processing' | 'partially_matched' | 'completed'
  currency: 'RUB'
  processed_count: number
  total_count: number
  total_kopecks: number
  payer: {name: string, inn: string, kpp: string, address: string, email: string}
  items: Array<{
    id: number
    client_name: string
    quantity: number
    unit: string
  } & ({status: 'pending', line_total_kopecks: null, offer: null} | {
    status: 'matched'
    line_total_kopecks: number
    offer: {supplier_name: string, supplier_sku: string, unit_price_kopecks: number, shipping_eta: string | null}
  })>
  invoices: Array<{
    id: number
    number: string
    payment_status: 'unpaid' | 'paid'
    total_kopecks: number
    download_url: string
  }>
}
```

Сумма пустого набора в API равна 0. Все числа целые. Позиции идут в исходном порядке. В демо download_url указывает на статический ресурс. В API это относительный путь GET /api/v1/demo/invoices/{invoice_id}/download, ответ application/pdf с Content-Disposition attachment. Для чужого или неизвестного документа 404. GET /health проверяет доступность приложения.

Сервисные исключения преобразуются в безопасный JSON с полем detail. Пример 404 — `{"detail":"Счёт не найден"}`. Непредвиденная ошибка даёт 500 без внутренних подробностей.
