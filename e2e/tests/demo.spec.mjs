import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { parse } from 'csv-parse/sync';

const materials = new URL('../../materials/', import.meta.url);
const fixture = JSON.parse(await readFile(new URL('order.json', materials), 'utf8'));
const items = parse(await readFile(new URL('positions.csv', materials), 'utf8'), {
  bom: true,
  columns: true,
  skip_empty_lines: true,
});
const invoicePdf = await readFile(new URL('invoice-demo.pdf', materials));
const rubles = new Intl.NumberFormat('ru-RU', {
  currency: 'RUB',
  style: 'currency',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const formatPrice = (kopecks) => rubles.format(Number(kopecks) / 100);
const downloadLink = (page) => page.getByRole('link', { name: /Скачать счёт/ });
const scenarioSelect = (page) => page.getByRole('combobox', { name: 'Сценарий демо' });

const scenarios = [
  { id: 'received', label: 'Заявка получена', count: 0, next: /Начнём подбор/ },
  { id: 'processing', label: 'Подбираем товары', count: 0, next: /Уточняем товары/ },
  { id: 'partially_matched', label: 'Подобрано частично', count: 9, next: /оставшейся позиции/ },
  { id: 'completed', label: 'Подбор завершён', count: 10, next: /Все позиции подобраны/ },
];

async function expectScenario(page, index) {
  const scenario = scenarios[index];
  await expect(scenarioSelect(page)).toHaveValue(scenario.id);
  const progress = page.getByRole('region', { name: 'Ход обработки' });
  await expect(progress.getByRole('progressbar')).toHaveAttribute('value', String(scenario.count));
  await expect(progress.getByRole('progressbar')).toHaveAttribute('max', '10');
  await expect(progress.getByText(scenario.next)).toBeVisible();

  const stages = progress.getByRole('list', { name: 'Этапы обработки' }).getByRole('listitem');
  await expect(stages).toHaveCount(scenarios.length);
  await expect(progress.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(stages.nth(index)).toHaveAttribute('aria-current', 'step');
  await expect(stages.nth(index)).toContainText(scenario.label);
  for (const stage of (await stages.all()).slice(0, index)) {
    await expect(stage).toContainText('пройдено');
  }

  if (scenario.count === 0) {
    await expect(downloadLink(page)).toHaveCount(0);
    await expect(page.getByText('Цена уточняется')).toBeVisible();
    await expect(page.getByText('Счёт пока недоступен.')).toBeVisible();
  } else {
    await expect(downloadLink(page)).toBeVisible();
    await expect(page.getByText('Не оплачено', { exact: true })).toBeVisible();
  }
}

test('открывает заявку без входа и сохраняет ведущие нули в реквизитах', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Заявка № ' + fixture.number })).toBeVisible();
  await expectScenario(page, 2);

  const payer = page.getByRole('region', { name: 'Плательщик' });
  await expect(payer.getByText(fixture.payer.name, { exact: true })).toBeVisible();
  await payer.locator('summary').click();
  for (const field of ['inn', 'kpp', 'address', 'email']) {
    await expect(payer.getByText(fixture.payer[field], { exact: true })).toBeVisible();
  }
  await expect(payer.getByText(/Вымышленные учебные реквизиты/)).toBeVisible();
  const invoice = page.getByRole('region', { name: 'Счёт по заявке' });
  await expect(invoice.getByText(formatPrice(13178600), { exact: true })).toBeVisible();
  await expect(invoice.getByText(/Итог может измениться/)).toBeVisible();
});

for (const [index, scenario] of scenarios.entries()) {
  test('сохраняет прямую ссылку и перезагрузку для ' + scenario.id, async ({ page }) => {
    await page.goto('/?scenario=' + scenario.id);
    await expectScenario(page, index);
    await page.reload();
    await expectScenario(page, index);
  });
}

test('записывает выбор в URL и восстанавливает его через историю', async ({ page }) => {
  await page.goto('/?scenario=received');
  await expectScenario(page, 0);
  await scenarioSelect(page).selectOption('completed');
  expect(new URL(page.url()).searchParams.get('scenario')).toBe('completed');
  await expectScenario(page, 3);

  const invoice = page.getByRole('region', { name: 'Счёт по заявке' });
  await expect(invoice.getByText(formatPrice(13678600), { exact: true })).toBeVisible();
  await expect(invoice.getByText(fixture.invoice.number, { exact: true })).toBeVisible();
  const originalTotal = invoice.getByText(/за первые 9 позиций/);
  await expect(originalTotal).toContainText(formatPrice(13178600));
  await expect(originalTotal).toContainText('Десятая позиция в счёт не входит');
  const last = page.getByRole('row').filter({ hasText: 'DEMO-010' });
  await expect(last.getByText('Тройник ПВХ DN160/110, 45°', { exact: true })).toBeVisible();
  await expect(last.locator('td').nth(2)).toContainText(formatPrice(125000));
  await expect(last.locator('td').nth(3)).toContainText(formatPrice(500000));
  await expect(last.locator('td').nth(4)).toContainText('5-7 рабочих дней после оплаты');

  await page.goBack();
  await expectScenario(page, 0);
  await page.goForward();
  await expectScenario(page, 3);
});

test('безопасно открывает основной снимок при неизвестном сценарии', async ({ page }) => {
  await page.goto('/?scenario=unknown');
  await expectScenario(page, 2);
});

test('скачивает исходный учебный PDF в обоих состояниях со счётом', async ({ page }) => {
  for (const scenario of ['partially_matched', 'completed']) {
    await page.goto('/?scenario=' + scenario);
    await expect(page.getByText(fixture.invoice.note, { exact: true })).toBeVisible();
    await expect(page.getByText('Не оплачено', { exact: true })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadLink(page).click(),
    ]);
    expect(download.suggestedFilename()).toBe(fixture.invoice.filename);
    expect(await download.failure()).toBeNull();
    expect((await readFile(await download.path())).equals(invoicePdf)).toBe(true);
  }
});

async function expectReadable(locator) {
  await expect(locator).toBeVisible();
  await expect.poll(() => locator.evaluate((element) => (
    element.scrollWidth <= element.clientWidth + 1 &&
    element.scrollHeight <= element.clientHeight + 1
  ))).toBe(true);
}

async function focusViaTab(page, target) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) {
      break;
    }
  }
  await expect(target).toBeFocused();
  await expect(target).toHaveJSProperty('tabIndex', 0);
  await expect(target).toHaveCSS('visibility', 'visible');
  expect(await target.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
}

for (const width of [360, 768, 1440]) {
  test.describe('ширина ' + width + ' px', () => {
    test.use({ viewport: { width, height: 900 } });

    test('показывает все поля из CSV без обрезания и прокрутки страницы по горизонтали', async ({ page }) => {
      await page.goto('/');
      expect(items).toHaveLength(10);

      const rows = page.getByRole('table', { name: 'Позиции заявки' }).locator('tbody tr');
      await expect(rows).toHaveCount(items.length);
      for (const [index, item] of items.entries()) {
        const row = rows.nth(index);
        const cells = row.locator('td');
        await expectReadable(cells.nth(0).getByText(item.clientName, { exact: true }));
        await expect(cells.nth(1)).toContainText(item.quantity + ' ' + item.unit);

        if (item.status === 'matched') {
          await expectReadable(cells.nth(0).getByText(item.supplierName, { exact: true }));
          await expect(cells.nth(0)).toContainText(item.supplierSku);
          await expect(cells.nth(2)).toContainText(formatPrice(item.unitPriceKopecks));
          await expect(cells.nth(3)).toContainText(formatPrice(item.lineTotalKopecks));
          await expect(cells.nth(4)).toContainText(item.shippingEta);
        } else {
          await expect(cells.nth(0).getByText('Ожидает подбора')).toBeVisible();
          for (const column of [2, 3, 4]) {
            await expect(cells.nth(column)).toContainText('Уточняется');
            await expect(cells.nth(column)).not.toContainText('₽');
          }
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });

    test('даёт дойти до действий через Tab и открыть реквизиты клавишей Enter', async ({ page }) => {
      await page.goto('/');
      await expect(downloadLink(page)).toBeVisible();
      await focusViaTab(page, scenarioSelect(page));
      await focusViaTab(page, downloadLink(page));
      const summary = page.getByRole('region', { name: 'Плательщик' }).locator('summary');
      await focusViaTab(page, summary);
      await page.keyboard.press('Enter');
      await expect(page.getByText(fixture.payer.inn, { exact: true })).toBeVisible();
    });
  });
}
