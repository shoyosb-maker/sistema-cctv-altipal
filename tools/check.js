const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'shots');
const URL = 'file:///' + path.join(ROOT, 'demo', 'index.html').replace(/\\/g, '/');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--allow-file-access-from-files',
      '--disable-lcd-text',
      '--hide-scrollbars',
      '--window-size=1360,780'
    ]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1360, height: 780 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#gl canvas', { timeout: 45000 }).catch(() => {});
  await new Promise(r => setTimeout(r, 4000));

  const shot = async (name) => {
    await new Promise(r => setTimeout(r, 1800));
    await page.screenshot({ path: path.join(OUT, name + '.png') });
  };

  const state = () => page.evaluate(() => {
    const gl = document.querySelector('#gl canvas');
    return {
      canvas: !!gl && gl.width > 0 && gl.height > 0,
      toggles: [...document.querySelectorAll('[data-toggle]')].map(b => b.dataset.toggle + ':' + b.classList.contains('on')),
      crumbsOff: [...document.querySelectorAll('#crumbs [data-level]')].filter(s => s.classList.contains('off')).map(s => s.dataset.level),
      labels: [...document.querySelectorAll('.lbl3d')].map(l => l.textContent + '=' + l.style.opacity),
      active: (document.querySelector('[data-level].on') || {}).dataset?.level || null
    };
  });

  await shot('01-colombia');
  const s1 = await state();

  await page.click('[data-toggle="colombia"]');
  await shot('02-sin-colombia');
  const s2 = await state();

  await page.click('[data-toggle="colombia"]');
  await page.click('[data-level="antioquia"]');
  await shot('03-antioquia');
  const s3 = await state();

  await page.click('[data-level="girardota"]');
  await shot('04-girardota');
  const s4 = await state();

  await page.click('[data-toggle="girardota"]');
  await shot('05-girardota-oculto');
  const s5 = await state();

  console.log('colombia      ', JSON.stringify(s1));
  console.log('sin colombia  ', JSON.stringify(s2));
  console.log('antioquia     ', JSON.stringify(s3));
  console.log('girardota     ', JSON.stringify(s4));
  console.log('girar oculto  ', JSON.stringify(s5));
  console.log('ERRORES:', errors.length ? errors : 'ninguno');
  await browser.close();
})();
