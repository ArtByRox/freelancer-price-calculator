import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launchBrowser, openPage, overflow, smallTargets, unnamed, tightLabels, PHONE, DESKTOP, SMALL } from './helpers.mjs';

let server, browser;

before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); await server?.close(); });

const PRIMARY = 'button.btn';

test('the shared FreelanceKit look: colours and typefaces', async () => {
  const { context, page } = await openPage(browser, server.url, DESKTOP);
  const look = await page.evaluate((primary) => {
    const cs = (sel) => getComputedStyle(document.querySelector(sel));
    return { bg: cs('body').backgroundColor, text: cs('body').color, bodyFont: cs('body').fontFamily, titleFont: cs('h1').fontFamily,
      card: cs('.card').backgroundColor, radius: cs('.card').borderRadius, button: cs(primary).backgroundColor, onButton: cs(primary).color };
  }, PRIMARY);
  assert.equal(look.bg, 'rgb(248, 250, 252)');
  assert.equal(look.text, 'rgb(15, 23, 42)');
  assert.match(look.bodyFont, /^"?Source Sans 3/);
  assert.match(look.titleFont, /^"?Lexend/);
  assert.equal(look.card, 'rgb(255, 255, 255)');
  assert.equal(look.radius, '12px');
  assert.equal(look.button, 'rgb(4, 120, 87)');
  assert.equal(look.onButton, 'rgb(255, 255, 255)');
  await context.close();
});

test('the field with focus has a visible outline', async () => {
  const { context, page } = await openPage(browser, server.url, DESKTOP);
  await page.focus('#tarif');
  const outline = await page.$eval('#tarif', (el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }; });
  assert.notEqual(outline.style, 'none');
  assert.ok(outline.width >= 2, `outline ${outline.width}px`);
  await context.close();
});

test('every field, list and switch has a name', async () => {
  const { context, page } = await openPage(browser, server.url, DESKTOP);
  assert.deepEqual(await unnamed(page), []);
  await context.close();
});

for (const [name, device] of [['320 px', SMALL], ['phone', PHONE], ['desktop', DESKTOP]]) {
  test(`${name}: nothing overflows and everything is big enough to tap, before and after calculating`, async () => {
    const { context, page } = await openPage(browser, server.url, device);
    const check = async () => {
      assert.equal(await overflow(page), 0);
      assert.deepEqual(await smallTargets(page), []);
      if (device !== DESKTOP) assert.deepEqual(await tightLabels(page), []);
    };
    await check();
    await page.click(PRIMARY);
    await check();
    await page.fill('#tarif', '50');
    await page.fill('#ore', '20');
    await page.selectOption('#currency-select', 'RON');
    await page.click('#tva + .toggle-slider');
    await page.click(PRIMARY);
    await page.waitForTimeout(500);
    await check();
    await context.close();
  });
}

test('the header carries the FreelanceKit name and a link to the other tool', async () => {
  const { context, page } = await openPage(browser, server.url, PHONE);
  assert.equal((await page.textContent('header .brand-name')).trim(), 'FreelanceKit');
  assert.equal(await page.getAttribute('header a.brand-link', 'href'), 'https://artbyrox.github.io/freelancer-contract-generator/');
  const link = await page.$eval('header a.brand-link', (el) => el.getBoundingClientRect().height);
  assert.ok(link >= 44, `link height ${link}px`);
  assert.equal(await page.locator('.tag').count(), 0);
  await context.close();
});
