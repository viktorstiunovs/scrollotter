// Offline end-to-end check: real unpacked extension, disposable profile, intercepted feed.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { run, select } from './extension/session.js';

// GitHub hides the runner log from signed-out readers. Keep the failing check visible.
let failure;
let watchdog;
if (process.env.GITHUB_ACTIONS === 'true') {
  Error.stackTraceLimit = 40;
  process.on('uncaughtExceptionMonitor', error => {
    error = failure ?? error;
    const line = [...String(error?.stack).matchAll(/check\.mjs:(\d+):/g)].at(-1)?.[1] ?? 1;
    const message = String(error).slice(0, 1200).replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error(`::error file=check.mjs,line=${line}::${message}`);
  });
}

const decision = { like: true, follow: true, comment: 'How did you diffuse the window light?', reason: 'Practical lighting.' };
const post = { like: true, follow: true, comment: true, caption: 'Window light' };
assert.deepEqual(select(post, { ...decision, like: false }, post), []);
assert.deepEqual(select(post, decision, { comment: true }), ['comment']);
assert.deepEqual(select(post, { ...decision, comment: 'Visit me at spam.example' }, post), ['like', 'follow']);
assert.throws(() => select(post, { ...decision, follow: 'true' }, post));
const controller = new AbortController();
const duringRead = { call: async () => {
  controller.abort();
  return { post };
} };
await assert.rejects(run(duringRead, { limit: 1 }, controller.signal, () => {}, () => {}), { name: 'AbortError' });

const fixture = `
<nav><a href="/owner/">Profile</a></nav>
<main><article>
  <header><a href="/creator/">creator</a>
    <button onclick="this.textContent='Following'">Follow</button>
    <a href="/creator/p/abc123/"><time>12m</time></a>
  </header>
  <img width="290" height="180" alt="Soft sunlight in the studio">
  <div role="button" onclick="this.firstChild.setAttribute('aria-label','Unlike')"><svg aria-label="Like" width="24" height="24"></svg></div>
  <button onclick="this.firstChild.setAttribute('aria-label','Remove')"><svg aria-label="Save" width="24" height="24"></svg></button>
  <div><span><a href="/creator/">creator</a></span> This short film was shot on a phone. We used baking paper over the window to soften the harsh noon light.</div>
  <button onclick="throw Error('wrong heart')"><svg aria-label="Like" width="12" height="12"></svg></button>
  <form><textarea aria-label="Add a comment…" oninput="this.nextElementSibling.disabled = !this.value"></textarea>
    <button type="button" disabled onclick="const row=document.createElement('div');row.innerHTML='<a href=/owner/>owner</a> ';row.append(this.previousElementSibling.value);this.parentNode.before(row);this.previousElementSibling.value=''">Post</button>
  </form>
</article></main>
<script>
  window.actions = [];
  window.clickTimes = [];
  document.addEventListener('click', e => {
    clickTimes.push(Date.now());
    actions.push(e.target.innerText || e.target.firstChild.getAttribute('aria-label'));
  }, true);
</script>`;

const directory = resolve(process.argv[2] ?? join(import.meta.dirname, 'extension'));
const profile = await mkdtemp(join(tmpdir(), 'scrollotter-test-'));
// Hosted Intel Macs can stop responding after a download starts, even with saves denied.
const interceptExport = process.env.RUNNER_ENVIRONMENT === 'github-hosted' && process.platform === 'darwin' && process.arch === 'x64';
// evaluate() and teardown can stall without a Playwright timeout. Log only the API name.
function progress(step) {
  clearTimeout(watchdog);
  const stalled = new Error(`No browser test progress for 90s. Last step: ${step}`);
  watchdog = setTimeout(() => { throw failure ?? stalled; }, 90000).unref();
}
if (process.env.GITHUB_ACTIONS === 'true') progress('launch Chromium');
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium', headless: true, serviceWorkers: 'allow',
  logger: {
    isEnabled: name => process.env.GITHUB_ACTIONS === 'true' && name === 'api',
    log: (_, __, step) => progress(step),
  },
  args: [`--disable-extensions-except=${directory}`, `--load-extension=${directory}`],
  viewport: { width: 360, height: 800 },
});
try {
  const errors = [];
  context.on('weberror', (event) => errors.push(event.error().message));
  await context.route(/^https?:\/\//, (route) => route.request().url() === 'https://www.instagram.com/'
    ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture })
    : route.abort());
  // The initial blank page predates the persistent context's API logger.
  const [blank] = context.pages();
  const feed = await context.newPage();
  await blank.close();
  await feed.goto('https://www.instagram.com/');
  const panel = await context.newPage();
  await panel.addInitScript((reply) => {
    // The panel opened before the grant. Only a fresh extension document has the method.
    if (window !== top) {
      if (location.pathname === '/desktop.html') chrome.runtime.sendNativeMessage = parent.nativeReply;
      return;
    }
    let granted = false;
    chrome.permissions.contains = async () => granted;
    window.allowPermission = false;
    chrome.permissions.request = async () => (granted = window.allowPermission);
    chrome.permissions.remove = async () => { granted = false; return true; };
    window.modelCreates = 0;
    window.modelState = 'downloadable';
    window.LanguageModel = {
      availability: async () => window.modelState,
      create: async ({ monitor }) => {
        window.modelCreates++;
        if (monitor) {
          monitor({ addEventListener: (_, listener) => listener({ loaded: 0.5 }) });
          await new Promise((resolve) => { window.completeSetup = resolve; });
          window.modelState = 'available';
        }
        return { prompt: async () => JSON.stringify(reply), destroy() {} };
      },
    };
    window.nativeCalls = [];
    window.nativeReply = async (_, data) => {
      window.nativeCalls.push(data);
      if (data.probe) return { ready: true };
      return data.provider === 'apple' ? reply : { provider: data.provider, decision: reply };
    };
  }, decision);
  await panel.goto('chrome-extension://ljdhomolocjlndcipmacggficdfcneeo/panel.html');
  await feed.bringToFront();
  const click = (id) => panel.locator(`#${id}`).evaluate((el) => el.click());
  const download = async (id, name) => {
    if (interceptExport) {
      const file = await panel.locator(`#${id}`).evaluate(async button => {
        // The extension clicks a detached anchor, so its event never reaches document.
        const links = [];
        HTMLAnchorElement.prototype.click = function () {
          this.addEventListener('click', event => {
            event.preventDefault();
            links.push(this);
          }, { once: true });
          HTMLElement.prototype.click.call(this);
        };
        try { button.click(); } finally { delete HTMLAnchorElement.prototype.click; }
        if (links.length !== 1 || links[0].protocol !== 'blob:') throw Error('Expected one Blob export.');
        return { name: links[0].download, body: await (await fetch(links[0].href)).text() };
      });
      assert.equal(file.name, name);
      return file.body;
    }
    const [file] = await Promise.all([panel.waitForEvent('download'), click(id)]);
    assert.equal(file.suggestedFilename(), name);
    return readFile(await file.path(), 'utf8');
  };
  const screenshot = async (name) => {
    assert.ok(await panel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} overflows the panel`);
    if (process.env.SCREENSHOTS) await panel.screenshot({
      path: join(process.env.SCREENSHOTS, `${name}.png`), fullPage: true,
    });
  };
  const actions = () => feed.evaluate(() => window.actions);
  const view = (name) => panel.locator(`[data-view="${name}"]`).evaluate((el) => el.click());
  const finish = async (id = 'start') => {
    await click(id);
    try {
      await panel.locator('#stop[hidden]').waitFor({ state: 'attached', timeout: 30000 });
    } catch (error) {
      const status = await panel.locator('#status').innerText({ timeout: 1000 }).catch(() => 'Panel unavailable');
      throw new Error(`${id} did not finish: ${status}`, { cause: error });
    }
    return panel.locator('#status').innerText();
  };
  const seed = (owner = 'owner') => panel.evaluate((owner) => chrome.storage.local.set({
    [`settings:${owner}`]: { provider: 'apple', like: true, follow: true, comment: true, interests: 'Practical filmmaking' },
  }), owner);
  // Bringing Home to the front attaches without a manual reconnect.
  await panel.locator('#start:enabled').waitFor({ timeout: 4000 });
  assert.equal(await panel.locator('#account').innerText(), '@owner');
  assert.equal(await panel.inputValue('#limit'), '20');
  assert.equal(await panel.inputValue('#totalCap'), '20');
  assert.match(await panel.locator('#readiness').innerText(), /1 of 1/);
  assert.equal(await panel.inputValue('#provider'), 'rules');
  assert.ok(await panel.isHidden('#budget'));
  assert.equal(await panel.isChecked('#like'), true);
  assert.equal(await panel.isChecked('#follow'), false);
  assert.equal(await panel.isChecked('#comment'), false);
  assert.equal(await panel.evaluate(() => chrome.permissions.contains({ permissions: ['nativeMessaging'] })), false);
  await screenshot('scrollotter-onboarding');
  assert.equal(await panel.locator('#sessionTargets #includeWords').count(), 1);
  assert.match(await finish(), /Add a creator or phrase/);
  await click('live');
  await panel.locator('#includeWords').pressSequentially('window');
  assert.equal(await panel.inputValue('#includeWords'), 'window');
  assert.equal(await panel.evaluate(() => document.activeElement.id), 'includeWords');
  assert.equal(await panel.isChecked('#live'), false);
  await panel.selectOption('#limit', '1');
  assert.match(await finish(), /Preview complete/);
  assert.match(await panel.locator('#activity').innerText(), /Matched your audience rules/);
  assert.deepEqual(await actions(), []);
  assert.deepEqual(await panel.evaluate(() => window.nativeCalls), []);
  assert.equal(await panel.evaluate(() => chrome.permissions.contains({ permissions: ['nativeMessaging'] })), false);
  await view('run');
  // Scroll a pane that only mounts a new batch after reaching its bottom.
  await panel.selectOption('#limit', '10');
  await feed.evaluate(() => {
    const pane = document.querySelector('main');
    pane.style.cssText = 'height:380px;overflow-y:auto;overflow-anchor:none';
    const template = document.querySelector('article');
    template.style.minHeight = '380px';
    const loader = document.createElement('div');
    loader.style.height = '620px';
    pane.replaceChildren(loader);
    let loaded = 0;
    function append(size) {
      for (let i = 0; i < size; i++) {
        const post = template.cloneNode(true);
        post.querySelector('time').parentNode.href = `/p/batch${++loaded}/`;
        loader.before(post);
      }
    }
    append(3);
    let pending = false;
    pane.onscroll = () => {
      if (pending || loaded === 10 || pane.scrollTop + pane.clientHeight < pane.scrollHeight - 1) return;
      pending = true;
      setTimeout(() => {
        if (loaded === 7) {
          window.earlyPost = pane.querySelector('article');
          pane.replaceChildren(loader);
          pane.scrollTop = 0;
        }
        append(loaded === 3 ? 4 : 3);
        pending = false;
      }, loaded === 3 ? 3200 : 100);
    };
  });
  await click('start');
  await panel.waitForFunction(() => document.getElementById('progress').value === 3);
  await click('pause');
  await panel.getByText('Paused. Resume to continue this session.').waitFor();
  await panel.setViewportSize({ width: 320, height: 480 });
  assert.ok(await panel.evaluate(() => {
    scrollTo(0, document.body.scrollHeight);
    return scrollY > 0 && ['pause', 'stop', 'progress', 'status'].every(id => {
      const { top, bottom } = document.getElementById(id).getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    });
  }));
  if (process.env.SCREENSHOTS) await panel.screenshot({ path: join(process.env.SCREENSHOTS, 'paused.png') });
  await panel.setViewportSize({ width: 360, height: 800 });
  await click('pause');
  await panel.locator('#stop').waitFor({ state: 'hidden' });
  assert.match(await panel.locator('#status').innerText(), /Post limit reached.*Checked 10 posts/);
  assert.equal(await panel.locator('#activity li').count(), 10);
  assert.deepEqual(await feed.evaluate(() => [window.scrollY, document.querySelectorAll('article').length]), [0, 3]);
  assert.deepEqual(await actions(), []);
  // Instagram can mount the earlier article only after scrolling back to its old position.
  const recycle = mode => feed.evaluate(mode => {
    const pane = document.querySelector('main');
    pane.querySelectorAll('[data-early]').forEach(post => post.remove());
    pane.scrollTop = pane.scrollHeight;
    pane.onscroll = () => {
      if (pane.scrollTop > 5) return;
      pane.onscroll = null;
      setTimeout(() => {
        const early = window.earlyPost.cloneNode(true);
        early.dataset.early = '';
        if (mode === 'changed') early.querySelector('img').alt = 'Changed after preview';
        pane.prepend(early);
        if (mode === 'duplicate') pane.prepend(early.cloneNode(true));
      }, 350);
    };
  }, mode);
  for (const mode of ['changed', 'duplicate', 'unchanged']) {
    await recycle(mode);
    await panel.locator('.inspect').first().click();
    await panel.getByText(mode === 'unchanged' ? 'Showing @creator in the feed.' : 'Post changed or no longer loaded.').waitFor();
    assert.ok(await feed.locator('[data-early]').count());
    assert.deepEqual(await actions(), []);
  }
  await recycle('unchanged');
  await click('none');
  await panel.locator('#activity input[value=like]').first().check();
  assert.match(await finish('selected'), /Session complete.*Checked 1 post.*0 AI requests/);
  assert.deepEqual(await actions(), ['Like']);
  assert.equal(await feed.locator('[data-early] [role=button] svg').getAttribute('aria-label'), 'Unlike');
  assert.deepEqual(await panel.evaluate(() => window.nativeCalls), []);
  await panel.evaluate(() => chrome.storage.local.remove('owner:like:batch1'));
  await view('run');
  await click('live');
  await feed.reload();
  await panel.waitForFunction(() => !document.querySelector('#start').disabled && !document.querySelector('#live').checked);
  assert.equal(await panel.inputValue('#limit'), '10');
  await panel.selectOption('#limit', '1');
  await panel.selectOption('#provider', 'browser');
  await panel.fill('#interests', 'Practical filmmaking');
  assert.match(await panel.innerText('#budget'), /Up to 1 AI request per pass/);
  await view('rules');
  await panel.locator('#timing summary').click();
  await panel.fill('#aiLimit', '0');
  await view('run');
  assert.match(await panel.innerText('#budget'), /AI requests are off/);
  assert.match(await finish(), /0 AI requests/);
  assert.equal(await panel.innerText('#skipSummary'), '1 post skipped');
  assert.equal(await panel.innerText('#skipReasons dt'), 'Session AI request limit reached');
  assert.equal(await panel.innerText('#skipReasons dd'), '1');
  assert.equal(await panel.isVisible('#skipReasons'), true);
  await screenshot('budget-exhausted');
  await panel.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 31 * 60 * 1000;
    try { document.querySelector('.inspect').click(); } finally { Date.now = now; }
  });
  assert.match(await panel.innerText('#status'), /Review expired/);
  assert.equal(await panel.locator('#activity li').count(), 0);
  assert.ok(await panel.isHidden('#skips'));
  await view('rules');
  await panel.fill('#aiLimit', '5');
  await view('run');
  await panel.getByText('Chrome needs to download a local model. This can take several GB.').waitFor();
  assert.equal(await panel.evaluate(() => window.modelCreates), 0);
  assert.match(await finish(), /Chrome needs to download/);
  assert.equal(await panel.evaluate(() => window.modelCreates), 0);
  await click('setupProvider');
  await panel.getByText('Downloading Chrome AI: 50%').waitFor();
  await panel.evaluate(() => window.completeSetup());
  await panel.getByText('Chrome AI is ready on this device.').waitFor();
  assert.equal(await panel.evaluate(() => window.modelCreates), 1);
  assert.match(await finish(), /1 AI request/);
  assert.ok(await panel.isHidden('#skips'));
  assert.equal(await panel.evaluate(() => window.modelCreates), 2);
  assert.deepEqual(await actions(), []);
  await seed();
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  assert.equal(await panel.inputValue('#provider'), 'apple');
  await panel.selectOption('#provider', 'codex');
  await panel.fill('#interests', 'Unsaved lighting preferences');
  await panel.getByText('Allow desktop access to check the helper on this computer.').waitFor();
  await click('setupProvider');
  await panel.getByText(/Desktop access declined/).waitFor();
  assert.deepEqual(await panel.evaluate(() => window.nativeCalls), []);
  await panel.evaluate(() => { window.allowPermission = true; });
  await click('setupProvider');
  await panel.getByText('Signed in on this computer').waitFor();
  assert.equal(await panel.evaluate(() => typeof chrome.runtime.sendNativeMessage), 'undefined');
  assert.ok(await panel.isVisible('#revoke'));
  await click('readiness');
  await click('testAI');
  await panel.getByText(/ChatGPT is ready. Sample result/).waitFor();
  await click('revoke');
  await panel.getByText('Allow desktop access to check the helper on this computer.').waitFor();
  assert.equal(await panel.evaluate(() => chrome.permissions.contains({ permissions: ['nativeMessaging'] })), false);
  assert.ok(await panel.isHidden('#testAI'));
  await click('setupProvider');
  await panel.getByText('Signed in on this computer').waitFor();
  assert.equal(await panel.inputValue('#interests'), 'Unsaved lighting preferences');
  assert.equal(await panel.isChecked('#live'), false);
  assert.deepEqual(await panel.evaluate(() => nativeCalls.map(data => [data.provider, !!data.probe])),
    [['codex', true], ['codex', false], ['codex', true]]);
  assert.equal(await panel.locator('iframe').count(), 0);
  await panel.evaluate(() => { chrome.runtime.sendNativeMessage = window.nativeReply; });
  await panel.selectOption('#provider', 'apple');
  await panel.fill('#interests', 'Practical filmmaking');
  await panel.getByText('Apple Intelligence is ready.').waitFor();
  await click('testAI');
  await panel.locator('#testAI:enabled').waitFor();
  assert.match(await panel.locator('#aiResult').textContent(), /Local AI is ready/);
  assert.deepEqual(await actions(), []);
  await screenshot('readiness');
  // Transfer stages changes only; neither another account nor activity belongs in the file.
  await panel.evaluate(() => chrome.storage.local.set({
    settings: { provider: 'apple', interests: 'Legacy lighting', like: true },
    'settings:second': { provider: 'apple', interests: 'Second account' },
    'owner:like:fixture': { author: 'history_only', action: 'like', time: 1 },
  }));
  await panel.evaluate(() => chrome.storage.local.remove('settings:owner'));
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  await view('rules');
  await panel.locator('#transfer summary').click();
  await click('legacy');
  assert.equal(await panel.inputValue('#provider'), 'rules');
  assert.equal(await panel.inputValue('#interests'), 'Legacy lighting');
  const settingsText = await download('exportSettings', 'scrollotter-settings.json');
  assert.doesNotMatch(settingsText, /second|history_only|"provider"/);
  assert.equal(JSON.parse(settingsText).version, 2);
  assert.equal(JSON.parse(settingsText).settings.totalCap, 20);
  await click('resetSettings');
  assert.equal(await panel.inputValue('#interests'), '');
  await panel.locator('#settingsFile').setInputFiles({
    name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{'),
  });
  await panel.getByText('Select a valid settings JSON file.').waitFor();
  assert.equal(await panel.inputValue('#interests'), '');
  await panel.locator('#settingsFile').setInputFiles({
    name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(settingsText),
  });
  await panel.waitForFunction(() => document.getElementById('interests').value === 'Legacy lighting');
  assert.equal(await panel.inputValue('#interests'), 'Legacy lighting');
  await view('run');
  await panel.fill('#includeWords', 'window');
  await panel.selectOption('#limit', '1');
  assert.match(await finish(), /Preview complete/);
  assert.match(await finish('selected'), /Save your staged settings/);
  assert.deepEqual(await actions(), []);
  assert.equal((await panel.evaluate(() => chrome.storage.local.get('settings:owner')))['settings:owner'], undefined);
  await click('saveRules');
  await panel.locator('#run').waitFor();
  const isolated = await panel.evaluate(() => chrome.storage.local.get(['settings:owner', 'settings:second', 'owner:like:fixture']));
  assert.equal(isolated['settings:owner'].interests, 'Legacy lighting');
  assert.equal(isolated['settings:owner'].provider, 'rules');
  assert.equal(isolated['settings:second'].interests, 'Second account');
  assert.equal(isolated['owner:like:fixture'].author, 'history_only');
  await seed();
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  const accountCheck = () => panel.evaluate(async () => {
    const { connect } = await import('./session.js');
    return (await connect()).owner;
  });
  const viewer = (id = '12345', username = 'Owner.Name') => feed.evaluate(({ id, username }) => {
    const script = document.createElement('script');
    script.type = 'application/json';
    script.setAttribute('data-sjs', '');
    script.textContent = JSON.stringify({ require: [['ScheduledServerJS', 'handle', null,
      [{ __bbox: { define: [['PolarisViewer', [], { id, data: { id, username } }, 7365]] } }]]] });
    document.head.append(script);
  }, { id, username });
  const prepareLike = () => panel.evaluate(async () => {
    const { connect } = await import('./session.js');
    const { call, owner, liveReady } = await connect();
    const { post } = await call('next', { owner, seen: [] });
    if (!post?.like || !post.comment) throw Error('Expected an eligible post');
    window.tryAction = () => call('click', { owner, post, action: 'like', comment: '', skipLikes: 0 });
    window.tryDraft = () => call('draft', { owner, post, action: 'comment', comment: 'Test draft', skipLikes: 0 });
    return liveReady;
  });
  const blockedAction = async () => {
    assert.deepEqual(await panel.evaluate(async () => {
      try { await window.tryAction(); } catch (error) {
        return { identityError: error.identityError, noClick: error.noClick };
      }
    }), { identityError: true, noClick: true });
    assert.deepEqual(await actions(), []);
  };
  // The account record identifies the owner even before navigation mounts.
  await feed.setViewportSize({ width: 320, height: 800 });
  await feed.evaluate(() => {
    document.documentElement.lang = 'es';
    document.querySelector('nav').remove();
    document.querySelector('article').insertAdjacentHTML('beforeend', '<a href="/postauthor/">postauthor</a>');
    document.querySelector('main').insertAdjacentHTML('afterend',
      '<aside><span>Sugerencias</span><a href="/suggested/">suggested</a></aside>');
  });
  await viewer();
  assert.equal(await accountCheck(), 'owner.name');
  await click('connect');
  await panel.getByText('@owner.name', { exact: true }).waitFor();
  assert.equal(await panel.locator('#live').isDisabled(), true);
  await panel.fill('#includeWords', 'window');
  await panel.selectOption('#limit', '1');
  assert.match(await finish(), /Preview complete/);
  assert.equal(await panel.locator('#selected').isDisabled(), true);
  assert.equal(await prepareLike(), false);
  await blockedAction();
  const accountCookie = value => context.addCookies([{ name: 'ds_user_id', value, url: 'https://www.instagram.com/' }]);
  await accountCookie('12345');
  assert.equal(await prepareLike(), true);
  await accountCookie('67890');
  await blockedAction();
  await context.clearCookies();
  await feed.evaluate(() => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    document.querySelector('svg[aria-label="Like"]').setAttribute('aria-label', 'إعجاب');
  });
  assert.equal(await accountCheck(), 'owner.name');
  await feed.evaluate(() => {
    document.documentElement.lang = 'es';
    document.documentElement.dir = 'ltr';
    document.querySelector('svg[aria-label="إعجاب"]').setAttribute('aria-label', 'Like');
  });
  await feed.setViewportSize({ width: 1280, height: 800 });
  await feed.evaluate(() => document.body.insertAdjacentHTML('afterbegin',
    '<nav aria-label="Navegación"><a href="/">Inicio</a><a href="/reels/">Vídeos</a><a href="/owner.name/">Perfil</a></nav>'));
  assert.equal(await prepareLike(), true);
  await feed.locator('nav a').last().evaluate(link => { link.href = '/changed/'; });
  assert.equal(await panel.evaluate(async () => {
    try { await window.tryDraft(); } catch (error) { return error.identityError; }
  }), true);
  assert.equal(await feed.inputValue('textarea'), '');
  await blockedAction();
  await feed.locator('nav a').last().evaluate(link => { link.href = '/owner.name/'; });
  await feed.evaluate(() => document.querySelector('nav').insertAdjacentHTML('beforeend', '<a href="/other/">Profile</a>'));
  await assert.rejects(accountCheck(), /multiple|disagree|conflict/i);
  await feed.locator('nav a').last().evaluate((link) => link.remove());
  await viewer('67890', 'other');
  await assert.rejects(accountCheck(), /multiple|disagree|conflict/i);
  await feed.locator('script[data-sjs]').last().evaluate((script) => script.remove());
  await feed.locator('a[href="/postauthor/"]').evaluate((link) => link.remove());
  assert.equal(await prepareLike(), true);
  await feed.locator('script[data-sjs]').evaluate((script) => {
    const data = JSON.parse(script.textContent);
    const record = data.require[0][3][0].__bbox.define[0][2];
    record.id = record.data.id = '67890';
    script.textContent = JSON.stringify(data);
  });
  await blockedAction();
  await panel.evaluate(() => { delete window.tryAction; delete window.tryDraft; });
  await feed.setViewportSize({ width: 360, height: 800 });
  await feed.reload();
  await panel.locator('#start:enabled').waitFor();
  // The compact rail can use ordinary divs. A nearby avatar alone is not proof of ownership.
  await feed.evaluate(() => {
    document.querySelector('nav').outerHTML = `
      <div><div>
        <div><a href="/"><svg aria-label="Home"></svg></a></div>
        <div><a href="/reels/"><svg aria-label="Reels"></svg></a></div>
        <div><a href="/direct/inbox/"><svg aria-label="Messages"></svg></a></div>
        <div><a id="avatar" href="/Owner.Name/"><img width="24" height="24" alt="Owner.Name's profile picture"></a></div>
      </div>
      <aside><a href="/suggestion/"><img alt="suggestion's profile picture"></a></aside>
      <nav aria-label="Stories"><a href="/decoy/"><img alt="decoy's profile picture"></a></nav></div>`;
    document.querySelector('main').insertAdjacentHTML('afterbegin',
      `<a href="/story/"><img alt="story's profile picture"></a>`);
  });
  await assert.rejects(accountCheck(), /Cannot identify/);
  await feed.locator('#avatar').evaluate(link => link.parentElement.setAttribute('aria-label', 'Profile'));
  assert.equal(await accountCheck(), 'owner.name');
  await feed.locator('#avatar').evaluate((link) => {
    link.style.display = 'contents';
    link.firstChild.alt = '';
  });
  assert.equal(await accountCheck(), 'owner.name');
  await feed.locator('#avatar').evaluate((link) => {
    const other = link.cloneNode(true);
    other.id = 'other';
    other.href = '/other/';
    link.after(other);
  });
  await assert.rejects(accountCheck(), /multiple|more than one/i);
  await feed.locator('#avatar, #other').evaluateAll((links) => links.forEach((link) => link.remove()));
  await assert.rejects(accountCheck(), /Cannot identify/);
  // Instagram can mount the account row after the panel has opened.
  await click('connect');
  await panel.getByText('Checking account…').waitFor();
  await feed.evaluate(() => {
    document.querySelector('main').insertAdjacentHTML('afterbegin', `
      <div id="self">
        <a href="/owner/"><img alt="owner's profile picture"></a>
        <a href="/owner/">@Owner</a><div><button>Switch</button></div>
      </div>`);
  });
  await panel.locator('#start:enabled').waitFor({ timeout: 5000 });
  assert.equal(await panel.locator('#account').innerText(), '@owner');
  assert.match(await panel.locator('#controls').textContent(), /account switcher/);
  await feed.locator('#self img').evaluate((img) => { img.alt = "old_account's profile picture"; });
  await assert.rejects(accountCheck(), /multiple/i);
  await feed.locator('#self img').evaluate((img) => { img.alt = "owner's profile picture"; });
  await feed.evaluate(() => {
    document.querySelector('a[href="/reels/"]').parentElement.insertAdjacentHTML('afterend',
      `<div role="link" aria-label="Profile"><img alt="Other’s profile picture"></div>`);
  });
  await assert.rejects(accountCheck(), /multiple/i);
  await feed.locator('#self').evaluate((row) => row.remove());
  assert.equal(await accountCheck(), 'other');
  assert.match(await finish(), /account changed/);
  assert.ok(await panel.isVisible('#setup'));
  assert.deepEqual(await actions(), []);
  await feed.reload();
  await feed.evaluate(() => {
    document.querySelector('nav a').innerHTML = '<img alt="Profile">';
    const article = document.querySelector('article');
    const semantic = document.createElement('div');
    semantic.setAttribute('role', 'article');
    semantic.innerHTML = article.innerHTML;
    article.replaceWith(semantic);
    const like = semantic.querySelector('[role=button]');
    like.setAttribute('aria-label', 'Like');
    like.firstChild.removeAttribute('aria-label');
  });
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  assert.match(await panel.locator('#controls').textContent(), /1 like/);
  await feed.evaluate(() => {
    const like = document.querySelector('[role=button]');
    like.after(like.cloneNode(true));
  });
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  assert.match(await panel.locator('#readiness').innerText(), /0 of 1/);
  await feed.evaluate(() => {
    document.querySelectorAll('[role=button]').forEach((el) => el.remove());
    const author = document.querySelector('[role=article] > div a');
    author.href = '/alice/';
    author.textContent = '@alice';
    document.querySelector('[aria-label=Like]').setAttribute('width', '24');
  });
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  assert.match(await panel.locator('#readiness').innerText(), /0 of 1/);
  await feed.reload();
  await panel.locator('#start:enabled').waitFor();
  await view('rules');
  await panel.locator('#timing summary').click();
  await panel.fill('#gap', '2');
  await click('saveRules');
  await panel.locator('#run').waitFor();
  await panel.selectOption('#limit', '1');
  await panel.fill('#interests', 'Independent filmmaking, especially practical lighting tricks.');
  assert.match(await finish(), /Preview complete/);
  assert.deepEqual(await actions(), []);
  console.log('On-device preview:', await panel.locator('ol').innerText());
  for (const colorScheme of ['light', 'dark']) {
    await panel.emulateMedia({ colorScheme });
    await panel.setViewportSize({ width: 320, height: 800 });
    await screenshot(`scrollotter-narrow-${colorScheme}`);
  }
  // Hold model output constant for mutation tests, independent of OS model updates.
  await panel.evaluate((reply) => { chrome.runtime.sendNativeMessage = async (_, data) => data.probe ? { ready: true } : reply; }, decision);
  await view('run');
  await click('live');
  assert.match(await finish(), /Session complete/);
  assert.deepEqual(await actions(), ['Like', 'Follow', 'Post']);
  const [likeAt, followAt, commentAt] = await feed.evaluate(() => window.clickTimes);
  assert.ok(followAt - likeAt >= 2000 && commentAt - followAt >= 2000);
  assert.equal(await feed.locator('form').evaluate((el) => el.previousElementSibling.innerText), `owner ${decision.comment}`);
  const reset = async () => {
    await feed.reload();
    await panel.locator('#start:enabled').waitFor();
    assert.equal(await panel.isChecked('#live'), false);
  };
  await reset();
  await click('live');
  assert.match(await finish(), /Session complete/);
  assert.deepEqual(await actions(), []);
  assert.match(await panel.locator('ol').innerText(), /Previously attempted/);
  await panel.evaluate(() => chrome.storage.local.clear());
  await seed();
  await reset();
  await panel.evaluate((reply) => {
    chrome.runtime.sendNativeMessage = async (_, data) => data.probe ? { ready: true }
      : new Promise((resolve) => { window.release = () => resolve(reply); });
  }, decision);
  // A refresh cancels the pending decision and returns in preview mode.
  await click('live');
  await click('start');
  await panel.waitForFunction(() => window.release, null, { polling: 50 });
  assert.match(await panel.innerText('#status'), /AI request 1 of 5/);
  await feed.reload();
  await panel.locator('#start:enabled').waitFor();
  await panel.evaluate(() => { window.release(); delete window.release; });
  assert.equal(await panel.isChecked('#live'), false);
  assert.deepEqual(await actions(), []);
  await click('live');
  await click('start');
  await panel.waitForFunction(() => window.release, null, { polling: 50 });
  await feed.locator('nav a').evaluate((el) => { el.href = '/other/'; });
  await panel.evaluate(() => window.release());
  await panel.locator('#stop').waitFor({ state: 'hidden' });
  assert.match(await panel.locator('#status').innerText(), /account changed/);
  assert.deepEqual(await actions(), []);
  await panel.evaluate(() => { delete window.release; });
  await reset();
  await click('live');
  await click('start');
  await panel.waitForFunction(() => window.release, null, { polling: 50 });
  await click('stop');
  await panel.locator('#stop').waitFor({ state: 'hidden', timeout: 2000 });
  await panel.evaluate(() => window.release());
  assert.deepEqual(await actions(), []);
  assert.match(await panel.locator('#status').innerText(), /Stopped/);

  await panel.evaluate(() => chrome.storage.local.clear());
  await seed();
  await panel.evaluate((reply) => { chrome.runtime.sendNativeMessage = async (_, data) => data.probe ? { ready: true } : reply; }, decision);
  await reset();
  await feed.evaluate(() => {
    const article = document.querySelector('article');
    article.querySelector('[role=button]').addEventListener('click', (event) => {
      const svg = event.currentTarget.firstChild;
      setTimeout(() => svg.setAttribute('aria-label', 'Like'), 650);
    });
    const second = article.cloneNode(true);
    second.querySelector('time').parentNode.href = '/p/nextpost/';
    article.after(second);
  });
  await panel.selectOption('#limit', '3');
  assert.equal(await panel.isChecked('#live'), false);
  await click('live');
  assert.match(await finish(), /won’t be retried/);
  assert.deepEqual(await actions(), ['Like']);
  await reset();
  await panel.selectOption('#limit', '1');
  await feed.locator('textarea').fill('My own unsent draft');
  await feed.locator('header button').evaluate((el) => { el.textContent = 'Following'; });
  await click('live');
  assert.match(await finish(), /Session complete/);
  assert.deepEqual(await actions(), []);
  assert.equal(await feed.locator('textarea').inputValue(), 'My own unsent draft');

  await reset();
  await feed.evaluate(() => {
    const header = document.querySelector('header');
    header.insertAdjacentHTML('afterbegin', '<a href="/collaborator/">collaborator</a>');
  });
  await click('live');
  assert.match(await finish(), /Could not read/);
  assert.deepEqual(await actions(), []);
  await reset();
  await feed.locator('time').evaluate((time) => { time.parentNode.href = '/other/p/abc123/'; });
  await click('live');
  assert.match(await finish(), /Could not read/);
  assert.deepEqual(await actions(), []);

  await reset();
  await feed.locator('form').evaluate((form) => form.before('View all 15 comments'));
  await click('like');
  await click('follow');
  await click('live');
  assert.match(await finish(), /Session complete/);
  assert.deepEqual(await actions(), []);
  await reset();
  await feed.evaluate(() => {
    document.querySelector('form').insertAdjacentHTML('beforebegin',
      '<div><a href="/owner/">owner</a> How did you diffuse the window light? Extra text.</div>');
  });
  const checkTarget = (action) => panel.evaluate(async ({ action, decision }) => {
    const { connect } = await import('./session.js');
    const { call, owner } = await connect();
    return call(action === 'comment' ? 'verify' : 'click', {
      owner, post: { id: 'abc123', author: 'creator' }, action, comment: decision.comment, skipLikes: 0,
    });
  }, { action, decision });
  assert.deepEqual(await checkTarget('comment'), { confirmed: false });
  await feed.locator('article').evaluate((article) => article.after(article.cloneNode(true)));
  await feed.locator('article').last().locator('[role=button]').evaluate(button => button.remove());
  await assert.rejects(checkTarget('like'), /changed or disappeared/);
  assert.deepEqual(await actions(), []);
  await feed.locator('article').last().evaluate((article) => article.remove());
  await feed.locator('main').evaluate((main) => { main.style.marginTop = '2000px'; });
  await assert.rejects(checkTarget('like'), /out of view/);
  assert.deepEqual(await actions(), []);

  await reset();
  await panel.selectOption('#limit', '3');
  await click('like');
  await click('comment');
  await feed.evaluate(() => {
    const first = document.querySelector('article');
    for (let i = 1; i <= 4; i++) {
      const article = first.cloneNode(true);
      article.querySelector('time').parentNode.href = `/p/post${i}/`;
      document.querySelector('main').append(article);
    }
  });
  await click('live');
  assert.match(await finish(), /Checked 3 posts/);
  // The earlier uncertain like still counts as attempted. Only posts 1 and 2 qualify.
  assert.deepEqual(await actions(), ['Like', 'Like']);
  assert.deepEqual(await feed.locator('article [role=button] svg').evaluateAll(
    (icons) => icons.map((icon) => icon.getAttribute('aria-label'))
  ), ['Like', 'Unlike', 'Unlike', 'Like', 'Like']);

  await panel.evaluate(() => chrome.storage.local.clear());
  await seed();
  await reset();
  await view('rules');
  await panel.fill('#includeAuthors', '@CREATOR');
  await panel.fill('#excludeWords', '#ad');
  await feed.locator('article > div').last().evaluate((el) => el.append('x'.repeat(1000), ' #ad'));
  await panel.locator('#timing summary').click();
  await panel.fill('#gap', '2');
  await panel.locator('#daily summary').click();
  await panel.fill('#saveCap', '1');
  await click('saveRules');
  await panel.locator('#run').waitFor();
  await panel.selectOption('#limit', '1');
  await click('save');
  await panel.evaluate((reply) => {
    window.modelCalls = 0;
    chrome.runtime.sendNativeMessage = async (_, data) => {
      if (data.probe) return { ready: true };
      window.modelCalls++;
      return reply;
    };
  }, decision);
  assert.match(await finish(), /Preview complete/);
  assert.match(await panel.locator('#activity').innerText(), /Excluded phrase/);
  assert.equal(await panel.evaluate(() => window.modelCalls), 0);
  await view('rules');
  await panel.fill('#excludeWords', 'advertisement');
  if (process.env.SCREENSHOTS) await panel.screenshot({ path: join(process.env.SCREENSHOTS, 'scrollotter-filters.png'), fullPage: true });
  await click('saveRules');
  await panel.locator('#run').waitFor();
  assert.match(await finish(), /Preview complete/);
  await feed.locator('article > div').last().evaluate((el) => el.append(' Different caption suffix.'));
  assert.match(await finish('selected'), /Session complete/);
  assert.match(await panel.locator('#activity').innerText(), /changed or no longer loaded/);
  assert.deepEqual(await actions(), []);
  await reset();
  assert.match(await finish(), /Preview complete/);
  await panel.locator('#activity [value="like"]').uncheck();
  await panel.locator('#activity [value="follow"]').uncheck();
  const draft = panel.locator('#activity textarea');
  await draft.fill('https://example.com');
  assert.match(await finish('selected'), /without links/);
  const edited = 'How far was that window from the subject?';
  await draft.fill(edited);
  await panel.locator('.inspect').click();
  await panel.getByText('Showing @creator in the feed.').waitFor();
  assert.equal(await draft.inputValue(), edited);
  assert.equal(await panel.evaluate(() => window.modelCalls), 2);
  // A fresh start that fails before dispatch must not replace the previous edit.
  await view('run');
  await panel.evaluate(() => { chrome.runtime.sendNativeMessage = async () => { throw Error('Host unavailable'); }; });
  assert.match(await finish(), /Desktop AI unavailable/);
  await panel.evaluate(() => {
    const read = chrome.storage.session.get.bind(chrome.storage.session);
    chrome.storage.session.get = async (...args) => {
      const snapshot = await read(...args);
      if (args[0] !== null) return snapshot;
      await new Promise((resolve) => { window.completeRead = resolve; });
      return snapshot;
    };
  });
  await click('connect');
  await panel.waitForFunction(() => window.completeRead, null, { polling: 50 });
  await panel.bringToFront();
  await panel.getByText('Not connected', { exact: true }).waitFor();
  await panel.evaluate(() => window.completeRead());
  assert.equal(await panel.locator('#activity textarea').count(), 0);
  await screenshot('disconnected');
  await panel.reload();
  await panel.locator('#openFeed').waitFor();
  await click('openFeed');
  await panel.getByText(/Review restored/).waitFor();
  await panel.getByText('Allow desktop access to check the helper on this computer.').waitFor();
  await panel.evaluate(() => { window.allowPermission = true; });
  await click('setupProvider');
  await panel.getByText('Apple Intelligence is ready.').waitFor();
  assert.equal(context.pages().length, 2);
  assert.deepEqual(await actions(), []);
  assert.equal(await panel.isChecked('#live'), false);
  await view('results');
  assert.equal(await draft.inputValue(), edited);
  assert.equal(await panel.locator('#activity input:checked').count(), 2);
  await click('none');
  assert.ok(await panel.isDisabled('#selected'));
  await click('all');
  assert.equal(await panel.locator('#activity input:checked').count(), 4);
  await panel.locator('#activity [value="like"]').uncheck();
  await panel.locator('#activity [value="follow"]').uncheck();
  await panel.evaluate((reply) => {
    window.modelCalls = 0;
    chrome.runtime.sendNativeMessage = async (_, data) => {
      if (data.probe) return { ready: true };
      window.modelCalls++;
      return reply;
    };
  }, decision);
  await click('selected');
  await feed.waitForFunction(() => window.actions.includes('Save'));
  await click('pause');
  await panel.getByText('Paused. Resume to continue this session.').waitFor();
  assert.deepEqual(await actions(), ['Save']);
  await click('pause');
  await panel.locator('#stop').waitFor({ state: 'hidden' });
  assert.deepEqual(await actions(), ['Save', 'Post']);
  assert.equal(await panel.evaluate(() => window.modelCalls), 0);
  assert.equal(await feed.locator('form').evaluate((el) => el.previousElementSibling.innerText), `owner ${edited}`);
  await view('history');
  await panel.getByText('2 attempts · 2 observed on screen').waitFor();
  await panel.selectOption('#filter', 'comment');
  assert.equal(await panel.locator('#log li').count(), 1);
  await panel.fill('#findActivity', 'nobody');
  assert.equal(await panel.locator('#log li').count(), 0);
  await panel.fill('#findActivity', 'creator');
  await panel.selectOption('#period', '1');
  assert.equal(await panel.locator('#log li').count(), 1);
  if (process.env.SCREENSHOTS) await panel.screenshot({ path: join(process.env.SCREENSHOTS, 'history.png'), fullPage: true });
  assert.match(await download('export', 'owner-activity.csv'), /How far was that window/);
  await reset();
  await feed.locator('time').evaluate((time) => { time.parentNode.href = '/p/another/'; });
  await view('rules');
  await panel.locator('#timing summary').click();
  await panel.fill('#gap', '120');
  await click('saveRules');
  await panel.locator('#run').waitFor();
  await click('like');
  await click('follow');
  await click('comment');
  assert.match(await finish(), /Preview complete/);
  assert.match(await panel.locator('#activity').innerText(), /Daily save limit/);
  await view('run');
  await click('like');
  await click('live');
  await click('start');
  await panel.getByText(/Next action in/).waitFor();
  await click('stop');
  await panel.locator('#stop').waitFor({ state: 'hidden', timeout: 2000 });
  assert.deepEqual(await actions(), []);
  await feed.locator('nav a').evaluate((link) => { link.href = '/second/'; });
  await seed('second');
  await click('connect');
  await panel.getByText('@second').waitFor();
  assert.equal(await panel.locator('#includeAuthors').inputValue(), '');
  await view('history');
  await panel.getByText('0 attempts · 0 observed on screen').waitFor();
  await view('run');
  await feed.evaluate(() => {
    const first = document.querySelector('article');
    for (const id of ['ignored', 'last']) {
      const copy = first.cloneNode(true);
      copy.querySelector('time').parentNode.href = `/p/${id}/`;
      if (id === 'ignored') copy.querySelector('img').alt = 'Irrelevant';
      first.parentNode.append(copy);
    }
  });
  await panel.evaluate((reply) => {
    chrome.runtime.sendNativeMessage = async (_, data) => data.probe ? { ready: true }
      : data.description === 'Irrelevant' ? { ...reply, like: false, reason: 'Off topic' } : reply;
  }, decision);
  await panel.selectOption('#limit', '3');
  await view('rules');
  await panel.fill('#excludeWords', 'irrelevant');
  await panel.locator('#timing summary').click();
  await panel.fill('#aiLimit', '0');
  await view('run');
  assert.match(await finish(), /0 AI requests/);
  assert.equal(await panel.innerText('#skipSummary'), '3 posts skipped');
  assert.deepEqual(await panel.locator('#skipReasons > *').allTextContents(),
    ['Session AI request limit reached', '2', 'Excluded phrase', '1']);
  await view('rules');
  await panel.fill('#excludeWords', '');
  await panel.fill('#aiLimit', '5');
  await view('run');
  assert.match(await panel.innerText('#budget'), /Up to 3 AI requests/);
  assert.match(await finish(), /Preview complete/);
  assert.equal(await panel.locator('#activity li:visible').count(), 2);
  assert.equal(await panel.innerText('#skipSummary'), '1 post skipped');
  assert.equal(await panel.isHidden('#skipReasons'), true);
  await click('skipSummary');
  assert.equal(await panel.innerText('#skipReasons dt'), 'AI found no match');
  assert.equal(await panel.innerText('#skipReasons dd'), '1');
  await screenshot('mixed-results');
  await click('matchesOnly');
  assert.equal(await panel.locator('#activity li:visible').count(), 3);
  await panel.getByText('Off topic').waitFor();
  assert.deepEqual(await actions(), []);
  await click('connect');
  await panel.getByText(/Review restored/).waitFor();
  await view('results');
  assert.ok(await panel.isHidden('#skips'));
  assert.equal(await panel.locator('#activity li').count(), 2);
  assert.equal(await panel.innerText('#matches'), '2 matches restored');
  await click('discard');
  await panel.getByText('Review discarded.').waitFor();
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  assert.equal(await panel.locator('#reviewCount').textContent(), '');

  // Instagram can switch pages and accounts without loading a new document.
  await feed.evaluate(() => history.pushState({}, '', '/second/'));
  await panel.locator('#cleanup').waitFor();
  assert.equal(await panel.locator('#account').innerText(), '@second');
  await feed.evaluate(() => {
    document.querySelector('nav a').href = '/owner/';
    history.pushState({}, '', '/');
  });
  await panel.locator('#feedOptions').waitFor();
  assert.equal(await panel.locator('#account').innerText(), '@owner');
  assert.equal(await panel.inputValue('#includeAuthors'), '@CREATOR');
  assert.equal(await panel.isChecked('#live'), false);
  await reset();
  for (const command of ['draft', 'click']) {
    await assert.rejects(panel.evaluate(async command => {
      const { connect } = await import('./session.js');
      const { call, owner } = await connect();
      const { post } = await call('next', { owner, seen: [] });
      return call(command, {
        owner, post, action: command === 'draft' ? 'comment' : 'like', comment: 'How did you light this?',
        skipLikes: 0, expires: Date.now() - 1,
      });
    }, command), /Review expired/);
  }
  assert.deepEqual(await actions(), []);
  assert.equal(await feed.locator('textarea').inputValue(), '');
  await panel.evaluate(() => {
    window.calls = [];
    chrome.runtime.sendNativeMessage = async (_, data) => {
      if (data.probe) return data.provider === 'claude' ? { error: 'Sign in to Claude Code.' } : { ready: true };
      window.calls.push(data.provider);
      return { provider: 'codex', decision: { reason: 'Lighting', like: true, follow: false, comment: '' } };
    };
  });
  await panel.selectOption('#provider', 'claude');
  await panel.getByText('Sign in to Claude Code.').waitFor();
  await panel.selectOption('#provider', 'codex');
  await panel.getByText('Signed in on this computer').waitFor();
  await panel.selectOption('#limit', '1');
  await view('rules');
  await panel.fill('#includeAuthors', 'creator');
  await panel.fill('#skipLikes', '1200');
  await panel.locator('#timing summary').click();
  await panel.fill('#extra', '4');
  await panel.fill('#gap', '2');
  assert.match(await panel.locator('#range').innerText(), /2 to 6/);
  await click('saveRules');
  await panel.locator('#run').waitFor();
  await feed.evaluate(() => {
    window.originalCountArticle = document.querySelector('article');
    const article = window.originalCountArticle.cloneNode(true);
    window.originalCountArticle.replaceWith(article);
    const heart = article.querySelector('[role=button]');
    const save = heart.nextElementSibling;
    const row = document.createElement('div');
    row.id = 'count-row';
    heart.replaceWith(row);
    save.remove();
  });
  const readInlineCount = async (heart, expected, extra = '') => {
    await feed.evaluate(({ heart, extra }) => {
      document.querySelector('#count-row').innerHTML = `${heart}
        <button><svg aria-label="Comment" width="24" height="24"></svg></button><span>13</span>
        <button><svg aria-label="Share" width="24" height="24"></svg></button><span>34</span>
        <button><svg aria-label="Save" width="24" height="24"></svg></button>${extra}`;
    }, { heart, extra });
    const likes = await panel.evaluate(async () => {
      const { connect } = await import('./session.js');
      const { call, owner } = await connect();
      return (await call('next', { owner, seen: [] })).post.likes;
    });
    assert.equal(likes, expected, heart);
  };
  const glyph = '<svg aria-label="Like" width="24" height="24"></svg>';
  await readInlineCount(`<div><button>${glyph}</button><span>318</span></div>`, 318);
  await panel.selectOption('#provider', 'rules');
  await panel.check('#like');
  assert.match(await finish(), /Preview complete/);
  assert.match(await panel.locator('#activity').innerText(), /Preview: like.*318 likes/);
  assert.deepEqual(await actions(), []);
  await view('run');
  await panel.selectOption('#provider', 'codex');
  await readInlineCount(`<div><button>${glyph}</button><span>318</span><span>319</span></div>`, null);
  await readInlineCount(`<div><button>${glyph}<span>318</span></button><span>319</span></div>`, null);
  await readInlineCount(`<button>${glyph}318</button><div><span>319</span><button aria-label="Comment"></button></div>`, null);
  await readInlineCount(`<button>${glyph}318</button><div><span aria-label="319"></span><button aria-label="Comment"></button></div>`, null);
  await readInlineCount(`<button>${glyph}<span style="opacity:0">318</span></button>`, null);
  await readInlineCount(`<div><button>${glyph}</button>318</div>`, 318);
  await readInlineCount(`<button>${glyph}<span>1,200</span></button>`, 1200);
  await readInlineCount(`<button>${glyph}<span>1 234</span></button>`, 1234);
  await readInlineCount(`<div><button>${glyph}</button><button aria-label="318 likes">318</button></div>`, 318);
  await readInlineCount(`<div><button>${glyph}</button><span aria-label="319 likes">318</span></div>`, null);
  await readInlineCount(`<div><button>${glyph}</button><span hidden>318</span></div>`, null);
  await readInlineCount(`<div><button>${glyph}</button><span>1.1K</span></div>`, null);
  await readInlineCount(`<div><button>${glyph}</button><span>318 others</span></div>`, null);
  await readInlineCount(`<button>${glyph}</button>`, null, '<span>318 views</span>');
  await readInlineCount(`<div><button>${glyph}</button><span>318</span></div>`, null, '<span>319 likes</span>');
  await readInlineCount(`<div><button>${glyph}</button><span>318</span></div>`, null, '<span>1.1K likes</span>');
  await readInlineCount(`<div><button>${glyph}</button><span>318</span></div>`, null, '<span hidden>318 likes</span>');
  await readInlineCount(`<div><button>${glyph}</button><span>1,100</span></div>`, 1100);
  await panel.evaluate(async () => {
    const { connect } = await import('./session.js');
    window.countSession = await connect();
    window.countPost = (await window.countSession.call('next', { owner: window.countSession.owner, seen: [] })).post;
  });
  await feed.locator('#count-row span').first().evaluate(el => { el.textContent = '1,201'; });
  await assert.rejects(panel.evaluate(async () => {
    const { call, owner } = window.countSession;
    return call('click', { owner, post: window.countPost, action: 'like', comment: '', skipLikes: 1200 });
  }), /like count changed or is hidden/);
  await feed.evaluate(() => document.querySelector('article').replaceWith(window.originalCountArticle));
  await feed.locator('[role=button]').evaluate((el) => el.insertAdjacentHTML('afterend', '<span id="likes">1,200 likes</span>'));
  assert.match(await finish(), /Preview complete/);
  assert.match(await panel.locator('#activity').innerText(), /like threshold/);
  await view('run');
  await feed.locator('#likes').evaluate((el) => { el.textContent = '1.1K likes'; });
  await finish();
  assert.match(await panel.locator('#activity').innerText(), /Exact like count unavailable/);
  assert.deepEqual(await panel.evaluate(() => window.calls), []);
  await view('run');
  await feed.locator('#likes').evaluate((el) => { el.textContent = '1,100 likes'; });
  await panel.selectOption('#provider', 'rules');
  await panel.check('#like');
  await finish();
  assert.match(await panel.locator('#activity').innerText(), /Matched your audience rules/);
  assert.deepEqual(await panel.evaluate(() => window.calls), []);
  await feed.locator('#likes').evaluate((el) => { el.textContent = '1,201 likes'; });
  await finish('selected');
  assert.deepEqual(await actions(), []);
  await click('connect');
  await panel.locator('#start:enabled').waitFor();
  assert.equal(await panel.inputValue('#provider'), 'rules');
  await screenshot('rules-only');
  await panel.selectOption('#provider', 'codex');
  await feed.locator('#likes').evaluate((el) => { el.textContent = '100 likes'; });
  await finish();
  assert.deepEqual(await panel.evaluate(() => window.calls), ['codex']);
  await view('run');
  await panel.evaluate(() => chrome.storage.local.clear());
  const profilePage = `
    <nav><a href="/owner/">Profile</a></nav>
    <main><header><a href="/accounts/edit/">Edit profile</a>
    <a href="/owner/followers/" aria-controls="followers-list">2 followers</a><a href="/owner/following/" aria-controls="following-list">2 following</a></header></main>
    <script>
      window.actions = [];
      const users = { followers: ['mutual', 'fan'], following: ['mutual', 'outgoing'] };
      document.querySelectorAll('header a[href^="/owner/"]').forEach((a) => a.onclick = (event) => {
        event.preventDefault();
        const kind = a.pathname.split('/')[2];
        if (window.lazyLists) history.pushState({}, '', a.pathname);
        const modal = document.createElement('div');
        modal.setAttribute('role','dialog');
        modal.id = kind + '-list';
        modal.innerHTML = '<h2>' + kind + '</h2><button aria-label="Close">Close</button>';
        modal.querySelector('button').onclick = () => {
          if (!window.lazyLists) return modal.remove();
          window.closeCount = (window.closeCount || 0) + 1;
          // Both event orders occur: the route or the closing animation can finish first.
          const back = () => history.pushState({}, '', '/owner/');
          if (kind === 'followers') {
            back();
            setTimeout(() => modal.remove(), 750);
          } else {
            modal.remove();
            setTimeout(back, 750);
          }
        };
        const people = document.createElement('section');
        modal.append(people);
        for (const name of users[kind]) {
          const row = document.createElement('div');
          row.innerHTML = '<a href="/' + name + '/">' + name + '</a><button>' +
            (users.following.includes(name) ? 'Following' : 'Follow Back') + '</button>';
          const button = row.querySelector('button');
          button.onclick = () => {
            if (button.textContent === 'Follow Back') {
              actions.push('follow:' + name);
              button.textContent = 'Following';
            } else {
              const ask = document.createElement('div');
              ask.setAttribute('role','dialog');
              ask.innerHTML = '<p>Unfollow @' + (window.wrong || name) + '?</p><button>Unfollow</button>';
              ask.querySelector('button').onclick = () => {
                actions.push('unfollow:' + name);
                button.textContent = 'Follow';
                ask.remove();
              };
              if (window.slowPrompt) {
                window.promptCount = (window.promptCount || 0) + 1;
                const shell = document.createElement('div');
                shell.setAttribute('role','dialog');
                setTimeout(() => document.body.append(shell), 200);
                setTimeout(() => {
                  shell.setAttribute('aria-busy','true');
                  shell.textContent = 'Loading...';
                }, 600);
                setTimeout(() => {
                  shell.replaceChildren(ask.querySelector('p').cloneNode(true));
                  shell.insertAdjacentHTML('beforeend', '<button>Cancel</button>');
                }, 1000);
                setTimeout(() => shell.replaceWith(ask), 1500);
              } else document.body.append(ask);
            }
          };
          people.append(row);
        }
        if (window.lazyLists) {
          modal.prepend(modal.querySelector('button'));
          people.style.cssText = 'height:48px;overflow-y:auto';
          people.firstElementChild.style.height = '100px';
          const last = people.lastElementChild;
          last.remove();
          people.onscroll = () => {
            people.onscroll = null;
            people.append(last);
          };
        }
        document.body.append(modal);
      });
    </script>`;
  let profileGate;
  await context.route('https://www.instagram.com/owner/', async route => {
    await profileGate;
    await route.fulfill({ contentType: 'text/html', body: profilePage });
  });
  await click('openProfile');
  await feed.waitForURL('https://www.instagram.com/owner/');
  await panel.locator('#cleanup').waitFor();
  assert.equal(await panel.locator('#start').isEnabled(), true);
  assert.match(await panel.locator('#totals').innerText(), /2 followers · 2 following/);
  const slowProfileReload = async () => {
    const release = Promise.withResolvers();
    profileGate = release.promise;
    const loading = feed.reload();
    try {
      await panel.getByText('Not connected', { exact: true }).waitFor({ timeout: 5000 });
      await panel.waitForFunction(() => document.getElementById('stop').hidden, null, { timeout: 2000 });
      assert.equal(await panel.locator('#start').isDisabled(), true);
    } finally {
      release.resolve();
      profileGate = undefined;
      await loading;
    }
    await panel.locator('#cleanup').waitFor();
  };
  // Reload must stop cleanup even while the old document is still displayed.
  await click('start');
  await feed.locator('[role=dialog]').waitFor();
  await click('pause');
  await slowProfileReload();
  assert.equal(await panel.locator('#people input').count(), 0);
  // An old attachment completing after the new page cannot publish stale settings.
  await panel.evaluate(() => {
    const read = chrome.storage.local.get.bind(chrome.storage.local);
    chrome.storage.local.get = async () => {
      chrome.storage.local.get = read;
      await new Promise(resolve => { window.completeSettings = resolve; });
      return { 'settings:owner': { limit: 3 } };
    };
  });
  await click('connect');
  await panel.waitForFunction(() => window.completeSettings, null, { polling: 50 });
  await slowProfileReload();
  await panel.evaluate(() => window.completeSettings());
  assert.equal(await panel.inputValue('#limit'), '20');
  await panel.evaluate(async () => {
    const { call, owner } = await (await import('./session.js')).connect();
    const args = { owner, kind: 'followers' };
    await call('open', args);
    window.tryClose = () => call('close', args);
  });
  await feed.locator('[aria-label=Close]').evaluate(el => { el.textContent = 'Follow'; });
  await assert.rejects(panel.evaluate(() => window.tryClose()), /Cannot close/);
  await feed.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div role="dialog">Unexpected prompt</div>'));
  await assert.rejects(panel.evaluate(() => window.tryClose()), /Unexpected Instagram dialog/);
  assert.equal(await feed.locator('[role=dialog]').count(), 2);
  await feed.locator('[role=dialog]').evaluateAll(dialogs => dialogs.forEach(el => el.remove()));
  await panel.evaluate(() => { delete window.tryClose; });
  await feed.locator('main a[aria-controls]').evaluateAll(links => links.forEach(link => link.removeAttribute('aria-controls')));
  assert.match(await finish(), /Cannot verify that the followers list belongs to @owner/);
  assert.equal(await panel.locator('#people input').count(), 0);
  await feed.locator('[role=dialog]').evaluate(el => el.remove());
  await feed.evaluate(() => {
    document.querySelector('nav').remove();
    document.documentElement.lang = 'es';
    document.querySelector('a[href="/accounts/edit/"]').textContent = 'Editar perfil';
    document.querySelector('a[href="/owner/followers/"]').textContent = '2 seguidores';
    document.querySelector('a[href="/owner/following/"]').textContent = '2 seguidos';
  });
  assert.equal(await accountCheck(), 'owner');
  // A verified profile can put both statistics outside a header, without Edit.
  await feed.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<nav><a href="/owner/">Profile</a></nav>');
    const header = document.querySelector('main header');
    const stats = document.createElement('section');
    stats.append(...header.querySelectorAll('a[href^="/owner/"]'));
    header.replaceWith(stats);
    stats.firstElementChild.innerHTML = '<span>1.2K</span> seguidores';
    stats.lastElementChild.innerHTML = '<span>2</span><span> seguidos</span>';
    window.lazyLists = true;
  });
  await click('connect');
  await panel.getByText('@owner', { exact: true }).waitFor();
  assert.equal(await panel.locator('#start').isEnabled(), true);
  assert.match(await panel.locator('#totals').innerText(), /exact followers total/);
  await click('start');
  await panel.getByText('Checking both profile totals…').waitFor();
  await viewer('12345', 'owner');
  await feed.evaluate(() => {
    document.querySelector('nav').remove();
    document.querySelector('main a').innerHTML = '<span>2</span><span> seguidores</span>';
  });
  await panel.locator('#stop').waitFor({ state: 'hidden' });
  assert.match(await panel.locator('#totals').innerText(), /Comparison only/);
  assert.match(await panel.locator('#status').innerText(), /Comparison complete.*read-only/);
  assert.equal(await feed.evaluate(() => window.closeCount), 2);
  assert.equal(new URL(feed.url()).pathname, '/owner/');
  assert.equal(await panel.locator('#people').innerText(), '@outgoing');
  assert.equal(await panel.locator('#apply').isHidden(), true);
  assert.equal(await panel.locator('#people input').count(), 0);
  assert.deepEqual(await actions(), []);
  const profileCounts = () => panel.evaluate(async () => (await (await import('./session.js')).connect()).counts);
  await feed.evaluate(() => {
    window.lazyLists = false;
    document.querySelector('main a span').title = '3';
  });
  assert.equal(await profileCounts(), null);
  await feed.evaluate(() => {
    document.querySelector('main a').innerHTML = '<span title="3">1.2K</span> followers';
  });
  assert.equal(await profileCounts(), null);
  await feed.locator('main a span').first().evaluate(el => { el.title = '1,234'; });
  assert.deepEqual(await profileCounts(), { followers: 1234, following: 2 });
  await feed.evaluate(() => {
    const link = document.querySelector('main a');
    const item = document.createElement('li');
    link.replaceWith(item);
    link.textContent = 'followers';
    item.append('2 ', link);
  });
  assert.deepEqual(await profileCounts(), { followers: 2, following: 2 });
  await feed.evaluate(() => {
    for (const a of document.querySelectorAll('main a')) {
      const el = document.createElement('div');
      el.setAttribute('role', 'button');
      el.setAttribute('aria-controls', a.pathname.split('/')[2] + '-list');
      el.innerHTML = '<span>2</span><span>' + a.pathname.split('/')[2] + '</span>';
      el.onclick = a.onclick;
      (a.closest('li') || a).replaceWith(el);
    }
    document.querySelector('main section').insertAdjacentHTML('afterbegin', '<h2>@suggested</h2>');
  });
  assert.equal(await profileCounts(), null);
  await feed.locator('main h2').evaluate(el => { el.textContent = '@owner'; });
  assert.deepEqual(await profileCounts(), { followers: 2, following: 2 });
  assert.match(await finish(), /Comparison complete/);
  await feed.locator('[aria-controls="following-list"]').evaluate(el => { el.setAttribute('aria-controls', 'other'); });
  assert.match(await finish(), /Cannot verify that the following list belongs to @owner/);
  assert.equal(await panel.locator('#people input').count(), 0);
  await feed.evaluate(() => {
    document.querySelector('[role=dialog]').remove();
    document.querySelector('[aria-controls=other]').setAttribute('aria-controls', 'following-list');
  });
  await feed.evaluate(() => document.body.insertAdjacentHTML('afterbegin',
    '<nav><a href="/">Inicio</a><a href="/explore/">Explorar</a><a href="/owner/">Perfil</a></nav>'));
  assert.deepEqual(await panel.evaluate(async () => {
    const { connect } = await import('./session.js');
    const { owner, counts, call } = await connect();
    const args = { owner, ...counts, kind: 'following', author: 'outgoing', action: 'unfollow', expires: Date.now() + 30000 };
    await call('open', { owner, kind: args.kind });
    await call('click', args);
    window.tryAction = () => call('confirm', args);
    return { owner, counts };
  }), { owner: 'owner', counts: { followers: 2, following: 2 } });
  const prompt = feed.locator('[role=dialog]').last();
  await prompt.evaluate(el => { el.ariaLabel = 'Unfollow @another'; });
  await assert.rejects(panel.evaluate(() => window.tryAction()), /Cannot verify the unfollow prompt/);
  await prompt.evaluate(el => {
    el.removeAttribute('aria-label');
    el.querySelector('button').ariaLabel = 'Cancel';
  });
  await assert.rejects(panel.evaluate(() => window.tryAction()), /Cannot verify the unfollow prompt/);
  await prompt.locator('button').evaluate(el => el.removeAttribute('aria-label'));
  assert.deepEqual(await actions(), []);
  await feed.locator('nav').evaluate(nav => { nav.hidden = true; });
  await blockedAction();
  await feed.locator('nav').evaluate(nav => {
    nav.hidden = false;
    nav.lastElementChild.href = '/other/';
  });
  await blockedAction();
  await panel.evaluate(() => { delete window.tryAction; });
  await feed.locator('nav, [role=dialog]').evaluateAll(elements => elements.forEach(el => el.remove()));
  await feed.locator('script[data-sjs]').evaluate((script) => {
    const data = JSON.parse(script.textContent);
    data.require[0][3][0].__bbox.define[0][2].data.username = 'other';
    script.textContent = JSON.stringify(data);
  });
  await assert.rejects(accountCheck(), /disagree|multiple|conflict/i);
  await reset();
  await panel.locator('#cleanup').waitFor();
  await view('rules');
  await panel.locator('#timing summary').click();
  await panel.fill('#gap', '2');
  await click('saveRules');
  await panel.locator('#cleanup').waitFor();
  await feed.evaluate(() => { users.followers.push('extra'); });
  assert.match(await finish(), /totals do not match/);
  assert.deepEqual(await actions(), []);
  await reset();
  await panel.locator('#cleanup').waitFor();
  // The target can become a mutual follow while the confirmation is open.
  await feed.evaluate(() => document.addEventListener('click', event => {
    if (event.target.textContent === 'Following') event.target.parentElement.append('Follows you');
  }));
  await assert.rejects(panel.evaluate(async () => {
    const { connect } = await import('./session.js');
    const { call, owner, counts } = await connect();
    const args = { owner, ...counts, kind: 'following', author: 'outgoing', action: 'unfollow', expires: Date.now() + 30000 };
    await call('open', { owner, kind: args.kind });
    await call('click', args);
    await call('confirm', args);
  }), /now follows you/);
  assert.deepEqual(await actions(), []);
  await reset();
  await panel.locator('#cleanup').waitFor();
  assert.match(await finish(), /Comparison complete/);
  assert.equal(await panel.locator('#people').innerText(), '@outgoing');
  assert.ok(await panel.isDisabled('#apply'));
  await click('chooseAll');
  await panel.fill('#findPerson', 'nobody');
  assert.ok(await panel.isDisabled('#apply'));
  await panel.fill('#findPerson', 'outgoing');
  assert.ok(await panel.isDisabled('#apply'));
  await click('chooseAll');
  // The count stays the same while one follower changes during the live recheck.
  await feed.evaluate(() => document.querySelector('a[href="/owner/following/"]').addEventListener('click', () => {
    users.followers[1] = 'outgoing';
  }, { once: true }));
  assert.match(await finish('apply'), /Relationships changed/);
  assert.deepEqual(await actions(), []);
  await reset();
  await panel.locator('#cleanup').waitFor();
  await finish();
  await panel.selectOption('#group', 'mutual');
  assert.equal(await panel.locator('#people').innerText(), '@mutual');
  assert.ok(await panel.isHidden('#apply'));
  await panel.selectOption('#group', 'follow');
  assert.equal(await panel.locator('#people').innerText(), '@fan');
  await click('chooseAll');
  await screenshot('cleanup');
  assert.match(await finish('apply'), /Completed 1/);
  assert.deepEqual(await actions(), ['follow:fan']);
  await finish();
  await panel.selectOption('#group', 'unfollow');
  await click('chooseAll');
  await feed.evaluate(() => { window.slowPrompt = true; });
  assert.match(await finish('apply'), /Completed 1/);
  assert.equal(await feed.evaluate(() => window.promptCount), 1);
  assert.deepEqual(await actions(), ['follow:fan', 'unfollow:outgoing']);
  await view('history');
  await panel.getByText('2 attempts · 2 observed on screen').waitFor();
  await view('run');
  await feed.evaluate(() => { users.following[1] = 'different'; window.wrong = 'unsafe'; });
  await finish();
  await click('chooseAll');
  assert.match(await finish('apply'), /Cannot verify the unfollow prompt/);
  assert.deepEqual(await actions(), ['follow:fan', 'unfollow:outgoing']);
  assert.deepEqual(await panel.evaluate(() => window.calls), ['codex']);
  // An account warning outranks an open relationship dialog. Never dismiss either one.
  await feed.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<div role="alertdialog">We suspect automated behavior on your account.<button>OK</button></div>'));
  await assert.rejects(accountCheck(), /account restriction or security warning/);
  assert.deepEqual(await actions(), ['follow:fan', 'unfollow:outgoing']);
  assert.equal(await feed.locator('[role=alertdialog]').count(), 1);
  await reset();
  await panel.locator('#hold').waitFor();
  assert.match(await finish(), /Comparison complete.*read-only/);
  assert.equal(await panel.locator('#people input').count(), 0);
  assert.ok(await panel.isHidden('#apply'));
  await click('recheck');
  await panel.locator('#hold').waitFor({ state: 'hidden' });
  assert.deepEqual(await actions(), []);
  await view('rules');
  await panel.locator('#daily summary').click();
  await panel.fill('#totalCap', '3');
  assert.match(await panel.innerText('#ruleAllowance'), /0 of 3 left/);
  await click('saveRules');
  await panel.locator('#cleanup').waitFor();
  assert.match(await finish(), /Comparison complete/);
  assert.match(await panel.innerText('#groupInfo'), /0 left/);
  await click('chooseAll');
  assert.ok(await panel.isDisabled('#apply'));
  await view('rules');
  await panel.fill('#totalCap', '20');
  await click('saveRules');
  await panel.locator('#cleanup').waitFor();
  await click('openProfile');
  await feed.waitForURL('https://www.instagram.com/');
  await panel.locator('#feedOptions').waitFor();
  assert.equal(await panel.locator('#account').innerText(), '@owner');
  const switchOwner = async name => {
    await feed.locator('nav a').evaluate((link, name) => { link.href = `/${name}/`; }, name);
    await click('connect');
    await panel.getByText(`@${name}`, { exact: true }).waitFor();
  };
  await switchOwner('guard');
  await feed.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div role="alert" hidden>Action Blocked</div>');
    document.querySelector('article').insertAdjacentHTML('beforeend',
      '<p aria-live="polite">We restrict certain activity to protect our community.</p>');
    document.body.insertAdjacentHTML('beforeend', '<ul aria-live="polite"><li>Action Blocked</li></ul>');
    document.querySelector('article [role=button]').addEventListener('click', () => {
      document.body.insertAdjacentHTML('beforeend', `<ul id="warning"><li><div aria-live="polite"><h2>Try again later</h2>
        <p>We restrict <span>certain activity</span> to protect our community.</p><a href="/accounts/help/">Help</a><button>OK</button></div></li></ul>`);
    });
  });
  await panel.fill('#includeWords', 'window');
  await panel.selectOption('#limit', '1');
  await click('save');
  await view('rules');
  await panel.locator('#daily summary').click();
  await panel.fill('#totalCap', '1');
  assert.match(await panel.innerText('#ruleAllowance'), /1 of 1 left/);
  await screenshot('action-limits');
  await view('run');
  assert.match(await finish(), /Preview complete/);
  assert.deepEqual(await panel.locator('#activity input').evaluateAll(boxes => boxes.map(box => box.value)), ['like']);
  assert.match(await panel.innerText('#activity'), /24-hour action limit/);
  // Show in feed must also report a hold, even outside a running session.
  await feed.evaluate(() => document.body.insertAdjacentHTML('beforeend',
    '<div id="security" role="status">Your account has been restricted.</div>'));
  await panel.locator('.inspect').click();
  await panel.locator('#hold').waitFor();
  assert.ok(await panel.isDisabled('#selected'));
  assert.deepEqual(await actions(), []);
  await feed.locator('#security').evaluate(el => el.remove());
  await click('recheck');
  await panel.locator('#hold').waitFor({ state: 'hidden' });
  await view('results');
  assert.ok(await panel.isEnabled('#selected'));
  assert.match(await finish('selected'), /account restriction or security warning/);
  assert.deepEqual(await actions(), ['Like']);
  assert.ok(await panel.isDisabled('#live'));
  assert.ok(await panel.isVisible('#hold'));
  const hold = () => panel.evaluate(async () => (await chrome.storage.local.get('hold:guard'))['hold:guard']);
  const firstWarning = await hold();
  assert.equal(typeof firstWarning, 'string');
  await click('recheck');
  await panel.locator('#recheck:enabled').waitFor();
  assert.ok(await hold());
  assert.notEqual(await hold(), firstWarning);
  assert.ok(await feed.isVisible('#warning'));
  await view('history');
  await panel.getByText('1 attempt · 0 observed on screen').waitFor();
  assert.match(await panel.innerText('#allowance'), /0 of 1 left/);
  await feed.locator('#warning').evaluate(el => el.remove());
  await switchOwner('owner');
  assert.ok(await panel.isHidden('#hold'));
  assert.ok(await panel.isEnabled('#live'));
  await switchOwner('guard');
  assert.ok(await panel.isVisible('#hold'));
  await view('rules');
  await click('resetSettings');
  await click('saveRules');
  await panel.locator('#run').waitFor();
  assert.ok(await hold());
  await panel.fill('#includeWords', 'window');
  await panel.selectOption('#limit', '1');
  await click('save');
  await panel.setViewportSize({ width: 320, height: 640 });
  await screenshot('account-hold');
  assert.match(await finish(), /Preview complete/);
  assert.ok(await panel.isDisabled('#selected'));
  await click('recheck');
  await panel.locator('#hold').waitFor({ state: 'hidden' });
  assert.equal(await hold(), undefined);
  assert.ok(await panel.isEnabled('#live'));
  assert.equal(await panel.isChecked('#live'), false);
  assert.deepEqual(await actions(), ['Like']);
  await view('rules');
  await panel.locator('#daily summary').click();
  await panel.fill('#totalCap', '0');
  await view('run');
  await click('live');
  assert.match(await finish(), /24-hour action limit reached.*Checked 0 of 1 post\..*0 AI requests/);
  assert.deepEqual(await actions(), ['Like']);
  // Another panel holding the session lock must block a second reservation.
  await panel.evaluate(() => new Promise(ready => {
    void navigator.locks.request('feed-session', () => new Promise(release => {
      window.releaseSession = release;
      ready();
    }));
  }));
  try {
    await click('live');
    assert.match(await finish(), /Another window is running/);
    assert.deepEqual(await actions(), ['Like']);
  } finally {
    await panel.evaluate(() => window.releaseSession());
  }
  await reset();
  await panel.getByText('@owner', { exact: true }).waitFor();
  const other = await context.newPage();
  await other.goto('https://www.instagram.com/');
  await feed.bringToFront();
  await reset();
  await panel.fill('#includeWords', 'window');
  await other.reload();
  assert.equal(await panel.inputValue('#includeWords'), 'window');
  await click('live');
  assert.match(await finish(), /one Instagram tab/);
  assert.deepEqual(await actions(), []);
  assert.deepEqual(errors, []);
  console.log('Passed: feed and action protections, AI selection, rules only, like limits, review recovery, activity export, pause/stop, relationship changes, follow-back and unfollow.');
} catch (error) {
  failure = error;
  throw error;
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
  clearTimeout(watchdog);
}
