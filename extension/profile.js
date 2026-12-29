// Injected only on the owner's profile. Never use feed suggestions as relationship evidence.
export function profile(args) {
    const command = args.command;
    const all = (root, selector) => [...root.querySelectorAll(selector)].filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    const one = (items) => items.length === 1 ? items[0] : null;
    const text = (el) => (el.innerText ?? el.textContent ?? '').trim();
    const anchors = (root) => all(root, 'a[href]');
    const label = (el) => el.getAttribute('aria-label') || text(el);
    const buttons = (root) => all(root, 'button, [role=button]').filter((el) => !el.matches(':disabled, [aria-disabled=true]'));
    const path = (a) => a.origin === location.origin ? a.pathname.toLowerCase().replace(/\/$/, '') : '';
    const fail = (error) => ({ error, noClick: true });
    const owner = location.pathname.match(/^\/([\w.]{1,30})(?:\/(?:followers|following))?\/?$/)?.[1].toLowerCase();
    if (location.origin !== 'https://www.instagram.com' || document.visibilityState !== 'visible' ||
        !owner || (command !== 'account' && args.owner !== owner)) {
        return { ...fail('Open your own Instagram profile and reconnect.'), identityError: true };
    }
    const viewer = globalThis.scrollOtterViewer(args.viewer);
    if ('error' in viewer)
        return viewer;
    const { accounts, sources } = globalThis.scrollOtterNavigation(owner);
    if ((viewer.username && viewer.username !== owner) || [...accounts].some(name => name !== owner)) {
        return { ...fail('The profile and signed-in account disagree. Reload Instagram and reconnect.'), identityError: true };
    }
    const liveReady = (viewer.username === owner && viewer.hasCookie) || sources.size > 0;
    if (!liveReady && (command === 'click' || command === 'confirm' || command === 'verify')) {
        return { ...fail('Cannot verify the active account for live actions. Reload your profile and reconnect.'), identityError: true };
    }
    const header = one(all(document, 'main header, [role=main] header').filter((el) => anchors(el).some((a) => path(a) === '/accounts/edit')));
    if (!viewer.username && (!header || !['followers', 'following'].every(kind => anchors(header).some(a => path(a) === `/${owner}/${kind}`)))) {
        return { ...fail('Open your own Instagram profile and reconnect.'), identityError: true };
    }
    if (all(document, '[role=alert], [role=status], [aria-live=assertive]').some((el) => /restrict|blocked|try again|failed|error|limit|slow down|couldn.t|suspicious/i.test(text(el)))) {
        return fail('Check the Instagram notice before continuing.');
    }
    const dialogs = all(document, '[role=dialog], [role=alertdialog], dialog[open]');
    if (command === 'account' && dialogs.length)
        return fail('Close the open dialog, then reconnect on your profile.');
    // Identifying the owner does not depend on being able to compare both lists.
    const unavailable = (message) => command === 'account'
        ? { owner, viewer, liveReady, cleanup: true, counts: null } : fail(message);
    if (!header)
        return unavailable('Open your own profile with its editing controls and reconnect.');
    const lists = {};
    const counts = {};
    for (const kind of ['followers', 'following']) {
        const link = one(anchors(header).filter((a) => path(a) === `/${owner}/${kind}`));
        if (!link)
            return unavailable('Both profile list links must be visible. Refresh your profile and reconnect.');
        const numbers = [text(link), link.title, ...all(link, '[title]').map((el) => el.title)]
            .map((value) => value.trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)(?:\s+(?:followers?|following))?$/i)?.[1])
            .filter((value) => Boolean(value)).map((value) => Number(value.replaceAll(',', '')));
        const count = one([...new Set(numbers)]);
        if (count === null || !Number.isSafeInteger(count))
            return unavailable(`Cannot verify the exact ${kind} count. No cleanup actions available.`);
        lists[kind] = link;
        counts[kind] = count;
    }
    if (command === 'account')
        return { owner, viewer, liveReady, counts, cleanup: true };
    if (!('kind' in args) || !['open', 'read', 'close', 'click', 'confirm', 'verify'].includes(command))
        return fail('Invalid profile request.');
    const { kind } = args;
    if (kind !== 'followers' && kind !== 'following')
        return fail('Invalid profile request.');
    if (command === 'open') {
        if (dialogs.length)
            return fail('Close the open dialog and scan again.');
        lists[kind].click();
        return { count: counts[kind] };
    }
    if ('action' in args && (args.action === 'follow' ? kind !== 'followers' :
        args.action !== 'unfollow' || kind !== 'following'))
        return fail('Invalid profile request.');
    const list = one(dialogs.filter((el) => text(el).split('\n')[0].trim().toLowerCase() === kind));
    if (list && command !== 'close') {
        if (/^(suggested for you|suggestions for you|discover people|see all suggestions)$/im.test(text(list))) {
            return fail('Instagram mixed suggestions into the list. Cannot verify every relationship.');
        }
        if (all(list, '[role=progressbar], [aria-busy=true]').length) {
            if (command === 'read')
                return { waiting: true };
            if (command === 'verify')
                return { confirmed: false };
            return fail('The relationship list is still loading. Close it and compare again.');
        }
    }
    if ((args.command === 'click' || args.command === 'confirm') && 'author' in args) {
        if (counts.followers !== args.followers || counts.following !== args.following) {
            return fail('Relationships changed while waiting. Close the list and compare again.');
        }
    }
    const stale = () => !('expires' in args && Number.isFinite(args.expires) && args.expires > Date.now());
    const expired = 'The comparison is too old. Close the open list and compare again.';
    const promptError = 'Cannot verify the unfollow prompt. Check Instagram.';
    if (!list || dialogs.length !== (command === 'confirm' ? 2 : 1)) {
        if (command === 'confirm')
            return fail(promptError);
        if (!dialogs.length && command === 'read')
            return { waiting: true };
        if (args.command === 'verify' && 'author' in args && dialogs.length <= 2 && dialogs.some(d => text(d).includes(`@${args.author}`))) {
            return { confirmed: false };
        }
        return fail('Unexpected Instagram dialog. Close it and scan again.');
    }
    if (command === 'close') {
        const close = one(buttons(list).filter((el) => label(el) === 'Close' || el.querySelector('[aria-label="Close"]')));
        if (!close)
            return fail('Cannot close the list. Close it manually and scan again.');
        close.click();
        return { closed: true };
    }
    const links = anchors(list).filter((a) => /^\/[\w.]{1,30}$/.test(path(a)) &&
        text(a).toLowerCase().replace(/^@/, '') === path(a).slice(1));
    const names = links.map(a => path(a).slice(1));
    if (names.length !== new Set(names).size || names.includes(owner)) {
        return fail('Ambiguous relationship list. Close it and compare again.');
    }
    if (command === 'read') {
        if (names.length !== counts[kind]) {
            const scroller = [list, ...all(list, 'div, ul')].find((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight);
            if (scroller)
                scroller.scrollTop = scroller.scrollHeight;
        }
        return { names, counts };
    }
    if (!('author' in args) || !('action' in args) || !('following' in args))
        return fail('Invalid profile request.');
    const { author, action } = args;
    if (!['follow', 'unfollow'].includes(action) || author === owner || !/^[\w.]{1,30}$/.test(author))
        return fail('Invalid profile request.');
    if (command !== 'verify' && names.length !== counts[kind])
        return fail('Incomplete relationship list. Compare again.');
    const link = one(links.filter((a) => path(a) === `/${author}`));
    let control;
    for (let row = link?.parentElement; row && row !== list; row = row.parentElement) {
        if (anchors(row).some((a) => path(a) !== `/${author}`))
            break;
        const candidates = buttons(row).filter((el) => /^(follow( back|ing)?|requested)$/i.test(label(el)));
        if (candidates.length) {
            if (action === 'unfollow' && command !== 'verify' && /follows you/i.test(text(row))) {
                return fail(`@${author} now follows you. Close the list and compare again.`);
            }
            control = one(candidates);
            break;
        }
    }
    const state = control && (!text(control) || text(control).toLowerCase() === label(control).toLowerCase())
        ? label(control).toLowerCase() : '';
    const canFollow = state === 'follow' || state === 'follow back';
    if (command === 'confirm') {
        const question = one(dialogs.filter((el) => el !== list));
        const confirm = question && one(buttons(question).filter((el) => label(el) === 'Unfollow'));
        const mentions = question && text(question).toLowerCase().match(/@[\w.]+/g);
        if (action !== 'unfollow' || state !== 'following' || !confirm || !mentions?.includes(`@${author}`) ||
            mentions.some(name => name !== `@${author}`) || !/unfollow/i.test(text(question)))
            return fail(promptError);
        if (stale())
            return fail(expired);
        confirm.click();
        return { clicked: true };
    }
    if (command === 'verify') {
        return { confirmed: action === 'follow' ? state === 'following' || state === 'requested'
                : canFollow ||
                    (names.length === counts.following && !names.includes(author) && counts.following === args.following - 1) };
    }
    if (command !== 'click' || !control || (action === 'follow' ? !canFollow : state !== 'following')) {
        return fail(`Cannot verify the ${action} button for @${author}. Scan again.`);
    }
    control.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (stale())
        return fail(expired);
    control.click();
    return { clicked: true };
}
