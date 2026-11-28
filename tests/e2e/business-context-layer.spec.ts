import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';

const route = '/business-context-layer/';
test('audit form validates contact and prepares a private Telegram draft without claiming delivery', async ({
  page,
  context,
}) => {
  await context.route('https://t.me/**', (r) => r.fulfill({ body: 'Telegram draft preview' }));
  await page.goto(route + '?utm_source=test');
  await page.getByLabel('Ваш телефон или Telegram').fill('invalid contact');
  await page.locator('[name="consent"]').check();
  await page.getByRole('button', { name: 'Подготовить заявку в Telegram' }).click();
  await expect(page.locator('#bcl-telegram-retry')).toBeHidden();
  expect(
    await page.locator('#bcl-contact').evaluate((el: HTMLInputElement) => el.validity.valid),
  ).toBe(false);
  await page.getByLabel('Ваш телефон или Telegram').fill('@audit_owner');
  await page.getByLabel('Как к вам обращаться').fill('Анна');
  await page
    .getByLabel('Компания и что хотите прояснить')
    .fill('ООО Пример & партнёры\nПочему падает маржа?');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Подготовить заявку в Telegram' }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  const draft = new URL(popup.url());
  expect(draft.origin).toBe('https://t.me');
  expect(draft.pathname).toBe('/pavel_stoyanov');
  expect(draft.searchParams.get('text')).toContain('Контакт: @audit_owner');
  expect(draft.searchParams.get('text')).toContain('Имя: Анна');
  expect(draft.searchParams.get('text')).toContain('ООО Пример & партнёры\nПочему падает маржа?');
  expect(draft.searchParams.get('text')).not.toContain('utm_source');
  await expect(page.getByRole('status')).toContainText('Отправьте сообщение в Telegram');
  const storage = await context.storageState();
  expect(JSON.stringify(storage)).not.toContain('audit_owner');
  await page.getByLabel('Ваш телефон или Telegram').fill('+7 (999) 123-45-67');
  await expect(page.locator('#bcl-telegram-retry')).toBeHidden();
  const nextPopup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Подготовить заявку в Telegram' }).click();
  await (await nextPopup).close();
  expect(
    new URL((await page.locator('#bcl-telegram-retry').getAttribute('href'))!).searchParams.get(
      'text',
    ),
  ).toContain('+7 (999) 123-45-67');
  await popup.close();
});

test('consent is required and tabs support keyboard navigation', async ({ page }) => {
  await page.goto(route);
  await page.getByLabel('Ваш телефон или Telegram').fill('@audit_owner');
  await page.getByRole('button', { name: 'Подготовить заявку в Telegram' }).click();
  await expect(page.locator('#bcl-telegram-retry')).toBeHidden();
  await page.getByRole('tab', { name: 'Финансы и продажи' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Процессы и команда' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tabpanel')).toContainText('Где застревают заявки');
  await page.keyboard.press('End');
  await expect(page.getByRole('tabpanel')).toContainText('Как согласовать');
  await page.getByText('Сколько стоит внедрение и сколько оно занимает?', { exact: true }).click();
  await expect(page.locator('details[open]')).toContainText('После аудита согласуем');
});

for (const width of [1440, 820, 390, 320]) {
  test(`landing fits and is accessible at ${width}px`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page.locator('h1')).toHaveText('Ваш бизнес. Без пересказов. В контексте ИИ.');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://ligos.io/business-context-layer/',
    );
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    ).toEqual([]);
    expect(errors).toEqual([]);
    if (width === 1440 || width === 390) {
      await mkdir('artifacts', { recursive: true });
      await page.locator('#expert img').scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          page
            .locator('#expert img')
            .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
        )
        .toBe(true);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      if (width === 1440)
        await page.screenshot({ path: 'artifacts/business-context-layer-preview.png' });
      await page.screenshot({
        path: `artifacts/business-context-layer-${width}.png`,
        fullPage: true,
      });
    }
  });
}

test('no-JS visitors can read scenarios and contact Pavel without leaking a GET form', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321' + route);
  await expect(page.locator('#panel-knowledge')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Подготовить заявку в Telegram' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'напишите Павлу напрямую' })).toHaveAttribute(
    'href',
    'https://t.me/pavel_stoyanov',
  );
  await context.close();
});

test('analytics on the audit page disables replay and link tracking', async ({ page }) => {
  await page.route('https://mc.yandex.ru/**', (r) =>
    r.fulfill({ contentType: 'application/javascript', body: '' }),
  );
  await page.route('**/_astro/*.js', async (r) => {
    const response = await r.fetch();
    await r.fulfill({
      response,
      body: 'document.body.dataset.ymId = "123";\n' + (await response.text()),
    });
  });
  await page.goto(route);
  const analytics = await page.evaluate(() => (window.ym as any)?.a);
  const init = analytics?.find((call: unknown[]) => call[1] === 'init');
  expect(init?.[2]).toMatchObject({ webvisor: false, trackLinks: false });
});
