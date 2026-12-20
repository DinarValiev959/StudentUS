// Генерирует PNG-иконки приложения из SVG. Запуск: node scripts/make-icons.mjs (нужен Chrome и puppeteer-core)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const svg = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
<rect width="64" height="64" fill="#4338CA"/>
<g transform="translate(32 32) scale(${pad}) translate(-32 -32)">
<rect x="14" y="14" width="36" height="36" rx="9" fill="none" stroke="#fff" stroke-width="3.5" opacity="0"/>
<path d="M18 34l10 10 18-22" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
</g></svg>`;
const jobs = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable-512.png', 512, 0.72], // запас по краям, чтобы Android не обрезал галочку
  ['apple-touch-icon.png', 180, 0.9],
];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
for (const [name, size, pad] of jobs) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(size, pad)}</body>`);
  await page.screenshot({ path: `public/icons/${name}` });
}
await browser.close();
fs.writeFileSync('public/icons/icon.svg', svg(512, 1));
