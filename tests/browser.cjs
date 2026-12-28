// Real browser checks against the local D1 fixture, the Python launcher or
// the packaged Windows executable. All files go to a new scratch directory.
const assert = require('node:assert/strict');
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { chromium } = require('playwright');
const axe = require('axe-core');
const { local } = require('./local-client.cjs');

const dest = resolve(process.argv[2] || '');
const target = process.argv[3];
const shifts = process.argv.includes('--shift');
assert(
  ['desktop', 'worker'].includes(target),
  'browser.cjs NEW_DIRECTORY worker|desktop [EXE] [--shift]',
);
assert(!existsSync(dest), 'Use a new directory');
mkdirSync(dest, { recursive: true });
const reports = join(dest, 'tmp', 'pdfs');
mkdirSync(reports, { recursive: true });
const failures = [],
  blocked = [],
  audit = [];
function save(filename, bytes) {
  writeFileSync(filename, bytes, { flag: 'wx' });
  assert.ok(readFileSync(filename).equals(bytes));
}
const selector = (cmd, id = 0) => '[data-cmd="' + cmd + '"]' + (id ? '[data-id="' + id + '"]' : '');
function tools(page) {
  const q = (k) => page.locator(k).first();
  const act = (cmd, id = 0) => q(selector(cmd, id)).click();
  const tap = (cmd, id = 0) => q(selector(cmd, id)).tap();
  const tab = (name) => q('nav [data-to="' + name + '"]').click();
  const text = async (selector) => (await q(selector).innerText()).trim();
  const revision = (n) =>
    page.waitForFunction(
      (value) =>
        document.querySelector('.base > span:last-child')?.textContent.match(/\d+/)?.[0] ===
        String(value),
      n,
    );
  const submit = (selector) => q(selector + ' button[type=submit]').click();
  const key = async (selector) => {
    await q(selector).focus();
    await page.keyboard.press('Enter');
  };
  const select = (name, value) => q('[name="' + name + '"]').selectOption(String(value));
  const fill = (name, value) => q('[name="' + name + '"]').fill(String(value));
  async function csv(action, expected) {
    const file = await fileFor(action);
    const bytes = readFileSync(file);
    assert.ok(bytes.subarray(0, 3).equals(Buffer.from('efbbbf', 'hex')));
    const txt = bytes.toString('utf8');
    assert.match(txt, expected);
    assert.ok(txt.endsWith('\r\n'));
    return txt;
  }
  async function fileFor(action) {
    const [download] = await Promise.all([page.waitForEvent('download'), action()]);
    const file = join(dest, download.suggestedFilename());
    assert.ok(!existsSync(file));
    const bytes = readFileSync(await download.path());
    await download.saveAs(file);
    assert.ok(bytes.equals(readFileSync(file)));
    return file;
  }
  async function drag(id, crew, at) {
    const lane = q('.lane[data-row="' + crew + '"]');
    const source = q('.ticket[data-id="' + id + '"]');
    await source.scrollIntoViewIfNeeded();
    await lane.scrollIntoViewIfNeeded();
    const r = await lane.boundingBox();
    await source.dragTo(lane, {
      targetPosition: { x: Math.round(((at - 360) * r.width) / 780), y: 10 },
    });
  }
  async function pdf(cmd, label, id) {
    await page.evaluate(() => {
      window.print = () => (window.printCalled = true);
      window.printCalled = false;
    });
    await act(cmd, id);
    await page.waitForFunction(
      () => window.printCalled && document.querySelector('#printed article'),
    );
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('#printed table')].map((e) => e.scrollWidth - e.clientWidth),
    );
    assert.ok(overflow.every((n) => n < 3));
    const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
    save(join(reports, label + '.pdf'), bytes);
    assert.equal(await q('#printed').innerHTML(), '');
    await page.emulateMedia({ media: 'screen' });
  }
  return { q, act, tap, tab, text, revision, submit, key, select, fill, csv, fileFor, drag, pdf };
}
function monitor(page, origin) {
  page.setDefaultTimeout(6200);
  page.on('pageerror', (e) => failures.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource'))
      failures.push(m.text());
  });
  page.on('request', (req) => {
    if (![origin, 'null'].includes(new URL(req.url()).origin)) blocked.push(req.resourceType());
  });
}
async function check(page, label) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
  });
  const stats = await page.evaluate(() => {
    const root = document.scrollingElement;
    const els = [...document.querySelectorAll('dialog[open],.sheet-inner,#app,.meta-group')];
    return {
      beyond: root.scrollWidth - root.clientWidth,
      clipped: els
        .filter((el) => el.clientWidth + 3 < el.scrollWidth)
        .map((el) => el.tagName + '.' + el.className),
      ids: [...document.querySelectorAll('[id]')].map((el) => el.id),
    };
  });
  assert.ok(stats.beyond < 2, label + ' horizontal overflow ' + stats.beyond);
  assert.deepEqual(stats.clipped, [], label + ' unintended clipping');
  assert.equal(stats.ids.length, new Set(stats.ids).size, label + ' duplicate ID');
  if (process.env.SKIP_AXE) return;
  if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(axe.source);
  const issues = await page.evaluate(async () => {
    const report = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return report.violations.map((v) => ({
      id: v.id,
      count: v.nodes.length,
      detail: v.nodes.slice(0, 3).map((n) => [n.target.join(','), n.failureSummary]),
    }));
  });
  if (issues.length) {
    audit.push({ label, issues });
    console.log('Accessibility', label, JSON.stringify(issues).slice(0, 600));
  }
}
async function sample(page, server) {
  const { q, act, tab, text, revision, submit, key, select, fill, csv, drag, pdf } = tools(page);
  await page.goto(server.url);
  await q('.ticket.selected').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.match(await text('.ticket.selected'), /Podjazd/);
  assert.match(await text('.dispatch-answer'), /09:21.+9 min/);
  assert.equal(await q('[name=crew]').inputValue(), '2');
  assert.equal(await q('[name=at]').inputValue(), '570');
  assert.equal(await page.locator('.offline').count(), 0);
  await check(page, 'SK roster');
  await pdf('print-day', '01-plan');
  await act('slots', 241);
  await check(page, 'slot comparison');
  assert.equal(await page.locator('.slot').count(), 5);
  await page.locator('.slot').nth(1).click();
  assert.equal(await q('[name=at]').inputValue(), '585');
  await act('suggest', 241);
  await act('map');
  await check(page, 'map');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.cmd), 'map');
  await key('[data-cmd=help]');
  await check(page, 'guide');
  await page.keyboard.press('Escape');
  await select('crew', 1);
  assert.match(await text('.clash'), /odbornosť/);
  assert.ok(await q('.assign button[type=submit]').isDisabled());
  await key('[data-cmd=suggest]');
  await select('at', 525);
  assert.match(await text('.clash'), /okne/);
  await key('[data-cmd=suggest]');
  await drag(241, 1, 570);
  assert.match(await text('.clash'), /odbornosť/);
  assert.match(await text('.base'), /0 \/ 140/);
  await drag(241, 2, 570);
  await revision(1);
  assert.equal(await q('.bar-current').getAttribute('data-id'), '241');
  console.log('Passed invalid and valid pointer drops and conflict feedback');
  await key(selector('depart', 241));
  await revision(2);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.cmd), 'begin');
  await page.keyboard.press('Enter');
  await revision(3);
  await page.keyboard.press('Enter');
  await q('form[data-form=finish]').waitFor();
  await fill('qty', 999);
  await submit('dialog');
  await q('#form-error:not(:empty)').waitFor();
  assert.match(await text('#form-error'), /chýba/);
  await check(page, 'quantity shortage');
  await fill('qty', 3);
  await submit('dialog');
  await revision(4);
  assert.match(await text('.finished'), /Opravené/);
  await pdf('print-job', '02-pracovny-list', 241);
  await act('history-job');
  assert.match(await text('table'), /3 × Sacia hadica/);
  await check(page, 'journal');
  await csv(() => act('csv'), /Ukončenie/);
  await tab('stock');
  await act('item', 5);
  assert.match(await text('.ledger-lines'), /V–241/);
  assert.match(await text('.ledger-side .summary-row'), /11 m/);
  await csv(() => act('csv-moves'), /;-3;/);
  await check(page, 'inventory');
  await act('replenish');
  await check(page, 'restock worksheet');
  assert.match(await text('.buy'), /Latka/);
  await csv(() => act('csv-buy'), /;2;3100;6200;/);
  await page.locator('dialog [data-cmd=stock-for]').first().click();
  assert.equal(await q('dialog [name=qty]').inputValue(), '2');
  await page.keyboard.press('Escape');
  await q('[data-change=low]').check();
  assert.equal(await page.locator('.inventory tbody tr').count(), 1);
  await q('[data-input=query]').fill('latka');
  assert.match(await text('tbody'), /Latka/);
  await tab('plan');
  await act('pick', 243);
  await act('stock-for', 9);
  await select('reason', 3);
  await submit('dialog');
  await q('#form-error:not(:empty)').waitFor();
  assert.match(await text('#form-error'), /chýba/);
  await select('reason', 1);
  await fill('qty', 3);
  await submit('dialog');
  await revision(5);
  assert.equal(await q('.assign button[type=submit]').isDisabled(), false);
  await key('.assign button[type=submit]');
  await revision(6);
  await act('release', 243);
  await revision(7);
  await act('parts', 243);
  await act('add-line');
  await page.locator('dialog [name=item]').last().selectOption('9');
  await submit('dialog');
  await q('#form-error:not(:empty)').waitFor();
  assert.match(await text('#form-error'), /dvakrát/);
  await page.locator('dialog [data-cmd=drop-line]').last().click();
  await submit('dialog');
  await revision(8);
  await tab('crews');
  await act('absence', 2);
  await q('#banner:not(:empty)').waitFor();
  assert.match(await text('#banner'), /Najprv ich prelož/);
  await act('crew', 2);
  await check(page, 'crew route');
  await pdf('print-crew', '03-trasa', 2);
  await act('next-day');
  await act('absence', 2);
  await revision(9);
  await act('absence', 2);
  await revision(10);
  await act('new');
  await check(page, 'new job');
  await select('issue', 4);
  assert.equal(await q('[name=qty]').inputValue(), '4');
  await select('site', 7);
  await submit('dialog');
  await revision(11);
  assert.equal(await q('.ticket.selected').getAttribute('data-id'), '246');
  await act('lang');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await key('.assign button[type=submit]');
  await revision(12);
  await act('depart', 246);
  await revision(13);
  await act('defer', 246);
  await select('reason', 3);
  await submit('dialog');
  await revision(14);
  assert.match(await text('.meta-group'), /Waiting/);
  await act('detail', 246);
  await check(page, 'English work order');
  await page.keyboard.press('Escape');
  await act('window', 246);
  await select('duration', 75);
  await submit('dialog');
  await revision(15);
  assert.match(await text('.spec'), /75 min/);
  await tab('jobs');
  await q('[data-change=days]').check();
  await q('[data-input=query]').fill('underpass');
  assert.equal(await page.locator('tbody tr').count(), 2);
  await csv(() => act('csv'), /Underpass/);
  await check(page, 'English job book');
  await page.reload();
  await q('.book-list').waitFor();
  assert.match(await text('.base'), /15 \/ 140/);
  await tab('plan');
  await act('search');
  await q('[data-input=queue]').fill('South');
  assert.equal(await page.locator('.ticket').count(), 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.queue-search').count(), 0);
  console.log('Passed lifecycle, material use, stock loss, receipts, journal, CSV and A4 printing');
}
async function stale(page) {
  const { act, text, revision } = tools(page);
  const ok = await page.evaluate(async () => {
    const workspace = sessionStorage.getItem('vyjazd-v1-desk');
    const body = {
      op: 'act',
      expect: 15,
      ...(workspace ? { workspace } : { book: 'sample' }),
      command: { op: 'stock', item: 2, qty: 1, reason: 1 },
    };
    const result = await fetch('/api/vyjazd', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-vyjazd': '1' },
      body: JSON.stringify(body),
    });
    return result.ok;
  });
  assert.equal(ok, true);
  await act('job', 230);
  await act('release', 230);
  await revision(16);
  assert.match(await text('#banner'), /Another tab/);
  assert.equal(await page.locator('.bar[data-id="230"]').count(), 1);
  await page.route('**/api/vyjazd', (route) => route.abort('failed'), { times: 1 });
  await act('release', 230);
  await page.waitForFunction(() =>
    document.querySelector('#banner').textContent.includes('Connection lost'),
  );
  assert.equal(await page.locator('.bar[data-id="230"]').count(), 1);
  await act('refresh');
  await page.waitForFunction(() =>
    document.querySelector('#toast').textContent.includes('refreshed'),
  );
  await act('release', 230);
  await revision(17);
  assert.equal(await page.locator('.bar[data-id="230"]').count(), 0);
  console.log('Passed stale revision and connection loss recovery');
}
async function own(page) {
  const { q, act, tab, text, revision, submit, select, fill, csv, fileFor, pdf } = tools(page);
  await act('books');
  await q('[data-to=own]').click();
  await revision(0);
  assert.equal(await page.locator('.ticket').count(), 0);
  await act('crew-new');
  await fill('name', 'Údržba 3');
  await select('start', 990);
  await submit('dialog');
  await q('#form-error:not(:empty)').waitFor();
  await select('start', 420);
  await submit('dialog');
  await revision(1);
  await tab('crews');
  await act('site-new');
  await fill('name', 'Dvor A & B');
  await fill('x', 360);
  await fill('y', 240);
  await submit('dialog');
  await q('#form-error:not(:empty)').waitFor();
  assert.match(await text('#form-error'), /30 units/);
  await q('[data-grid]').click({ position: { x: 68, y: 58 } });
  await fill('drive', 14);
  await check(page, 'site sketch');
  await submit('dialog');
  await revision(2);
  assert.match(await text('.site-index'), /14 min/);
  await act('site-new');
  await fill('name', 'Servisná hala');
  await fill('x', 127);
  await fill('y', 298);
  await fill('drive', 31);
  await act('add-link');
  await page.locator('[name=drive]').last().fill('9');
  await submit('dialog');
  await revision(3);
  assert.match(await text('.site-index'), /23 min/);
  await tab('stock');
  await act('item-new');
  await fill('name', 'Svorka 16 A');
  await fill('bin', 'A-3');
  await fill('price', '1.75');
  await fill('opening', 12);
  await submit('dialog');
  await revision(4);
  await act('new');
  await select('site', 3);
  await fill('asset', '@Montáž');
  await fill('note', 'Meranie “A” <kontrola> & „B“, model 3');
  await act('add-line');
  await fill('qty', 3);
  await submit('dialog');
  await revision(5);
  assert.match(await text('.map-foot'), /23 min/);
  await act('window', 1);
  await fill('note', 'Meranie “A” <kontrola> & „B“, model 4');
  await submit('dialog');
  await revision(6);
  await submit('.assign');
  await revision(7);
  await act('detail', 1);
  assert.match(await text('.work-detail'), /<kontrola> &/);
  await page.keyboard.press('Escape');
  await pdf('print-job', '04-work-order', 1);
  await tab('jobs');
  const sheet = await csv(() => act('csv'), /Svorka|Meranie/);
  assert.match(sheet, /"'@Montáž"/);
  await act('books');
  const file = await fileFor(() => act('backup'));
  assert.equal(readFileSync(file).subarray(0, 15).toString('ascii'), 'SQLite format 3');
  await act('books');
  await q('[data-to=sample]').click();
  await revision(17);
  assert.ok(!(await text('#app')).includes('Údržba 3'));
  await act('books');
  await q('[data-to=own]').click();
  await revision(7);
  await page.reload();
  await q('.ticket').waitFor();
  assert.match(await text('#app'), /Údržba 3/);
  await check(page, 'own dispatch');
  console.log(
    'Passed local provision, two-hop travel, durable books, SQLite backup and spreadsheet safety',
  );
}
async function small(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
    locale: 'sk-SK',
    timezoneId: 'Europe/Bratislava',
  });
  const page = await context.newPage();
  monitor(page, origin);
  await page.goto(origin + '/play/vyjazd/?lang=sk');
  const { q, tap, text, revision } = tools(page);
  await revision(0);
  await check(page, 'mobile');
  await tap('pick', 242);
  await q('[name=crew]').selectOption('2');
  assert.match(await text('.clash'), /odbornosť/);
  await tap('suggest');
  await q('button[type=submit]').tap();
  await revision(1);
  await tap('detail', 242);
  await check(page, 'mobile detail');
  await q('dialog [data-cmd=close]').tap();
  await tap('new');
  await check(page, 'mobile form');
  await q('dialog [data-cmd=close]').tap();
  for (const width of [320, 360, 480, 600, 740, 844, 976, 1080, 1350, 1600]) {
    await page.setViewportSize({ width, height: 820 });
    await page.waitForTimeout(70);
    const result = await page.evaluate(() => ({
      w: document.scrollingElement.scrollWidth,
      b: window.innerWidth,
    }));
    assert.equal(result.w, result.b, 'viewport ' + width);
  }
  await context.close();
  console.log('Passed mobile taps and 10 viewport sizes');
}
async function embeds(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 940, height: 880 } });
  monitor(page, origin);
  await page.route('**/frame', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body:
        '<!doctype html><html lang="en"><title>Tests</title><body style="margin:0">' +
        '<script>window.samples=[];window.addEventListener("message",e=>{if(e.origin===location.origin&&e.data.kind==="lab-height"){samples.push(e.data.value);document.querySelector("iframe").height=e.data.value}})</script>' +
        '<iframe title="Test" style="border:0;width:100%" src="/play/vyjazd/?lang=en"></iframe></body></html>',
    }),
  );
  await page.goto(origin + '/frame');
  await page.waitForFunction(() => window.samples.at(-1) > 820);
  const desk = page.frameLocator('iframe');
  await desk.locator('[data-cmd=new]').first().click();
  const cycle = await desk.locator('dialog').boundingBox();
  assert.ok(cycle.y >= 0 && cycle.y + cycle.height <= 880, 'Embedded form fits outer viewport');
  await desk.locator('dialog [data-cmd=close]').first().click();
  await desk.locator('[data-to=jobs]').click();
  await page.waitForTimeout(350);
  const sizes = await page.evaluate(() => window.samples);
  assert.ok(sizes.at(-1) > 1000 && sizes.length < 16);
  await page.close();
  const fallback = await browser.newPage();
  monitor(fallback, origin);
  await fallback.route('**/api/vyjazd', (route) =>
    route.fulfill({ status: 404, body: 'Unavailable' }),
  );
  await fallback.goto(origin + '/play/vyjazd/?lang=en');
  await fallback.locator('.offline').waitFor();
  await fallback.locator('.assign button[type=submit]').click();
  await tools(fallback).revision(1);
  await fallback.reload();
  await tools(fallback).revision(0);
  await fallback.close();
  console.log('Passed same-origin height handshake and temporary static mode');
}

async function run() {
  const app =
    target === 'worker'
      ? await require('./worker-fixture.cjs').host()
      : await local(
          join(dest, 'books'),
          process.argv[4] === '--shift' ? undefined : process.argv[4],
        );
  const origin = new URL(app.url).origin;
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || 'msedge',
      headless: true,
    });
    console.log(target, 'browser', browser.version());
    const page = await browser.newPage({
      viewport: { width: 1366, height: 960 },
      locale: 'sk-SK',
      timezoneId: 'Europe/Bratislava',
      reducedMotion: 'reduce',
    });
    monitor(page, origin);
    try {
      if (shifts)
        await require('./shift-browser.cjs').checkShift({
          page,
          app,
          browser,
          origin,
          tools,
          check,
          target,
          monitor,
        });
      else {
        await sample(page, app);
        await stale(page);
        if (target === 'desktop') await own(page);
        else {
          await small(browser, origin);
          await embeds(browser, origin);
        }
      }
    } catch (error) {
      console.error(
        'At failure:',
        page.url().split('?')[0],
        '|',
        await page
          .locator('.base')
          .innerText({ timeout: 500 })
          .catch(() => null),
        '|',
        await page.locator('#banner').textContent(),
        '|',
        await page
          .locator('#form-error')
          .textContent({ timeout: 500 })
          .catch(() => null),
      );
      save(join(dest, 'failure.png'), await page.screenshot({ fullPage: true }));
      throw error;
    }
    assert.deepEqual(blocked, [], 'network origin');
    assert.deepEqual(failures, [], 'runtime');
    if (audit.length) save(join(dest, 'audit.json'), Buffer.from(JSON.stringify(audit, null, 2)));
    assert.equal(audit.length, 0, 'automated accessibility findings');
    console.log('PASSED', target);
  } finally {
    if (failures.length) console.error('Script errors', failures);
    if (browser) await browser.close();
    await app.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
