import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launchBrowser, openPage, unreadable, PHONE, DESKTOP } from './helpers.mjs';

let server, browser;

before(async () => { server = await startServer(); browser = await launchBrowser(); });
after(async () => { await browser?.close(); await server?.close(); });

for (const [name, device] of [['phone', PHONE], ['desktop', DESKTOP]]) {
  test(`all text is readable (${name}): on load and after calculating`, async () => {
    const { context, page } = await openPage(browser, server.url, device);
    assert.deepEqual(await unreadable(page), []);
    await page.fill('#tarif', '50');
    await page.fill('#ore', '20');
    await page.fill('#cheltuieli', '100');
    await page.click('#tva + .toggle-slider');
    await page.click('#profit + .toggle-slider');
    await page.click('button.btn');
    await page.waitForTimeout(600); // result animation
    assert.deepEqual(await unreadable(page), []);
    await context.close();
  });
}
