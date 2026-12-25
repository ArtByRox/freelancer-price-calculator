import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launchBrowser, openPage } from './helpers.mjs';

let server, browser, context, page;

before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); await server?.close(); });
beforeEach(async () => { ({ context, page } = await openPage(browser, server.url)); });
afterEach(async () => { await context.close(); });

// Rate 50, 20 hours, no other costs: 1,000 before VAT.
async function calculate({ vat = true, rate } = {}) {
  await page.fill('#tarif', '50');
  await page.fill('#ore', '20');
  if (vat) await page.click('#tva + .toggle-slider');
  if (rate !== undefined) await page.fill('#tva-rate', rate);
  await page.click('button.btn');
  const rows = await page.$$eval('#breakdown .breakdown-row', (list) => list.map((r) => [
    r.querySelector('.b-label').textContent, r.querySelector('.b-value').textContent]));
  return { vat: rows.find(([label]) => label.startsWith('VAT')), total: rows.at(-1) };
}

test('VAT starts at 20%', async () => {
  assert.equal(await page.inputValue('#tva-rate'), '20');
  const { vat, total } = await calculate();
  assert.deepEqual(vat, ['VAT / Sales Tax (20%)', '$200']);
  assert.deepEqual(total, ['TOTAL TO INVOICE', '$1,200']);
});

test('the VAT rate can be changed', async () => {
  const { vat, total } = await calculate({ rate: '9' });
  assert.deepEqual(vat, ['VAT / Sales Tax (9%)', '$90']);
  assert.deepEqual(total, ['TOTAL TO INVOICE', '$1,090']);
});

test('a rate with decimals is used exactly and shown as typed', async () => {
  const { vat, total } = await calculate({ rate: '8.25' });
  assert.deepEqual(vat, ['VAT / Sales Tax (8.25%)', '$82.5']);
  assert.deepEqual(total, ['TOTAL TO INVOICE', '$1,082.5']);
});

test('an empty rate means the default rate', async () => {
  const { vat } = await calculate({ rate: '' });
  assert.deepEqual(vat, ['VAT / Sales Tax (20%)', '$200']);
});

test('the rate is kept between 0 and 100', async () => {
  assert.deepEqual((await calculate({ rate: '-5' })).vat, ['VAT / Sales Tax (0%)', '$0']);
  await page.fill('#tva-rate', '150');
  await page.click('button.btn');
  const rows = await page.$$eval('#breakdown .b-label', (list) => list.map((l) => l.textContent));
  assert.ok(rows.includes('VAT / Sales Tax (100%)'), rows.join(' | '));
});

test('without VAT there is no VAT row', async () => {
  const { vat, total } = await calculate({ vat: false });
  assert.equal(vat, undefined);
  assert.deepEqual(total, ['TOTAL TO INVOICE', '$1,000']);
});

test('the page has no ad box', async () => {
  assert.equal(await page.locator('.ad-slot').count(), 0);
  assert.doesNotMatch(await page.content(), /AdSense/i);
});
