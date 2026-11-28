import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';

const articles = [
  [
    'business-context-layer-architecture',
    'Vinoth Haldorai',
    'https://vinothhaldorai.com/thoughts/building-blocks-of-the-enterprise-context-layer/',
  ],
  [
    'context-layer-without-replacing-systems',
    'Vinoth Haldorai',
    'https://vinothhaldorai.com/thoughts/a-reframe-on-legacy-modernization-and-the-ai-decade/',
  ],
  [
    'context-ownership-ten-principles',
    'Context Arcana LLC',
    'https://github.com/context-arcana-llc/context-architecture-system/blob/main/PRINCIPLES.md',
  ],
  ['shared-context-for-people-and-ai', 'Vuong Nguyen', 'https://leji.org/rationale/'],
  [
    'context-for-llm-business-workflows',
    'Shishir Govinda M',
    'https://storage.googleapis.com/meta-bucket-tvara/research/Tvara_Context_Layer.pdf',
  ],
];

test('all five translations credit their authors, link to originals and lead to the audit', async ({
  page,
}) => {
  for (const [slug, author, original] of articles) {
    await page.goto(`/blog/${slug}/`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('.article-meta')).toContainText(author);
    await expect(page.locator('.article-source')).toContainText(author);
    await expect(page.locator('.article-source')).toContainText('CC BY');
    await expect(
      page.locator('.article-source a').filter({ hasText: /./ }).first(),
    ).toHaveAttribute('href', original);
    await expect(page.locator('.article-audit [data-cta]')).toHaveAttribute(
      'href',
      '/business-context-layer/#request',
    );
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://ligos.io/blog/${slug}/`,
    );
    const schema = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent())!,
    );
    expect(schema.author.name).toBe(author);
    expect(schema.translator.name).toBe('Ligos');
    expect(schema.translationOfWork.url).toBe(original);
    expect(schema.inLanguage).toBe('ru');
    await page.locator('.article-aside nav a').first().click();
    expect(new URL(page.url()).hash).not.toBe('');
  }
});

test('blog groups five new articles, keeps three existing posts and is linked from the landing', async ({
  page,
}) => {
  await page.goto('/blog/');
  await expect(page.locator('#business-context-layer .blog-card')).toHaveCount(5);
  await expect(page.locator('#practice .blog-card')).toHaveCount(3);
  await page.locator('#business-context-layer .blog-card a').first().click();
  await page.locator('.article-audit [data-cta]').click();
  await expect(page).toHaveURL(/\/business-context-layer\/#request$/);
  await page.locator('.bcl-footer a', { hasText: 'Блог' }).click();
  await expect(page).toHaveURL(/\/blog\/$/);
});

test('RSS and sitemap include all new articles', async ({ request }) => {
  const rss = await request.get('/rss.xml');
  const sitemap = await request.get('/sitemap.xml');
  expect(rss.ok()).toBe(true);
  expect(sitemap.ok()).toBe(true);
  const rssText = await rss.text();
  const sitemapText = await sitemap.text();
  for (const [slug] of articles) {
    expect(rssText).toContain(`/blog/${slug}/`);
    expect(sitemapText).toContain(`/blog/${slug}/`);
  }
  expect((rssText.match(/<item>/g) || []).length).toBe(8);
});

for (const width of [1440, 820, 390, 320]) {
  test(`blog and translation fit and remain accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const route of ['/blog/', '/blog/business-context-layer-architecture/']) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        axe.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      ).toEqual([]);
      if (width === 1440 || width === 390) {
        await mkdir('artifacts', { recursive: true });
        await page.locator('.blog-card img').evaluateAll(async (images) => {
          await Promise.all(
            images.map(async (image) => {
              const img = image as HTMLImageElement;
              img.loading = 'eager';
              await img.decode();
            }),
          );
        });
        if (width === 1440 && route === '/blog/')
          await page.screenshot({ path: 'artifacts/blog-index-preview.png' });
        const name = route === '/blog/' ? 'blog-index' : 'blog-article';
        await page.screenshot({ path: `artifacts/${name}-${width}.png`, fullPage: true });
      }
    }
    expect(errors).toEqual([]);
  });
}
