import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launchBrowser, openPage } from './helpers.mjs';

let server, browser, context, page, dialogs;

before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); await server?.close(); });
beforeEach(async () => { ({ context, page, dialogs } = await openPage(browser, server.url)); });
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

const rows = () => page.$$eval('#breakdown .breakdown-row', (list) => list.map((r) => [
  r.querySelector('.b-label').textContent, r.querySelector('.b-value').textContent]));
const errorOf = (id) => page.evaluate((i) => document.getElementById('err-' + i)?.textContent ?? null, id);

test('lei: RON is offered and amounts are written as "210 RON"', async () => {
  await page.selectOption('#currency-select', 'RON');
  assert.equal(await page.textContent('#unit-rate'), 'RON/h');
  const { vat, total } = await calculate();
  assert.deepEqual(vat, ['VAT / Sales Tax (21%)', '210 RON']);
  assert.deepEqual(total, ['TOTAL TO INVOICE', '1,210 RON']);
  assert.equal(await page.textContent('#currency-label'), 'RON');
});

test('choosing RON sets the VAT rate to 21, and another currency sets it back to 20', async () => {
  await page.selectOption('#currency-select', 'RON');
  assert.equal(await page.inputValue('#tva-rate'), '21');
  await page.selectOption('#currency-select', 'EUR');
  assert.equal(await page.inputValue('#tva-rate'), '20');
});

test('a VAT rate the person typed is kept when the currency changes', async () => {
  await page.fill('#tva-rate', '9');
  await page.selectOption('#currency-select', 'RON');
  assert.equal(await page.inputValue('#tva-rate'), '9');
});

test('?currency=RON opens with RON chosen and 21% VAT', async () => {
  await page.goto(server.url + '?currency=RON');
  assert.equal(await page.inputValue('#currency-select'), 'RON');
  assert.equal(await page.inputValue('#tva-rate'), '21');
  assert.equal(await page.textContent('#unit-rate'), 'RON/h');
});

test('?currency= with an unknown value opens normally, with USD', async () => {
  await page.goto(server.url + '?currency=XYZ');
  assert.equal(await page.inputValue('#currency-select'), 'USD');
  assert.equal(await page.inputValue('#tva-rate'), '20');
});

for (const [rate, verdict] of [['40', 'Heads up:'], ['100', 'Looks good:'], ['200', 'Premium rate:']]) {
  test(`lei: ${rate} RON/h gets the "${verdict}" tip`, async () => {
    await page.selectOption('#currency-select', 'RON');
    await page.fill('#tarif', rate);
    await page.fill('#ore', '10');
    await page.click('button.btn');
    assert.ok((await page.textContent('#tip-box')).startsWith(verdict), await page.textContent('#tip-box'));
  });
}

test('dollars keep their own tip thresholds', async () => {
  await page.fill('#tarif', '40');
  await page.fill('#ore', '10');
  await page.click('button.btn');
  assert.ok((await page.textContent('#tip-box')).startsWith('Looks good:'));
});

test('without a rate and hours there is no dialog: the messages sit under the fields', async () => {
  await page.click('button.btn');
  assert.deepEqual(dialogs, []);
  assert.equal(await errorOf('tarif'), 'Enter your hourly rate.');
  assert.equal(await errorOf('ore'), 'Enter the estimated hours.');
  assert.equal(await page.getAttribute('#tarif', 'aria-invalid'), 'true');
  assert.equal(await page.isVisible('#results'), false);
  await page.fill('#tarif', '50');
  assert.equal(await errorOf('tarif'), null);
});

test('the revision buffer example shows what an empty field means: 0', async () => {
  assert.equal(await page.getAttribute('#buffer', 'placeholder'), '0');
});

test('the contract link goes to the English contract generator', async () => {
  assert.equal(await page.getAttribute('.contract-link a', 'href'), 'https://artbyrox.github.io/freelancer-contract-generator/');
});
