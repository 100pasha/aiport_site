import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
const route = '/business-context-layer/';
const endpoint = '**/api/public/audit-requests';

test.beforeEach(async ({ page }) => {
  await page.route('https://mc.yandex.ru/**', (r) =>
    r.fulfill({ contentType: 'application/javascript', body: '' }),
  );
  await page.route('https://top-fwz1.mail.ru/**', (r) =>
    r.fulfill({ contentType: 'application/javascript', body: '' }),
  );
  await page.route('**/_astro/*.js', async (r) => {
    const response = await r.fetch();
    await r.fulfill({
      response,
      body:
        'document.body.dataset.ymId="123";document.body.dataset.vkPixelId="456";\n' +
        (await response.text()),
    });
  });
});

test('one contact is saved without navigation; only confirmed receipt fires conversion', async ({
  page,
  context,
}) => {
  const requests: Record<string, unknown>[] = [];
  await page.route(endpoint, (r) => {
    const data = r.request().postDataJSON();
    requests.push(data);
    return r.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, request_id: data.request_id }),
    });
  });
  await page.goto(route + '?utm_source=yandex&utm_campaign=bcl_audit');
  await page.getByLabel('Ваш телефон или Telegram').fill('bad contact');
  await page.locator('[name="consent"]').check();
  await page.locator('#bcl-request [type="submit"]').click();
  expect(requests).toHaveLength(0);
  await page.getByLabel('Ваш телефон или Telegram').fill('https://t.me/audit_owner');
  await page.locator('#bcl-request [type="submit"]').click();
  await expect(page.getByRole('status')).toContainText('Заявка получена!');
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    contact: 'https://t.me/audit_owner',
    consent: true,
    consent_version: 'bcl-2026-11-29',
    utm: { utm_source: 'yandex', utm_campaign: 'bcl_audit' },
  });
  expect(context.pages()).toHaveLength(1);
  expect(page.url()).not.toContain('audit_owner');
  expect(JSON.stringify(await context.storageState())).not.toContain('audit_owner');
  const analytics = await page.evaluate(() => ({ ym: (window.ym as any)?.a, vk: window._tmr }));
  expect(
    analytics.ym?.filter((x: any[]) => x[1] === 'reachGoal' && x[2] === 'bcl_audit_request'),
  ).toHaveLength(1);
  expect(
    analytics.vk?.filter((x) => x.type === 'reachGoal' && x.goal === 'bcl_audit_request'),
  ).toHaveLength(1);
  expect(JSON.stringify(analytics)).not.toContain('audit_owner');
});

test('server error keeps contact and retry ID without claiming receipt or counting a conversion', async ({
  page,
}) => {
  const attempts: Record<string, unknown>[] = [];
  await page.route(endpoint, (r) => {
    const body = r.request().postDataJSON();
    attempts.push(body);
    return r.fulfill({
      status: attempts.length === 1 ? 503 : 201,
      contentType: 'application/json',
      body: JSON.stringify(
        attempts.length === 1
          ? { error: 'temporarily_unavailable' }
          : { ok: true, request_id: body.request_id },
      ),
    });
  });
  await page.goto(route);
  await page.getByLabel('Ваш телефон или Telegram').fill('+7 (999) 123-45-67');
  await page.locator('[name="consent"]').check();
  await page.locator('#bcl-request [type="submit"]').click();
  await expect(page.getByRole('status')).toContainText('Не удалось отправить');
  await expect(page.getByLabel('Ваш телефон или Telegram')).toHaveValue('+7 (999) 123-45-67');
  const events = await page.evaluate(() => (window.ym as any)?.a);
  expect(
    events?.filter((x: any[]) => x[1] === 'reachGoal' && x[2] === 'bcl_audit_request'),
  ).toHaveLength(0);
  await page.getByRole('button', { name: 'Отправить ещё раз' }).click();
  await expect(page.getByRole('status')).toContainText('Заявка получена!');
  expect(attempts).toHaveLength(2);
  expect(attempts[0]?.request_id).toBe(attempts[1]?.request_id);
});

test('consent is required and tabs support keyboard navigation', async ({ page }) => {
  let requests = 0;
  await page.route(endpoint, (r) => {
    requests++;
    return r.abort();
  });
  await page.goto(route);
  await page.getByLabel('Ваш телефон или Telegram').fill('@audit_owner');
  await page.locator('#bcl-request [type="submit"]').click();
  expect(requests).toBe(0);
  await page.getByRole('tab', { name: 'Финансы и продажи' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Процессы и команда' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tabpanel')).toContainText('Где застревают заявки');
  await page.keyboard.press('End');
  await expect(page.getByRole('tabpanel')).toContainText('Как согласовать');
});

test('advertising scripts cannot block saving a contact', async ({ page }) => {
  await page.route(endpoint, (r) =>
    r.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, request_id: r.request().postDataJSON().request_id }),
    }),
  );
  await page.goto(route);
  await page.evaluate(() => {
    window.ym = () => {
      throw new Error('Analytics failed');
    };
    window._tmr = {
      push: () => {
        throw new Error('Pixel failed');
      },
    } as any;
  });
  await page.getByLabel('Ваш телефон или Telegram').fill('@audit_owner');
  await page.locator('[name="consent"]').check();
  await page.locator('#bcl-request [type="submit"]').click();
  await expect(page.getByRole('status')).toContainText('Заявка получена!');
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
    await expect(page.locator('h1')).toHaveText('Найдите слепые зоны в управлении бизнесом.');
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

test('no-JS cannot leak contact in a GET submission', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4321' + route);
  await expect(page.locator('#bcl-request [type="submit"]')).toBeDisabled();
  await expect(page.locator('#bcl-request noscript p')).toBeVisible();
  await context.close();
});

test('private form disables replay and link tracking', async ({ page }) => {
  await page.goto(route);
  const analytics = await page.evaluate(() => (window.ym as any)?.a);
  expect(analytics?.find((x: unknown[]) => x[1] === 'init')?.[2]).toMatchObject({
    webvisor: false,
    trackLinks: false,
  });
});
