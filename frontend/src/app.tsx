import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Building2, Check, ChevronDown, Download, FileText, ListChecks, Package, ShieldCheck } from 'lucide-react'
import { buttonClass } from './button'
import { fetchOrder, money, positions, readScenario, scenarios } from './order'
import type { Item, Order, Scenario } from './order'

const statusLabels: Record<Scenario, string> = {
  received: 'Заявка получена',
  processing: 'Подбираем товары',
  partially_matched: 'Подобрано частично',
  completed: 'Подбор завершён',
}

function orderMessage(order: Order) {
  switch (order.status) {
    case 'received': return 'Начнём подбор товаров. От вас пока ничего не требуется.'
    case 'processing': return 'Уточняем товары, цены и сроки отгрузки. От вас пока ничего не требуется.'
    case 'partially_matched': {
      const remaining = order.total_count - order.processed_count
      return (remaining === 1 ? 'Продолжаем подбор оставшейся позиции.' : 'Ещё в работе ' + positions(remaining) + '.') + ' Можно скачать счёт на подобранные товары.'
    }
    case 'completed': return order.invoices.length ? 'Все позиции подобраны. Ожидайте отдельный счёт на последнюю позицию.' : 'Все позиции подобраны.'
  }
}

function Progress({ order }: { order: Order }) {
  const activeStage = scenarios.indexOf(order.status)
  return (
    <section className="panel progress-panel" aria-labelledby="progress-heading">
      <div className="section-title"><ListChecks aria-hidden="true" size={18} /><h2 id="progress-heading">Ход обработки</h2></div>
      <p className="progress-title" id="progress-label">Подобрано {order.processed_count} из {positions(order.total_count)}</p>
      <p className="progress-copy">{orderMessage(order)}</p>
      <progress aria-labelledby="progress-label" value={order.processed_count} max={order.total_count} />
      <ol className="steps" aria-label="Этапы обработки">
        {scenarios.map((stage, index) => (
          <li key={stage} className={index < activeStage ? 'done' : undefined} aria-current={index === activeStage ? 'step' : undefined}>
            <span className="step-marker" aria-hidden="true">{index < activeStage && <Check size={14} strokeWidth={2.5} />}</span>
            <span>{statusLabels[stage]}</span>
            {index < activeStage && <span className="sr-only"> — пройдено</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Invoice({ order }: { order: Order }) {
  const invoice = order.invoices[0]
  const differs = invoice && order.total_kopecks !== invoice.total_kopecks
  return (
    <section className="panel invoice-panel" aria-labelledby="invoice-heading">
      <div className="section-title"><FileText aria-hidden="true" size={18} /><h2 id="invoice-heading">Счёт по заявке</h2></div>
      {order.processed_count === 0 ? (
        <p className="unpriced">Цена уточняется</p>
      ) : (
        <>
          <p className="invoice-caption">Итог по {order.processed_count} подобранным позициям</p>
          <p className="invoice-amount">{money(order.total_kopecks)}</p>
          {order.status === 'partially_matched' && <p className="invoice-hint">Итог может измениться после завершения подбора.</p>}
        </>
      )}
      <div className="invoice-action">
        {invoice ? (
          <>
            <div className="invoice-meta">
              <span>{invoice.number}</span>
              <span className={'payment ' + invoice.payment_status}>{invoice.payment_status === 'paid' ? 'Оплачено' : 'Не оплачено'}</span>
            </div>
            {differs && <p className="invoice-hint">Счёт на {money(invoice.total_kopecks)} выставлен за первые 9 позиций. Десятая позиция в счёт не входит.</p>}
            <a className={buttonClass('primary', 'w-full')} href={invoice.download_url} download="invoice-demo.pdf">
              <Download aria-hidden="true" size={18} /> Скачать счёт (PDF)
            </a>
            <p className="training-note"><ShieldCheck aria-hidden="true" size={15} /> Учебный счёт. Не для реальных платежей.</p>
          </>
        ) : <p className="invoice-hint">Счёт пока недоступен.</p>}
      </div>
    </section>
  )
}

function Payer({ payer }: { payer: Order['payer'] }) {
  return (
    <section className="panel payer-panel" aria-labelledby="payer-heading">
      <div className="section-title"><Building2 aria-hidden="true" size={18} /><h2 id="payer-heading">Плательщик</h2></div>
      <p className="payer-name">{payer.name}</p>
      <details>
        <summary>Реквизиты <ChevronDown aria-hidden="true" size={17} /></summary>
        <dl>
          <div><dt>ИНН</dt><dd>{payer.inn}</dd></div>
          <div><dt>КПП</dt><dd>{payer.kpp}</dd></div>
          <div><dt>Адрес</dt><dd>{payer.address}</dd></div>
          <div><dt>Эл. почта</dt><dd>{payer.email}</dd></div>
        </dl>
        <p className="training-note">Вымышленные учебные реквизиты.</p>
      </details>
    </section>
  )
}

function Unknown() {
  return <><span className="desktop-unknown" aria-hidden="true">—</span><span className="unknown-text">Уточняется</span></>
}

function ItemRow({ item }: { item: Item }) {
  return (
    <tr role="row">
      <td role="cell" className="product">
        <p className="product-label">В заявке</p>
        <p className="client-name">{item.client_name}</p>
        {item.offer ? (
          <>
            <p className="product-label offer-label">Предложено</p>
            <p>{item.offer.supplier_name}</p>
            <p className="sku">Арт. {item.offer.supplier_sku}</p>
          </>
        ) : <p className="status partially_matched pending">Ожидает подбора</p>}
      </td>
      <td role="cell" className="quantity"><span className="mobile-label" aria-hidden="true">Кол-во</span>{item.quantity} {item.unit}</td>
      <td role="cell" className="price"><span className="mobile-label" aria-hidden="true">Цена за ед.</span>{item.offer === null ? <Unknown /> : money(item.offer.unit_price_kopecks)}</td>
      <td role="cell" className="line-total"><span className="mobile-label" aria-hidden="true">Сумма</span>{item.line_total_kopecks === null ? <Unknown /> : money(item.line_total_kopecks)}</td>
      <td role="cell" className="shipping"><span className="mobile-label" aria-hidden="true">Отгрузка</span>{item.offer?.shipping_eta ?? <Unknown />}</td>
    </tr>
  )
}

function Items({ order }: { order: Order }) {
  return (
    <section className="panel items-panel" aria-labelledby="items-heading">
      <header className="items-header">
        <div className="section-title"><Package aria-hidden="true" size={18} /><h2 id="items-heading">Позиции заявки</h2></div>
        <span className="count">{positions(order.total_count)}</span>
      </header>
      <table className="items" aria-labelledby="items-heading" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Товар</th><th scope="col" role="columnheader">Кол-во</th><th scope="col" role="columnheader">Цена за ед.</th><th scope="col" role="columnheader">Сумма</th><th scope="col" role="columnheader">Отгрузка</th>
          </tr>
        </thead>
        <tbody role="rowgroup">{order.items.map((item) => <ItemRow key={item.id} item={item} />)}</tbody>
      </table>
    </section>
  )
}

export function App() {
  const [scenario, setScenario] = useState(() => readScenario(window.location.search))
  const { data: order, isPending, isError, refetch } = useQuery({
    queryKey: ['order', scenario],
    queryFn: ({ signal }) => fetchOrder(scenario, signal),
    staleTime: 30_000,
  })

  useEffect(() => {
    const syncScenario = () => setScenario(readScenario(window.location.search))
    window.addEventListener('popstate', syncScenario)
    return () => window.removeEventListener('popstate', syncScenario)
  }, [])

  function selectScenario(value: string) {
    const next = readScenario(new URLSearchParams({ scenario: value }).toString())
    const url = new URL(window.location.href)
    url.searchParams.set('scenario', next)
    window.history.pushState(null, '', url)
    setScenario(next)
  }

  return (
    <>
      <a className="skip-link" href="#content">Перейти к заявке</a>
      <header className="top-bar">
        <div className="container top-bar-inner">
          <div className="brand"><img src="/mark.svg" alt="" width="32" height="32" /><span>Плазма</span></div>
          <span className="top-caption">Кабинет покупателя</span>
        </div>
      </header>
      <main className="container page" id="content">
        <header className="page-header">
          <div>
            <h1>{order ? 'Заявка № ' + order.number : 'Заявка покупателя'}</h1>
            <div className="order-status" role="status" aria-atomic="true">
              {order && !isError && <span className={'status ' + order.status}><span className="status-dot" />{statusLabels[order.status]}</span>}
              {isPending && 'Загружаем заявку…'}
            </div>
          </div>
          <div className="scenario">
            <label htmlFor="scenario">Сценарий демо</label>
            <div className="scenario-input">
              <select id="scenario" value={scenario} onChange={(event) => selectScenario(event.target.value)}>
                {scenarios.map((value) => <option value={value} key={value}>{statusLabels[value]}</option>)}
              </select>
              <ChevronDown aria-hidden="true" size={17} />
            </div>
          </div>
        </header>
        {isError ? (
          <section className="panel error-panel" aria-labelledby="error-heading">
            <h2 id="error-heading" role="alert">Не удалось загрузить заявку</h2>
            <button type="button" className={buttonClass('outline')} onClick={() => void refetch()}>Повторить загрузку</button>
          </section>
        ) : order && (
          <div className="order-layout">
            <div className="order-main"><Progress order={order} /><Items order={order} /></div>
            <aside className="order-side" aria-label="Счёт и плательщик"><Invoice order={order} /><Payer payer={order.payer} /></aside>
          </div>
        )}
      </main>
    </>
  )
}
