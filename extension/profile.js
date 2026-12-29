// Injected only on the owner's profile. Never use feed suggestions as relationship evidence.
export function profile(command, args) {
  const all = (root, selector) => [...root.querySelectorAll(selector)].filter((el) =>
    el.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  const one = (items) => items.length === 1 ? items[0] : null;
  const text = (el) => (el.innerText ?? el.textContent).trim();
  const label = (el) => el.getAttribute('aria-label') || text(el);
  const buttons = (root) => all(root, 'button, [role=button]').filter((el) =>
    !el.matches(':disabled, [aria-disabled=true]'));
  const path = (a) => a.origin === location.origin ? a.pathname.toLowerCase().replace(/\/$/, '') : '';
  const fail = (error) => ({ error, noClick: true });
  const owner = location.pathname.match(/^\/([\w.]{1,30})(?:\/(?:followers|following))?\/?$/)?.[1].toLowerCase();
  const header = one(all(document, 'main header, [role=main] header').filter((el) =>
    all(el, 'a[href]').some((a) => path(a) === '/accounts/edit' && label(a) === 'Edit profile')));
  if (location.origin !== 'https://www.instagram.com' || document.visibilityState !== 'visible' ||
      !owner || !header || (args.owner && args.owner !== owner)) {
    return fail('Open your own Instagram profile with Edit profile visible, then reconnect.');
  }
  if (all(document, '[role=alert], [role=status], [aria-live=assertive]').some((el) =>
      /restrict|blocked|try again|failed|error|limit|slow down|couldn.t|suspicious/i.test(text(el)))) {
    return fail('Check the Instagram notice before continuing.');
  }
  const lists = {};
  const counts = {};
  for (const kind of ['followers', 'following']) {
    const link = one(all(header, 'a[href]').filter((a) => path(a) === `/${owner}/${kind}`));
    if (!link) return fail('Both profile list links must be visible. Refresh your profile and reconnect.');
    const numbers = [text(link), ...all(link, '[title]').map((el) => el.title)]
      .map((value) => value.trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\s+(?:followers?|following))?$/i)?.[1])
      .filter(Boolean).map((value) => Number(value.replaceAll(',', '')));
    const count = one([...new Set(numbers)]);
    if (!Number.isSafeInteger(count)) return fail(`Cannot verify the exact ${kind} count. No cleanup actions available.`);
    lists[kind] = link;
    counts[kind] = count;
  }
  const dialogs = all(document, '[role=dialog], [role=alertdialog], dialog[open]');
  if (command === 'account') {
    if (dialogs.length) return fail('Close the open dialog, then reconnect on your profile.');
    return { owner, counts, cleanup: true };
  }
  const { kind, author, action } = args;
  if (command === 'open') {
    if (dialogs.length) return fail('Close the open dialog and scan again.');
    lists[kind].click();
    return { count: counts[kind] };
  }
  const list = one(dialogs.filter((el) => text(el).split('\n')[0].trim().toLowerCase() === kind));
  if (command === 'click' || command === 'confirm') {
    const change = counts.following - args.following;
    const expected = action === 'follow' ? change : -change;
    if (counts.followers !== args.followers || expected < 0 || expected > args.done) {
      return fail('Relationships changed while waiting. Close the list and compare again.');
    }
  }
  if (command === 'confirm') {
    const question = one(dialogs.filter((el) => el !== list));
    const confirm = question && one(buttons(question).filter((el) => label(el) === 'Unfollow'));
    const names = question && text(question).toLowerCase().match(/@[\w.]+/g);
    if (!confirm || !names?.includes(`@${author}`) || names.some((name) => name !== `@${author}`) ||
        !/unfollow/i.test(text(question))) return fail('Cannot verify the unfollow prompt. Check Instagram.');
    confirm.click();
    return { clicked: true };
  }
  if (!list || dialogs.length !== 1) {
    if (!dialogs.length && command === 'read') return { waiting: true };
    if (command === 'verify' && dialogs.length <= 2 && dialogs.some((d) => text(d).includes(`@${author}`))) {
      return { confirmed: false };
    }
    return fail('Unexpected Instagram dialog. Close it and scan again.');
  }
  if (command === 'close') {
    const close = one(buttons(list).filter((el) => label(el) === 'Close' || el.querySelector('[aria-label="Close"]')));
    if (!close) return fail('Cannot close the list. Close it manually and scan again.');
    close.click();
    return { closed: true };
  }
  const links = all(list, 'a[href]').filter((a) => /^\/[\w.]{1,30}$/.test(path(a)) &&
    text(a).toLowerCase().replace(/^@/, '') === path(a).slice(1));
  if (command === 'read') {
    if (/^(suggested for you|suggestions for you|discover people|see all suggestions)$/im.test(text(list))) {
      return fail('Instagram mixed suggestions into the list. Cannot verify every relationship.');
    }
    if (all(list, '[role=progressbar], [aria-busy=true]').length) return { waiting: true };
    const names = [...new Set(links.map((a) => path(a).slice(1)))];
    if (names.length !== counts[kind]) {
      const scroller = [list, ...all(list, 'div, ul')].find((el) =>
        /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight);
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    }
    return { names, counts };
  }
  const link = one(links.filter((a) => path(a) === `/${author}`));
  let control;
  for (let row = link?.parentElement; row && row !== list; row = row.parentElement) {
    if (all(row, 'a[href]').some((a) => path(a) !== `/${author}`)) break;
    const candidates = buttons(row).filter((el) => /^(follow( back|ing)?|requested)$/i.test(label(el)));
    if (candidates.length) {
      control = one(candidates);
      break;
    }
  }
  const state = control && label(control).toLowerCase();
  if (command === 'verify') {
    return { confirmed: action === 'follow' ? ['following', 'requested'].includes(state)
      : ['follow', 'follow back'].includes(state) ||
        (!links.some((a) => path(a) === `/${author}`) && counts.following === args.following - args.done - 1) };
  }
  if (command !== 'click' || !control || author === owner ||
      (action === 'follow' ? !['follow', 'follow back'].includes(state) : state !== 'following')) {
    return fail(`Cannot verify the ${action} button for @${author}. Scan again.`);
  }
  control.scrollIntoView({ block: 'center', behavior: 'instant' });
  control.click();
  return { clicked: true };
}
