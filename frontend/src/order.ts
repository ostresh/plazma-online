import { z } from 'zod'
import source from '../../materials/order.json'
import invoicePdf from '../../materials/invoice-demo.pdf?url'

const scenarioSchema = z.enum(['received', 'processing', 'partially_matched', 'completed'])
const kopecks = z.number().int().nonnegative()
const orderSchema = z.object({
  number: z.string(),
  status: scenarioSchema,
  currency: z.literal('RUB'),
  processed_count: z.number().int().nonnegative(),
  total_count: z.number().int().positive(),
  total_kopecks: kopecks,
  payer: z.object({ name: z.string(), inn: z.string(), kpp: z.string(), address: z.string(), email: z.string() }),
  items: z.array(z.object({
    id: z.number().int().positive(),
    client_name: z.string(),
    quantity: z.number().int().positive(),
    unit: z.string(),
  }).and(z.discriminatedUnion('status', [
    z.object({
      status: z.literal('pending'),
      line_total_kopecks: z.null(),
      offer: z.null(),
    }),
    z.object({
      status: z.literal('matched'),
      line_total_kopecks: kopecks,
      offer: z.object({
        supplier_name: z.string(),
        supplier_sku: z.string(),
        unit_price_kopecks: kopecks,
        shipping_eta: z.string().nullable(),
      }),
    }),
  ]))),
  invoices: z.array(z.object({
    id: z.number().int().positive(),
    number: z.string(),
    payment_status: z.enum(['unpaid', 'paid']),
    total_kopecks: kopecks,
    download_url: z.string().regex(/^\/api\/v1\/demo\/invoices\/\d+\/download$/),
  })),
})

declare global {
  interface Window { APP_MODE?: 'demo' | 'api' }
}

export type Scenario = z.infer<typeof scenarioSchema>
export type Order = z.infer<typeof orderSchema>
export type Item = Order['items'][number]
export const scenarios = scenarioSchema.options
export const defaultScenario: Scenario = 'partially_matched'

export function readScenario(search: string): Scenario {
  const result = scenarioSchema.safeParse(new URLSearchParams(search).get('scenario'))
  return result.success ? result.data : defaultScenario
}

export function demoOrder(scenario: Scenario): Order {
  const hasOffers = scenario === 'partially_matched' || scenario === 'completed'
  const items = source.items.map<Item>((item) => {
    const base = { id: item.id, client_name: item.clientName, unit: item.unit, quantity: item.quantity }
    if (!hasOffers) return { ...base, status: 'pending', offer: null, line_total_kopecks: null }
    if (item.supplierName !== null && item.supplierSku !== null && item.unitPriceKopecks !== null && item.lineTotalKopecks !== null) {
      return {
        ...base,
        status: 'matched',
        offer: {
          supplier_name: item.supplierName,
          supplier_sku: item.supplierSku,
          unit_price_kopecks: item.unitPriceKopecks,
          shipping_eta: item.shippingEta,
        },
        line_total_kopecks: item.lineTotalKopecks,
      }
    }
    if (scenario === 'completed') {
      const unitPrice = 125000
      return {
        ...base,
        status: 'matched',
        offer: {
          supplier_name: 'Тройник ПВХ DN160/110, 45°',
          supplier_sku: 'DEMO-010',
          unit_price_kopecks: unitPrice,
          shipping_eta: '5-7 рабочих дней после оплаты',
        },
        line_total_kopecks: item.quantity * unitPrice,
      }
    }
    return { ...base, status: 'pending', offer: null, line_total_kopecks: null }
  })
  return {
    number: source.number,
    status: scenario,
    currency: 'RUB',
    processed_count: items.filter((item) => item.status === 'matched').length,
    total_count: items.length,
    total_kopecks: items.reduce((sum, item) => sum + (item.line_total_kopecks ?? 0), 0),
    payer: source.payer,
    items,
    invoices: hasOffers ? [{
      id: 1,
      number: source.invoice.number,
      payment_status: 'unpaid',
      total_kopecks: source.totalKopecks,
      download_url: invoicePdf,
    }] : [],
  }
}

export async function fetchOrder(scenario: Scenario, signal?: AbortSignal): Promise<Order> {
  if (window.APP_MODE === 'demo') return demoOrder(scenario)
  if (window.APP_MODE !== 'api') throw new Error('Режим приложения не задан')

  const response = await fetch('/api/v1/demo/order?' + new URLSearchParams({ scenario }), { signal })
  if (!response.ok) throw new Error('Не удалось загрузить заявку')
  return orderSchema.parse(await response.json())
}

const rubles = new Intl.NumberFormat('ru-RU', { currency: 'RUB', style: 'currency', minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const money = (value: number) => rubles.format(value / 100)

export function positions(count: number) {
  const forms = { one: 'позиция', few: 'позиции', many: 'позиций', other: 'позиций', zero: 'позиций', two: 'позиции' }
  return count + ' ' + forms[new Intl.PluralRules('ru').select(count)]
}
