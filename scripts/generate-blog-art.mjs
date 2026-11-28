// Original editorial diagrams by Ligos; no source article illustrations are reproduced.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const ink = '#191917',
  blue = '#2f5bea',
  muted = '#5c5b56';
const txt = (x, y, s, size = 24, color = ink, weight = 400) =>
  `<text x="${x}" y="${y}" fill="${color}" font-family="DejaVu Sans,sans-serif" font-size="${size}" font-weight="${weight}">${s}</text>`;
const box = (x, y, w, h, label, primary = false) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${primary ? blue : 'white'}" stroke="${primary ? blue : '#d5ddf6'}"/>${txt(x + 24, y + h / 2 + 9, label, 25, primary ? 'white' : ink, 500)}`;
const head = (label) =>
  `<rect width="1200" height="630" fill="#eef2ff"/><path d="M0 530H1200" stroke="#d6dffa"/><rect x="54" y="48" width="40" height="40" rx="10" fill="${ink}"/><path d="M65 58h8v19h13v7H65z" fill="white"/><rect x="80" y="58" width="7" height="7" fill="${blue}"/>${txt(106, 78, 'Ligos', 29, ink, 600)}${txt(54, 146, label, 23, muted)}${txt(54, 585, 'Business Context Layer', 23, muted)}`;
const line = (x1, y1, x2, y2) =>
  `<path d="M${x1} ${y1}H${x2}V${y2}" fill="none" stroke="#a8b9ef" stroke-width="3"/>`;
const diagrams = {
  'context-architecture':
    head('От первоисточника к решению') +
    line(190, 300, 1010, 300) +
    box(54, 240, 310, 120, 'Источники') +
    box(445, 240, 310, 120, 'Контекст', true) +
    box(836, 240, 310, 120, 'Ваш ИИ') +
    txt(54, 420, 'Данные · связи · определения · права доступа', 29, muted),
  'context-existing-systems':
    head('Знания поверх действующих систем') +
    line(210, 240, 600, 320) +
    line(995, 240, 600, 320) +
    box(54, 205, 320, 95, 'CRM') +
    box(826, 205, 320, 95, 'Финансы') +
    box(365, 340, 470, 110, 'Бизнес-контекст слой', true),
  'context-ownership':
    head('Знания остаются у компании') +
    box(54, 210, 340, 105, 'Владелец') +
    box(454, 210, 340, 105, 'История изменений') +
    box(54, 365, 740, 105, 'Переносимые знания', true) +
    `<rect x="920" y="245" width="140" height="150" rx="16" fill="white" stroke="#b4c4f6" stroke-width="3"/><path d="M947 245v-35a43 43 0 0 1 86 0v35" fill="none" stroke="${blue}" stroke-width="10"/><circle cx="990" cy="305" r="12" fill="${blue}"/><path d="M990 315v28" stroke="${blue}" stroke-width="8"/>`,
  'context-shared-knowledge':
    head('Один контекст для людей и агентов') +
    line(210, 265, 600, 390) +
    line(990, 265, 600, 390) +
    box(54, 210, 320, 100, 'Команда') +
    box(826, 210, 320, 100, 'ИИ-агенты') +
    box(365, 365, 470, 105, 'Общий смысл', true),
  'context-source-aware':
    head('Релевантность важнее объёма') +
    box(54, 205, 310, 95, 'Источники') +
    line(364, 250, 465, 250) +
    box(465, 205, 680, 95, 'Отбор и проверка', true) +
    box(465, 350, 680, 95, 'Факты · даты · основания') +
    txt(54, 400, 'Вопрос', 28, muted) +
    line(170, 390, 465, 390),
};
await fs.mkdir('public/img/blog', { recursive: true });
for (const [name, body] of Object.entries(diagrams)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">${body}</svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(`public/img/blog/${name}.webp`);
}
console.log(`Generated ${Object.keys(diagrams).length} original editorial diagrams.`);
