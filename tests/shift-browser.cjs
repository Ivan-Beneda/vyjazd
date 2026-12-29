// Real browser checks for the planner. Invoked by browser.cjs with --shift.
// No test-only methods or planner exports are injected into the application.
const assert = require('node:assert/strict');

async function responsive(page, url, check) {
  const sizes = [
    320, 340, 360, 375, 390, 400, 420, 480, 500, 550, 551, 600, 640, 700, 701, 740, 780, 800, 845,
    846, 900, 930, 960, 965, 966, 975, 980, 1024, 1064, 1080, 1081, 1120, 1190, 1210, 1211, 1280,
    1366, 1440, 1600, 1920,
  ];
  for (const lang of ['sk', 'en']) {
    const target = new URL(url);
    target.searchParams.set('lang', lang);
    await page.goto(target.toString());
    await page.locator('body[data-ready=true] .shift-mid').waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const width of sizes) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 960 });
      const issues = await page.evaluate(() => {
        const trouble = [];
        for (const el of document.querySelectorAll(
          'html,#app,.mast,.daybar,.map-foot,.decision,.case-file,.matrix-list,.plan-option,.plan-option>span,.matrix-time,.order-summary,.shift-summary-line,.shift-queue>footer,.fleet-strip,.fleet-row,.fleet-caption,.budget-finding,.budget-actions,.trade-strip,.pending-note',
        )) {
          if (el.scrollWidth - el.clientWidth > 1) trouble.push(el.className || el.tagName);
        }
        if (
          new Set([...document.querySelectorAll('[id]')].map((e) => e.id)).size !==
          document.querySelectorAll('[id]').length
        )
          trouble.push('duplicate ID');
        return trouble;
      });
      assert.deepEqual(issues, [], lang + ' at ' + width);
      if ([320, 701, 966, 1366].includes(width)) await check(page, lang + ' planner ' + width);
    }
  }
  await page.setViewportSize({ width: 1366, height: 960 });
  console.log('Checked', sizes.length, 'widths per language');
}

async function race(page, expect, command) {
  return page.evaluate(
    async ({ expect, command }) => {
      const workspace = sessionStorage.getItem('vyjazd-v1-desk');
      const res = await fetch('/api/vyjazd', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-vyjazd': '1' },
        body: JSON.stringify({
          op: 'act',
          expect,
          ...(workspace ? { workspace } : { book: 'sample' }),
          command,
        }),
      });
      return res.status;
    },
    { expect, command },
  );
}
async function inspectRows(page, expected) {
  const rows = await page
    .locator('.roster .proposed-bar')
    .evaluateAll((els) => els.map((e) => Number(e.dataset.id)).sort());
  assert.deepEqual(rows, expected);
}
async function mobile({ browser, origin, monitor, tools, check }) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 740 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  });
  monitor(page, origin);
  const { tap, revision, q, text } = tools(page);
  const url = origin + '/play/vyjazd/?lang=en&view=shift';
  await page.goto(url);
  await revision(0);
  await q('#mode-2').tap();
  await inspectRows(page, [241, 244, 245]);
  await tap('shift-diff');
  await check(page, '320 touch comparison');
  assert.match(await text('.field-warnings'), /16 min over the cap/);
  assert.match(await text('.field-changes'), /135 min later/);
  assert.match(await text('.field-load'), /5 m/);
  await q('dialog [data-cmd=shift-step][data-id="245"]').tap();
  assert.equal(await q('dialog[open]').count(), 0);
  assert.match(await text('.case-file'), /135 min earlier/);
  await tap('shift-focus', 242);
  await tap('shift-trade', 242);
  assert.match(await text('.fleet-caption'), /Same driving time/);
  assert.match(await text('.order-summary'), /230 min/);
  await tap('shift-restore');
  assert.match(await text('.case-file'), /47 min more driving than plan B/);
  await revision(0);
  await tap('shift-focus', 245);
  assert.match(await text('.shift-finding'), /135 min earlier/);
  await tap('shift-map');
  await check(page, 'touch zoom, English');
  await page.locator('dialog [data-cmd=shift-pin][data-id="241"]').tap();
  assert.match(await text('.case-file'), /Underpass/);
  await tap('shift-check');
  await check(page, '320 touch review');
  await tap('shift-write');
  await revision(1);
  await inspectRows(page, [241, 244, 245]);
  await check(page, '320 touch booked');
  await tap('shift-reset');
  assert.equal(await page.locator('.matrix-row').count(), 2);
  await tap('shift-focus', 243);
  await tap('stock-for', 9);
  await page.locator('dialog button[type=submit]').tap();
  await revision(2);
  await page.reload();
  await revision(2);
  // B left the early electrical slot fixed at 09:45. Restocking can now
  // place the bench repair, but cannot move that slot to fit V-242.
  await inspectRows(page, [243]);
  await tap('shift-focus', 242);
  assert.match(await text('.shift-finding'), /No feasible slot/);
  await q('.comparison-roster [data-cmd=shift-bar][data-id="245"]').tap();
  assert.match(await text('.case-file'), /09:45/);
  await page.close();

  const memory = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  monitor(memory, origin);
  const m = tools(memory);
  await memory.route('**/api/vyjazd', (r) => r.fulfill({ status: 404, body: 'Offline' }));
  await memory.goto(url);
  await memory.locator('.offline').waitFor();
  await m.tap('shift-check');
  await m.tap('shift-write');
  await m.revision(1);
  await memory.reload();
  await m.revision(0);
  await inspectRows(memory, [241, 242, 244, 245]);
  await memory.close();

  const embed = await browser.newPage({ viewport: { width: 930, height: 790 } });
  monitor(embed, origin);
  await embed.route('**/fixture', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body:
        '<!doctype html><meta charset="utf-8"><title>Dispatch fixture</title><body style="margin:0">' +
        '<script>window.samples=[];window.addEventListener("message",e=>{if(e.origin===location.origin&&e.data.kind==="lab-height"){samples.push(e.data.value);document.querySelector("iframe").height=e.data.value}})</script>' +
        '<iframe title="Planner" style="border:0;width:100%" src="/play/vyjazd/?lang=sk&view=shift"></iframe></body>',
    }),
  );
  await embed.goto(origin + '/fixture');
  await embed.waitForFunction(() => window.samples.at(-1) > 820);
  const desk = embed.frameLocator('iframe');
  await desk.locator('#mode-2').check();
  await desk.locator('[data-cmd=shift-diff]').click();
  const compare = await desk.locator('dialog').boundingBox();
  assert.ok(compare.y >= 0 && compare.y + compare.height <= 791, 'comparison fits visible frame');
  await embed.keyboard.press('Escape');
  await desk.locator('[data-cmd=shift-check]').click();
  const rect = await desk.locator('dialog').boundingBox();
  assert.ok(rect.y >= 0 && rect.y + rect.height <= 791, 'confirmation fits visible frame');
  await desk.locator('[data-cmd=shift-write]').click();
  await desk.locator('.settled').waitFor();
  await embed.setViewportSize({ width: 390, height: 844 });
  await embed.waitForFunction(() => window.samples.at(-1) > 1450);
  const samples = await embed.evaluate(() => window.samples);
  assert.ok(samples.length < 24);
  await embed.close();
  console.log('Passed touch booking, receipt, temporary memory and embedded resize');
}
async function checkShift(env) {
  const { page, app, tools, check, target } = env;
  const { q, act, text, revision, tab, key, pdf, csv } = tools(page);
  const start = new URL(app.url);
  if (target === 'worker') start.pathname = '/play/vyjazd/';
  start.searchParams.set('lang', 'sk');
  start.searchParams.set('view', 'shift');
  await responsive(page, start, check);
  await page.goto(start.toString());
  await revision(0);
  await inspectRows(page, [241, 242, 244, 245]);
  assert.match(await text('.plan-option.picked'), /76 min/);
  const writes = [];
  const observed = (req) => {
    if (
      new URL(req.url()).pathname === '/api/vyjazd' &&
      req.method() === 'POST' &&
      req.postDataJSON().op === 'act'
    )
      writes.push(req.postDataJSON().command?.op);
  };
  page.on('request', observed);
  assert.match(await text('.shift-finding'), /Nad limitom o 16 min/);
  assert.match(await text('.shift-finding'), /Oproti plánu B o 47 min jazdy viac/);
  assert.match(await text('.fleet-strip'), /255 min/);
  assert.match(await text('.fleet-strip'), /208 min/);
  await key('[data-cmd=shift-diff]');
  await check(page, 'SK paired route report');
  assert.match(await text('.field-warnings'), /16 min/);
  assert.match(await text('.field-fleet'), /31 min/);
  const a = await text('.field-changes [data-change-id="242"] td:nth-child(2)');
  assert.match(a, /09:33/);
  assert.match(a, /27 min/);
  assert.match(await text('.field-changes [data-change-id="245"]'), /135 min/);
  assert.deepEqual(await page.locator('.field-load tr:last-child td').allTextContents(), [
    '5 m',
    '3 m',
  ]);
  await pdf('print-diff', '06-comparison-sk');
  await key('[data-cmd=shift-trade]');
  await inspectRows(page, [241, 242, 245]);
  assert.match(await text('.order-summary'), /230 min/);
  assert.equal(await q('#include-244').isChecked(), false);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cmd), 'shift-restore');
  assert.match(await text('#shift-status'), /244/);
  await check(page, 'SK temporary exclusion');
  await key('[data-cmd=shift-restore]');
  assert.equal(await q('#include-244').isChecked(), true);
  assert.equal(await q('#mode-1').isChecked(), true);
  await q('#drive-cap').fill('75');
  assert.equal(await q('#applied-cap').isVisible(), true);
  await q('#drive-cap').press('Escape');
  assert.equal(await q('#drive-cap').inputValue(), '60');
  assert.equal(await q('#applied-cap').isVisible(), false);
  await q('#drive-cap').fill('75');
  await q('#drive-cap').press('Enter');
  assert.match(await text('#shift-status'), /Nad limitom o 1 min/);
  assert.match(await text('.shift-finding'), /47 min jazdy/);
  await q('#drive-cap').fill('60');
  await q('#drive-cap').press('Enter');
  await q('#mode-2').press('ArrowLeft');
  assert.equal(await q('#mode-1').isChecked(), true);
  assert.deepEqual(writes, []);
  page.off('request', observed);
  const capture = async () => q('.route-comparison .map-inner>svg').innerHTML();
  const trace = await capture();
  await q('#mode-1').focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await q('#mode-2').isChecked());
  assert.equal(await page.evaluate(() => document.activeElement.id), 'mode-2');
  await inspectRows(page, [241, 244, 245]);
  assert.notEqual(await capture(), trace);
  assert.match(await text('.order-summary'), /208 min/);
  await check(page, 'SK drive cap');
  await key('[data-cmd=shift-focus][data-id="245"]');
  assert.match(await text('.case-file'), /135 min/);
  await key('[data-cmd=shift-crew][data-id="1"]');
  assert.match(await text('.case-file'), /Elektro/);
  await key('[data-cmd=shift-step][data-id="230"]');
  assert.match(await text('.case-file'), /pevný/);
  await act('shift-focus', 242);
  await act('shift-cap', 76);
  assert.equal(await q('#drive-cap').inputValue(), '76');
  assert.match(await text('.fleet-strip'), /Rovnaká dĺžka/);
  assert.doesNotMatch(await text('.case-file'), /Nad limitom|47 min/);
  await key('[data-cmd=shift-diff]');
  assert.match(await text('.field-detail'), /rovnaké presuny/);
  assert.equal(await q('.field-warnings').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cmd), 'shift-diff');
  await inspectRows(page, [241, 242, 244, 245]);
  await q('#drive-cap').fill('0');
  await act('shift-check');
  assert.match(await text('#banner'), /limit/);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await q('#drive-cap').press('Enter');
  assert.ok(await q('[data-cmd=shift-check]').isDisabled());
  assert.match(await text('.spare-urgent'), /241/);
  await q('#drive-cap').fill('60');
  await q('#drive-cap').press('Enter');
  await inspectRows(page, [241, 244, 245]);
  await q('#include-244').focus();
  await page.keyboard.press('Space');
  await inspectRows(page, [241, 242, 245]);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'include-244');
  await act('shift-clear');
  await inspectRows(page, []);
  await act('shift-select');
  await inspectRows(page, [241, 244, 245]);
  await act('shift-rules');
  await check(page, 'SK planner instructions');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cmd), 'shift-rules');
  await act('shift-map');
  await page.locator('dialog [data-cmd=shift-pin][data-id="242"]').click();
  await act('shift-check');
  await check(page, 'SK booking review');
  assert.match(await text('.shift-recap'), /47 min jazdy/);
  assert.match(await text('.shift-recap'), /16 min/);
  await page.keyboard.press('Escape');
  await revision(0);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cmd), 'shift-check');
  await pdf('print-shift', '04-preview-sk');
  const rows = await csv(() => act('shift-csv'), /Náhľad bez rezervácie/);
  assert.match(rows, /V–242.*Limit skupiny/);
  await act('next-day');
  assert.ok(await q('[data-cmd=shift-check]').isDisabled());
  await act('base-day');
  await inspectRows(page, [241, 242, 244, 245]);
  await act('lang');
  await act('shift-diff');
  await check(page, 'EN paired route report');
  assert.match(await text('.field-sheet'), /47 min more driving than plan B/);
  await pdf('print-diff', '07-comparison-en');
  await act('shift-check');
  await check(page, 'EN booking review');
  assert.equal(await race(page, 0, { op: 'stock', item: 2, qty: 1, reason: 1 }), 200);
  await act('shift-write');
  await revision(1);
  assert.match(await text('#banner'), /Another tab/);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await inspectRows(page, [241, 242, 244, 245]);
  await act('shift-check');
  await page.route('**/api/vyjazd', (r) => r.abort('failed'), { times: 1 });
  await act('shift-write');
  await q('#form-error:not(:empty)').waitFor();
  assert.match(await text('#form-error'), /Connection lost/);
  await revision(1);
  await page.keyboard.press('Escape');
  await act('refresh');
  await page.waitForFunction(() =>
    document.querySelector('#toast').textContent.includes('refreshed'),
  );
  await key('[data-cmd=shift-check]');
  await key('[data-cmd=shift-write]');
  await revision(2);
  await q('.settled').waitFor();
  await inspectRows(page, [241, 242, 244, 245]);
  await check(page, 'EN confirmed shift');
  assert.equal(await q('[data-cmd=shift-trade]').count(), 0);
  await act('shift-diff');
  assert.match(await text('.field-head'), /Comparison before booking/);
  await page.keyboard.press('Escape');
  await pdf('print-shift', '05-confirmed-en');
  const confirmed = await csv(() => act('shift-csv'), /Confirmed/);
  assert.match(confirmed, /V–241.*09:30/);
  await tab('history');
  assert.match(await text('tbody'), /Shift booking/);
  await act('detail', 241);
  assert.match(await text('dialog'), /Shift booking/);
  await act('history-job', 241);
  assert.equal(await page.locator('tbody tr').count(), 1);
  await tab('plan');
  assert.equal(await page.locator('.bar.state-planned[data-id="241"]').count(), 1);
  await act('job', 241);
  await act('depart', 241);
  await revision(3);
  await act('begin', 241);
  await revision(4);
  await act('finish', 241);
  await q('dialog button[type=submit]').click();
  await revision(5);
  await tab('shift');
  await act('shift-focus', 243);
  await act('stock-for', 9);
  await q('dialog button[type=submit]').click();
  await revision(6);
  await inspectRows(page, [243]);
  await act('shift-check');
  await act('shift-write');
  await revision(7);
  await page.reload();
  await revision(7);
  assert.equal(await page.locator('.matrix-row').count(), 0);
  assert.ok(await q('[data-cmd=shift-check]').isDisabled());
  await check(page, 'all cases booked after restock');
  console.log(
    'Passed comparison, cap, keyboard, CSV, A4, stale, interrupted, two confirmed batches, manual completion',
  );
  if (target === 'worker') await mobile(env);
}
module.exports = { checkShift };
