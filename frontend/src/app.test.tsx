import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './app'
import { demoOrder, fetchOrder } from './order'

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><App /></QueryClientProvider>)
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  window.APP_MODE = 'demo'
})

afterEach(() => vi.unstubAllGlobals())

describe('кабинет покупателя', () => {
  it('показывает исходную заявку, девять предложений и доступный учебный счёт', async () => {
    renderApp()
    expect(await screen.findByRole('heading', { name: 'Заявка № 853933' })).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveValue(9)
    expect(screen.getByText('131 786 ₽')).toBeVisible()
    const unmatched = screen.getByText('Тройник DN160/110 45°').closest('tr')!
    expect(within(unmatched).getByText('Ожидает подбора')).toBeVisible()
    expect(within(unmatched).getAllByText('Уточняется')).toHaveLength(3)
    const link = screen.getByRole('link', { name: 'Скачать счёт (PDF)' })
    expect(link.getAttribute('href')).toMatch(/invoice-demo.*\.pdf$/)
    expect(link).toHaveAttribute('download', 'invoice-demo.pdf')
  })

  it('меняет заявку и обновляет URL при выборе сценария', async () => {
    renderApp()
    await screen.findByRole('heading', { name: 'Заявка № 853933' })
    const user = userEvent.setup()
    const select = screen.getByRole('combobox', { name: 'Сценарий демо' })
    await user.selectOptions(select, 'processing')
    expect(await screen.findByText('Цена уточняется')).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveValue(0)
    expect(screen.queryByRole('link', { name: 'Скачать счёт (PDF)' })).toBeNull()
    await user.selectOptions(select, 'completed')
    expect(await screen.findByText('136 786 ₽')).toBeVisible()
    expect(screen.getByText(/Десятая позиция в счёт не входит/)).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveValue(10)
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Подбор завершён')
    expect(window.location.search).toBe('?scenario=completed')
  })

  it('показывает состояние ошибки API и позволяет повторить запрос', async () => {
    window.APP_MODE = 'api'
    const valid = demoOrder('partially_matched')
    valid.invoices[0].download_url = '/api/v1/demo/invoices/1/download'
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true, json: async () => valid })
    vi.stubGlobal('fetch', fetch)

    renderApp()
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить заявку')
    expect(screen.queryByRole('progressbar')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Повторить загрузку' }))
    expect(await screen.findByRole('heading', { name: 'Заявка № 853933' })).toBeVisible()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/demo/order?scenario=partially_matched')
  })

  it('отклоняет ответ API с неподдерживаемым адресом скачивания', async () => {
    window.APP_MODE = 'api'
    const order = demoOrder('partially_matched')
    order.invoices[0].download_url = '/invoice-demo.pdf'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => order }))
    await expect(fetchOrder('partially_matched')).rejects.toThrow()
  })

  it('не заменяет данные демо при отсутствии конфигурации', async () => {
    delete window.APP_MODE
    await expect(fetchOrder('received')).rejects.toThrow('Режим приложения не задан')
  })
})
