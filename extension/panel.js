import { checkProvider, connect, run, testAI } from './session.js';
import { actions, activityTypes, attempts, csv, handles, usedToday, validComment } from './rules.js';
import { discardReview, lifetime, restoreReview, saveReview } from './review.js';
import { cleanup } from './cleanup.js';

const byId = (id) => document.getElementById(id);
const form = document.querySelector('form');
const activity = byId('activity');
const start = byId('start');
const stop = byId('stop');
const live = byId('live');
const provider = byId('provider');
const reconnect = byId('connect');
const current = await chrome.windows.getCurrent();
const fields = [...form.querySelectorAll('input:not(#live), select, textarea')];
const nav = [...document.querySelectorAll('nav button')];
const queue = [];
let expires = 0;
let expiryTimer;
let paused = false;
let view = 'run';
let history = [];
let connection;
let attachment = 0;
let session;
let groups;

function status(message, error = false) {
  byId('status').classList.toggle('error', error);
  byId('status').textContent = message;
}

function mode() {
  start.textContent = connection?.cleanup ? 'Compare followers and following' : live.checked ? 'Start live session' : 'Preview feed';
  byId('explain').textContent = live.checked
    ? 'Selected actions happen automatically from this account, including public comments if enabled.'
    : 'Preview only. Review suggestions before any Instagram actions.';
}

function showRange() {
  const { gap, extra } = settings();
  byId('range').textContent = extra ? `Each wait varies from ${gap} to ${gap + extra} seconds.` : `Fixed minimum of ${gap} seconds.`;
}
byId('gap').oninput = byId('extra').oninput = showRange;

let probe = 0;
async function providerChanged() {
  const token = ++probe;
  const value = provider.value;
  const local = value === 'rules';
  const label = provider.selectedOptions[0].textContent.split(' · ')[0];
  byId('interests').hidden = byId('interests').disabled = local;
  document.querySelector('[for=interests]').hidden = local;
  for (const action of ['follow', 'comment']) {
    byId(action).disabled = byId(action).parentElement.hidden = local;
  }
  byId('testAI').hidden = byId('aiResult').hidden = local;
  byId('testAI').textContent = `Test ${label}`;
  byId('aiResult').textContent = 'Uses a sample caption. No Instagram actions.';
  byId('providerHint').textContent = local
    ? 'Choose creators or phrases in Rules. Matches can be liked or saved without a model.'
    : value === 'apple' ? 'Your instructions and post text stay on this Mac.'
      : `Sends your instructions, captions and image descriptions to ${label}. Uses your subscription allowance.`;
  const state = byId('providerState');
  state.classList.remove('error');
  state.textContent = local ? '' : 'Checking availability…';
  try {
    await checkProvider(value);
    if (token === probe && !local) state.textContent = value === 'apple' ? 'Available' : 'Signed in on this Mac';
  } catch (error) {
    if (token !== probe) return;
    state.textContent = error.message;
    state.classList.add('error');
  }
}
provider.onchange = () => {
  live.checked = false;
  mode();
  providerChanged();
};

function element(tag, value) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}

function postLink(post) {
  const link = element('a', post.author ? `@${post.author}` : post.id);
  link.href = post.id ? `https://www.instagram.com/p/${post.id}/` : `https://www.instagram.com/${post.author}/`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function clearQueue() {
  clearTimeout(expiryTimer);
  expires = 0;
  queue.length = 0;
  activity.replaceChildren();
  byId('queue').hidden = true;
  byId('send').hidden = true;
  byId('empty').hidden = false;
  byId('reviewCount').textContent = '';
  byId('matchesOnly').checked = true;
  byId('results').classList.remove('onlyMatches');
}

function countSelected() {
  const selected = [...activity.querySelectorAll('input:checked:enabled')];
  const count = selected.length;
  byId('selected').textContent = `Run ${count} selected ${count === 1 ? 'action' : 'actions'} live`;
  byId('selected').disabled = count === 0;
  byId('selectionDetail').textContent = actions.map((action) => {
    const n = selected.filter((box) => box.value === action).length;
    return n ? `${n} ${action}${n === 1 ? '' : 's'}` : '';
  }).filter(Boolean).join(' · ') || 'Choose at least one action.';
}

function showQueue() {
  const visible = Boolean(queue.length && connection && !session);
  byId('queue').hidden = byId('send').hidden = !visible;
  byId('empty').hidden = Boolean(activity.childElementCount || session);
  byId('reviewCount').textContent = visible ? queue.length : '';
  byId('matches').textContent = `${queue.length} ${queue.length === 1 ? 'match' : 'matches'} · ${activity.childElementCount} checked`;
  byId('results').classList.toggle('onlyMatches', visible && byId('matchesOnly').checked);
  for (const box of activity.querySelectorAll('input')) {
    box.disabled = !byId(box.value).checked || byId(box.value).disabled;
    if (box.disabled) box.checked = false;
  }
  for (const button of activity.querySelectorAll('.inspect')) button.disabled = !connection || !!session;
  countSelected();
}

function editReview() {
  countSelected();
  if (!connection || !queue.length || expires <= Date.now()) return;
  const items = queue.map(({ post, decision, choices, draft }) => ({
    post, decision, draft: draft.value,
    suggestions: [...choices.querySelectorAll('input')].map((el) => el.value),
    checked: [...choices.querySelectorAll('input:checked')].map((el) => el.value),
  }));
  const account = connection;
  saveReview(account, expires, items).catch(() => {
    if (account === connection) byId('saved').textContent = 'Could not save edits. Keep this panel open.';
  });
}

function setExpiry(time) {
  expires = time;
  const until = new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  byId('saved').textContent = `Drafts kept until ${until}. Review before sending.`;
  expiryTimer = setTimeout(() => {
    if (!session) {
      clearQueue();
      status('Review expired. Preview your feed again.');
    }
  }, Math.max(0, time - Date.now()));
}

function report(post, reason, comment, suggestions = [], decision, checked = suggestions) {
  const entry = document.createElement('li');
  if (session) byId('progress').value++;
  byId('empty').hidden = true;
  const result = document.createElement('b');
  const inspect = element('button', `@${post.author} · Show in feed`);
  inspect.type = 'button';
  inspect.className = 'inspect';
  inspect.disabled = true;
  inspect.onclick = async () => {
    if (!connection || session) return;
    try {
      const { stale } = await connection.call('locate', { owner: connection.owner, post });
      status(stale ? 'Post changed or no longer loaded.' : `Showing @${post.author} in the feed.`, stale);
    } catch (error) {
      status(error.message, true);
    }
  };
  entry.append(inspect, result);
  const text = post.caption || post.description;
  if (text) {
    const source = element('details', '');
    source.className = 'source';
    const excerpt = text.length > 95 ? `${text.slice(0, 95)}…` : text;
    source.append(element('summary', excerpt), element('p', text));
    if (text.length > 95) entry.append(source);
    else entry.append(element('q', text));
  }
  entry.append(element('p', reason));
  if (suggestions.length) {
    entry.className = 'match';
    const choices = document.createElement('fieldset');
    choices.className = 'actions';
    choices.setAttribute('aria-label', `Actions for @${post.author}`);
    for (const action of suggestions) {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = checked.includes(action);
      box.value = action;
      const label = element('label', action[0].toUpperCase() + action.slice(1));
      label.prepend(box);
      choices.append(label);
    }
    entry.append(choices);
    const draft = document.createElement('textarea');
    if (suggestions.includes('comment')) {
      draft.setAttribute('aria-label', `Comment for @${post.author}`);
      draft.maxLength = 180;
      draft.rows = 3;
      draft.value = comment;
      entry.append(draft);
    }
    queue.push({ post, decision, choices, draft });
    if (!expires) setExpiry(Date.now() + lifetime);
    if (session) editReview();
  } else if (comment) {
    entry.append(element('q', comment));
  }
  activity.append(entry);
  return (message) => { result.textContent = message; };
}

function selectedPosts() {
  const items = [];
  for (const { post, decision, choices, draft } of queue) {
    const checked = [...choices.querySelectorAll('input:checked:enabled')].map((el) => el.value);
    if (!checked.length) continue;
    const comment = draft.value.trim();
    if (checked.includes('comment') && !validComment(comment)) {
      draft.focus();
      throw new Error('Use 6–180 characters on one line, without links, tags or mentions.');
    }
    items.push({ post, decision: { ...decision, comment }, actions: checked });
  }
  return items;
}

function settings() {
  return Object.fromEntries(fields.map((input) => {
    if (input.type === 'checkbox') return [input.id, input.checked];
    if (input.type === 'number' || (input.tagName === 'SELECT' && input !== provider)) return [input.id, Number(input.value)];
    return [input.id, input.value.trim()];
  }));
}

function show(name, keepStatus = false) {
  view = name;
  for (const button of nav) {
    const active = name === button.dataset.view;
    button.setAttribute('aria-pressed', String(active));
    byId(button.dataset.view).hidden = !active;
  }
  start.hidden = name !== 'run';
  form.hidden = name !== 'run' && name !== 'rules';
  byId('relationships').hidden = !groups || name !== 'run' || !connection?.cleanup;
  byId('openProfile').hidden = name !== 'run' || !connection || !!session;
  if (name === 'results') showQueue();
  if (name !== 'run') live.checked = false;
  mode();
  if (!keepStatus && !session) status('');
}

function validate() {
  const invalid = fields.find((field) => !field.validity.valid);
  if (invalid) {
    show(invalid.closest('section').id);
    invalid.reportValidity();
    return;
  }
  const values = settings();
  if (!connection?.cleanup && values.provider === 'rules') {
    if (!values.like && !values.save) {
      show('run');
      return status('Choose Like or Save for rules-only matching.', true);
    }
    if (!handles(values.includeAuthors).length && !values.includeWords.trim()) {
      show('rules');
      return status('Add a creator or matching phrase for rules-only mode.', true);
    }
  } else if (!connection?.cleanup && (!values.interests || !actions.some((name) => values[name]))) {
    show('run');
    return status('Enter your interests and choose at least one action.', true);
  }
  if (handles(`${values.includeAuthors} ${values.excludeAuthors}`).some((name) => !/^[\w.]{1,30}$/.test(name))) {
    show('rules');
    return status('Enter Instagram handles without links. Separate names with spaces or commas.', true);
  }
  return values;
}

function filteredHistory() {
  const filter = byId('filter').value;
  return history.filter((row) => filter === 'uncertain' ? !row.confirmed : !filter || row.action === filter);
}

function drawHistory() {
  const rules = settings();
  byId('remaining').replaceChildren(...activityTypes.map((action) => {
    const line = element('span', `${action[0].toUpperCase()}${action.slice(1)}s`);
    const cap = rules[`${action}Cap`];
    line.append(element('b', `${Math.max(0, cap - usedToday(history, action))} / ${cap}`));
    return line;
  }));
  const rows = filteredHistory();
  byId('summary').textContent = `${rows.length} ${rows.length === 1 ? 'attempt' : 'attempts'} · ${rows.filter((row) => row.confirmed).length} observed on screen`;
  byId('export').disabled = !rows.length;
  byId('log').replaceChildren(...rows.slice(0, 100).map((row) => {
    const item = document.createElement('li');
    item.append(postLink(row), element('b', `${row.action} · ${row.confirmed ? 'Observed' : 'Unconfirmed'}`),
      element('p', new Date(row.time).toLocaleString()));
    if (row.comment) item.append(element('q', row.comment));
    return item;
  }));
}

byId('filter').onchange = drawHistory;
byId('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv(filteredHistory())], { type: 'text/csv;charset=utf-8' }));
  link.download = `${connection.owner}-activity.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
for (const button of nav) button.onclick = async () => {
  show(button.dataset.view);
  if (view === 'history') {
    const account = connection;
    const stored = await chrome.storage.local.get(null);
    if (account !== connection) return;
    history = attempts(account.owner, stored);
    drawHistory();
  }
};

byId('saveRules').onclick = async () => {
  const values = validate();
  if (!values || !connection) return;
  try {
    await chrome.storage.local.set({ [`settings:${connection.owner}`]: values });
    if (connection?.cleanup) groups = null;
    show('run');
    status('Settings saved for this account.');
  } catch (error) {
    status(error.message, true);
  }
};

async function attach() {
  const token = ++attachment;
  connection = null;
  groups = null;
  history = [];
  byId('log').replaceChildren();
  byId('remaining').replaceChildren();
  byId('summary').textContent = '';
  byId('export').disabled = true;
  byId('filter').value = '';
  clearQueue();
  show('run');
  document.querySelector('nav').hidden = form.hidden = byId('setup').hidden = true;
  byId('account').textContent = 'Checking account…';
  byId('readiness').textContent = 'Check local AI';
  byId('controls').textContent = '';
  for (const button of nav) button.disabled = true;
  byId('settings').disabled = true;
  live.checked = false;
  mode();
  start.disabled = reconnect.disabled = true;
  status('');
  try {
    const account = await connect();
    const key = `settings:${account.owner}`;
    const [stored, review] = await Promise.all([
      chrome.storage.local.get([key, 'settings']), account.cleanup ? null : restoreReview(account),
    ]);
    // The active tab or account can change while recovering the saved review.
    const currentAccount = await account.call('account');
    if (token !== attachment) return;
    if (currentAccount.owner !== account.owner) throw new Error('Instagram account changed. Reconnect.');
    const values = stored[key] ?? stored.settings ?? {};
    form.reset();
    for (const input of fields) {
      if (values[input.id] === undefined) continue;
      input[input.type === 'checkbox' ? 'checked' : 'value'] = values[input.id];
    }
    connection = { ...account, ...currentAccount };
    const onProfile = !!account.cleanup;
    byId('feedOptions').hidden = byId('checks').hidden = onProfile;
    byId('cleanup').hidden = !onProfile;
    byId('interests').disabled = onProfile;
    nav[0].textContent = onProfile ? 'Cleanup' : 'Session';
    nav[1].hidden = onProfile;
    byId('openProfile').textContent = onProfile ? 'Return to Home feed' : 'Open my profile for cleanup';
    byId('openProfile').hidden = false;
    mode();
    showRange();
    byId('account').textContent = `@${connection.owner}`;
    const { readable, loaded, counts, sources } = currentAccount;
    if (onProfile) {
      byId('totals').textContent = `${counts.followers} ${counts.followers === 1 ? 'follower' : 'followers'} · ${counts.following} following`;
    } else {
      providerChanged();
      byId('readiness').textContent = `${readable} of ${loaded} loaded ${loaded === 1 ? 'post' : 'posts'} readable`;
      const available = readable
        ? `Available before filters: ${actions.map((action) => `${counts[action]} ${action}`).join(' · ')}. Reconnect to refresh.`
        : 'Wait for posts to load. Check that captions, post links and controls are visible, then reconnect.';
      byId('controls').textContent = `Account identified by ${sources.join(' and ')}. ${available}`;
      byId('checks').open = !readable;
    }
    document.querySelector('nav').hidden = form.hidden = false;
    for (const button of nav) button.disabled = false;
    byId('settings').disabled = start.disabled = false;
    if (review) {
      setExpiry(review.expires);
      for (const { post, decision, draft, suggestions, checked } of review.items) {
        report(post, decision.reason, draft, suggestions, decision, checked)('Restored suggestion');
      }
      showQueue();
      status('Review restored. Open Review to continue editing.');
    }
  } catch (error) {
    if (token !== attachment) return;
    byId('account').textContent = 'Not connected';
    byId('setup').hidden = false;
    byId('checks').hidden = false;
    byId('checks').open = true;
    status(error.message, true);
  } finally {
    if (token === attachment) reconnect.disabled = false;
  }
}

byId('testAI').onclick = async () => {
  const token = probe;
  const out = byId('aiResult');
  byId('testAI').disabled = true;
  out.textContent = 'Reading a sample filmmaking caption…';
  try {
    const reason = await testAI(provider.value);
    const name = provider.value === 'apple' ? 'Local AI' : provider.selectedOptions[0].textContent;
    if (token === probe) out.textContent = `${name} is ready. Sample result: ${reason}`;
  } catch (error) {
    if (token === probe) out.textContent = error.message;
  } finally {
    byId('testAI').disabled = false;
  }
};

byId('openFeed').onclick = async () => {
  const tabs = await chrome.tabs.query({ currentWindow: true, url: 'https://www.instagram.com/*' });
  const home = tabs.find((tab) => new URL(tab.url).pathname === '/');
  if (home) {
    await chrome.tabs.update(home.id, { active: true });
    await attach();
  } else {
    await chrome.tabs.create({ url: 'https://www.instagram.com/' });
    status('When the feed has loaded, select Reconnect.');
  }
};

byId('openProfile').onclick = async () => {
  if (!connection || session) return;
  const { owner, tabId, cleanup } = connection;
  disconnect();
  await chrome.tabs.update(tabId, { url: `https://www.instagram.com/${cleanup ? '' : `${owner}/`}` });
  status('Select Reconnect once the page has loaded.');
};

function cancel() {
  session?.abort();
  if (session) {
    stop.disabled = true;
    status('Stopping. No further actions will start.');
  }
}

function disconnect() {
  attachment++;
  cancel();
  connection = null;
  groups = null;
  byId('people').replaceChildren();
  byId('checks').hidden = false;
  for (const button of nav) button.disabled = true;
  byId('settings').disabled = true;
  clearQueue();
  show('run');
  document.querySelector('nav').hidden = form.hidden = true;
  byId('setup').hidden = false;
  byId('readiness').textContent = 'Check local AI';
  byId('controls').textContent = '';
  start.disabled = true;
  reconnect.disabled = Boolean(session);
  byId('account').textContent = 'Reconnect to verify account';
}

stop.onclick = cancel;
activity.oninput = editReview;
byId('matchesOnly').onchange = showQueue;
for (const name of ['all', 'none']) byId(name).onclick = () => {
  for (const input of activity.querySelectorAll('input:enabled')) input.checked = name === 'all';
  editReview();
};
byId('discard').onclick = async () => {
  if (!connection) return;
  await discardReview(connection);
  clearQueue();
  show('run');
  status('Review discarded.');
};
byId('pause').onclick = () => {
  paused = !paused;
  byId('pause').textContent = paused ? 'Resume' : 'Pause';
  status(paused ? 'Pausing after the current step…' : 'Resuming…');
};
live.onchange = mode;
reconnect.onclick = attach;
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  if (windowId === current.id && tabId !== connection?.tabId) disconnect();
});
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (!connection) return;
  // Instagram may use same-document navigation for a list. The session is
  // pinned to the original document ID and verifies the owner on every step.
  if (id === connection.tabId && connection.cleanup && session &&
      ['followers/', 'following/', ''].some((path) => tab.url === `https://www.instagram.com/${connection.owner}/${path}`)) return;
  if (id === connection.tabId ? change.status === 'loading' : change.url?.startsWith('https://www.instagram.com/')) {
    disconnect();
  }
});
window.addEventListener('pagehide', cancel);

form.onsubmit = (event) => {
  event.preventDefault();
  if (view === 'run' && connection?.cleanup) manage();
  else if (view === 'run') begin(false);
  else if (view === 'rules') byId('saveRules').click();
};
byId('selected').onclick = () => begin(true);

const group = byId('group');
const people = byId('people');
const chosen = () => [...people.querySelectorAll('input:checked')].map((box) => box.value);

function updateSelection() {
  const count = chosen().length;
  byId('apply').disabled = !count || count > groups.remaining[group.value];
  byId('apply').textContent = `${group.value === 'follow' ? 'Follow back' : 'Unfollow'} ${count} selected live`;
}

function displayGroup() {
  const action = group.value;
  const list = groups[action];
  const mutual = action === 'mutual';
  byId('apply').hidden = byId('choosePeople').hidden = mutual;
  byId('groupInfo').textContent = `${list.length} ${list.length === 1 ? 'account' : 'accounts'}` +
    (mutual ? '' : ` · ${groups.remaining[action]} actions left today`);
  people.replaceChildren(...list.map(({ author, reason }) => {
    const li = element('li', '');
    const label = element(mutual ? 'span' : 'label', `@${author}`);
    if (!mutual) {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = author;
      box.disabled = !!reason;
      label.prepend(box);
      if (reason) label.append(element('small', reason));
    }
    li.append(label);
    return li;
  }));
  updateSelection();
}
group.onchange = displayGroup;
people.onchange = updateSelection;
byId('chooseAll').onclick = byId('chooseNone').onclick = (event) => {
  let left = event.target.id === 'chooseAll' ? groups.remaining[group.value] : 0;
  for (const box of people.querySelectorAll('input:enabled')) box.checked = left-- > 0;
  updateSelection();
};
byId('apply').onclick = () => manage({ action: group.value, names: chosen() });

async function manage(selection) {
  if (session || !connection?.cleanup) return;
  const options = validate();
  if (!options) return;
  const account = connection;
  session = new AbortController();
  paused = false;
  groups = null;
  people.replaceChildren();
  byId('settings').hidden = start.hidden = reconnect.disabled = true;
  byId('openProfile').hidden = byId('relationships').hidden = true;
  byId('pause').textContent = 'Pause';
  stop.hidden = stop.disabled = byId('pause').hidden = false;
  for (const button of nav) button.disabled = true;
  stop.focus();
  try {
    await navigator.locks.request('feed-session', { ifAvailable: true }, async (lock) => {
      if (!lock) throw new Error('Another window is running a session.');
      const result = await cleanup(account, options, session.signal, status, () => paused, selection);
      if (selection) return status(result);
      const rows = attempts(account.owner, await chrome.storage.local.get(null));
      session.signal.throwIfAborted();
      groups = { ...result, remaining: {
        follow: Math.max(0, options.followCap - usedToday(rows, 'follow')),
        unfollow: Math.max(0, options.unfollowCap - usedToday(rows, 'unfollow')),
      } };
      displayGroup();
      status('Comparison complete. Select accounts to change.');
    });
  } catch (error) {
    status(session.signal.aborted ? 'Stopped. Check Instagram and close any open list.' : error.message, true);
  } finally {
    session = null;
    stop.hidden = byId('pause').hidden = true;
    byId('settings').hidden = reconnect.disabled = false;
    for (const button of nav) button.disabled = !connection;
    if (connection) show('run', true);
  }
}

async function begin(reviewed) {
  if (!connection || session) return;
  const values = validate();
  if (!values) return;
  const options = { ...values, live: reviewed || live.checked };
  if (reviewed) {
    if (expires <= Date.now()) return status('Review expired. Preview your feed again.', true);
    try {
      options.queue = selectedPosts();
    } catch (error) {
      return status(error.message, true);
    }
    if (!options.queue.length) return;
  }
  const account = connection;
  session = new AbortController();
  paused = false;
  show('results');
  form.hidden = false;
  byId('checks').hidden = true;
  byId('progress').max = options.queue?.length ?? options.limit;
  byId('progress').value = 0;
  byId('progress').hidden = false;
  byId('pause').textContent = 'Pause';
  for (const button of nav) button.disabled = true;
  start.hidden = reconnect.disabled = byId('settings').disabled = byId('settings').hidden = true;
  stop.hidden = stop.disabled = byId('pause').hidden = false;
  stop.focus();
  clearQueue();
  byId('empty').hidden = true;
  try {
    await navigator.locks.request('feed-session', { ifAvailable: true }, async (lock) => {
      if (!lock) throw new Error('Another window is running a session.');
      await chrome.storage.local.set({ [`settings:${account.owner}`]: values });
      status(await run(account, options, session.signal, report, status, () => paused));
      if (!queue.length) await discardReview(account);
    });
  } catch (error) {
    const stopped = session.signal.aborted;
    if ((options.live || error.identityError) && !stopped) disconnect();
    status(stopped
      ? 'Stopped. Check Instagram for any pending action or unsent draft.'
      : error.message, true);
  } finally {
    session = null;
    byId('checks').hidden = false;
    stop.hidden = byId('pause').hidden = byId('progress').hidden = true;
    for (const button of nav) button.disabled = !connection;
    start.hidden = reconnect.disabled = byId('settings').hidden = live.checked = false;
    byId('settings').disabled = !connection;
    if (connection) {
      show(activity.childElementCount ? 'results' : 'run', true);
      nav.find((button) => button.dataset.view === view).focus({ preventScroll: true });
    }
  }
}
await attach();
