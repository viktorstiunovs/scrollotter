// Injected only on the owner's profile. Never use feed suggestions as relationship evidence.
export function profile(args) {
    const command = args.command;
    const visible = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const shown = (el) => visible(el) || (getComputedStyle(el).display === 'contents' && [...el.children].some(visible));
    const all = (root, selector) => [...root.querySelectorAll(selector)].filter(shown);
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
    const viewer = globalThis.scrollOtterViewer(args.viewer, command === 'account' ? args.owner : undefined);
    if ('error' in viewer)
        return viewer;
    const kinds = ['followers', 'following'];
    const excluded = 'article, [role=article], nav, [role=navigation], aside, [role=complementary], [role=dialog], [role=alertdialog], dialog[open]';
    const controls = [...document.querySelectorAll('a[href], button, [role=button], [role=link]')].filter(el => !el.closest(excluded) && shown(el));
    const links = controls.filter((el) => el instanceof HTMLAnchorElement);
    const routed = (kind) => links.filter(a => path(a) === `/${owner}/${kind}`);
    const ownEdit = links.some(a => {
        const region = a.closest('main, [role=main]');
        return region && path(a) === '/accounts/edit' && kinds.every(kind => routed(kind).length === 1 && region.contains(routed(kind)[0]));
    });
    const { accounts, sources } = globalThis.scrollOtterNavigation(viewer.username || (ownEdit ? owner : null));
    if ((viewer.username && viewer.username !== owner) || [...accounts].some(name => name !== owner)) {
        return { ...fail('The profile and signed-in account disagree. Reload Instagram and reconnect.'), identityError: true };
    }
    if (!viewer.username && !ownEdit && !sources.size) {
        return { ...fail('Open your own Instagram profile.'), identityError: true, waitingForProfile: true };
    }
    const liveReady = (viewer.username === owner && viewer.hasCookie) || sources.size > 0;
    const notice = globalThis.scrollOtterNotice(owner, args.owner, liveReady);
    if (notice)
        return notice;
    if (!liveReady && (command === 'click' || command === 'confirm' || command === 'prompt' || command === 'verify')) {
        return { ...fail('Cannot verify the active account for live actions. Reload your profile and reconnect.'), identityError: true };
    }
    if (all(document, '[role=alert], [role=status], [aria-live=assertive]').some((el) => /restrict|blocked|try again|failed|error|limit|slow down|couldn.t|suspicious/i.test(text(el)))) {
        return fail('Check the Instagram notice before continuing.');
    }
    const dialogs = all(document, '[role=dialog], [role=alertdialog], dialog[open]');
    if (command === 'account' && dialogs.length)
        return fail('Close the open dialog on your profile, then try again.');
    const unavailable = (message) => command === 'account'
        ? { owner, viewer, liveReady, cleanup: true, counts: null, unavailable: message } : fail(message);
    const lists = {};
    const counts = {};
    const labels = { followers: /^(?:followers?|seguidor(?:es)?)$/i, following: /^(?:following|seguidos)$/i };
    const stat = (value) => value.trim().match(/^(?:(\p{L}+)\s*)?(\p{Nd}[\p{Nd}.,٬\s]*[KMB]?)\s*(\p{L}+)?$/iu);
    // A suggested account can have the same pair of buttons as the owner.
    const ownerStat = (el) => {
        const region = el.closest('header, section, [role=region]');
        if (!region?.closest('main, [role=main]') || el.closest('a[href]'))
            return false;
        const headings = all(region, 'h1, h2, [role=heading]').map(h => text(h).toLowerCase().replace(/^@/, ''));
        const local = anchors(region);
        if (local.some(a => /^\/[\w.]+(?:\/(?:followers|following))?$/.test(path(a)) && path(a).split('/')[1] !== owner))
            return false;
        return headings.includes(owner) || local.some(a => path(a) === '/accounts/edit');
    };
    function agrees(value, count) {
        const match = value.match(/^(\d+)(?:[.,](\d+))?\s*([KMB])$/i);
        if (!match)
            return false;
        const scale = 1000 ** ('KMB'.indexOf(match[3].toUpperCase()) + 1);
        const fraction = match[2] || '';
        const units = count / scale * 10 ** fraction.length;
        const displayed = Number(match[1] + fraction);
        return count >= scale && (Math.round(units) === displayed || Math.floor(units) === displayed);
    }
    for (const kind of kinds) {
        const byPath = routed(kind);
        // On some profiles the statistics are buttons, without links or an Edit profile header.
        const link = one(byPath.length ? byPath : controls.filter(el => !(el instanceof HTMLAnchorElement) &&
            [label(el), text(el)].some(value => {
                const parts = stat(value);
                return labels[kind].test(value) || (parts && labels[kind].test(parts[1] || parts[3]));
            }) && ownerStat(el)));
        if (!link)
            return unavailable(`Cannot identify a unique ${kind} control on your profile.`);
        const numbers = new Set();
        const rounded = [];
        // A compact layout may place the number just outside the link in the same list item.
        const item = link.closest('li, [role=listitem]');
        const region = item && labels[kind].test(text(link)) && controls.filter(el => item.contains(el)).length === 1 ? item : link;
        for (const node of [region, ...all(region, '[title], [aria-label]')]) {
            for (const value of [node === region ? text(node) : '', node.title, node.getAttribute('aria-label') || '']) {
                if (!value || !/\p{Nd}/u.test(value))
                    continue;
                const parts = stat(value);
                if (!parts || (parts[1] && parts[3]) || ((parts[1] || parts[3]) && !labels[kind].test(parts[1] || parts[3]))) {
                    numbers.add(null);
                }
                else if (/[KMB]$/i.test(parts[2]))
                    rounded.push(parts[2]);
                else
                    numbers.add(globalThis.scrollOtterCount(parts[2]));
            }
        }
        const count = one([...numbers]);
        if (count === null || rounded.some(value => !agrees(value, count))) {
            return unavailable(`Cannot verify the exact ${kind} total. Rounded or conflicting totals are unsafe for comparison.`);
        }
        if (count && link.matches(':disabled, [aria-disabled=true]'))
            return unavailable(`The ${kind} control is disabled on Instagram.`);
        lists[kind] = link;
        counts[kind] = count;
    }
    if (command === 'account')
        return { owner, viewer, liveReady, counts, cleanup: true };
    if (!('kind' in args) || !['open', 'read', 'close', 'closed', 'click', 'confirm', 'prompt', 'verify'].includes(command))
        return fail('Invalid profile request.');
    const { kind } = args;
    if (kind !== 'followers' && kind !== 'following')
        return fail('Invalid profile request.');
    const route = location.pathname.split('/')[2];
    if (route && route !== kind)
        return fail('A different relationship list is open. Close it and compare again.');
    if (command === 'open') {
        if (dialogs.length)
            return fail('Close the open dialog and scan again.');
        lists[kind].click();
        return { count: counts[kind] };
    }
    if ('action' in args && (args.action === 'follow' ? kind !== 'followers' :
        args.action !== 'unfollow' || kind !== 'following'))
        return fail('Invalid profile request.');
    const list = one(dialogs.filter(el => {
        const titles = [el.getAttribute('aria-label'), ...all(el, 'h1, h2, h3, [role=heading]').map(text), text(el).split('\n')[0]];
        const matches = kinds.filter(type => titles.some(value => value && labels[type].test(value.trim())));
        return one(matches) === kind;
    }));
    const controlled = lists[kind].getAttribute('aria-controls');
    // The URL may return to the profile before the closing animation finishes.
    if (list && (controlled ? !list.contains(document.getElementById(controlled)) : route !== kind && command !== 'closed')) {
        return fail(`Cannot verify that the ${kind} list belongs to @${owner}. Close it and compare again.`);
    }
    if (command === 'closed') {
        if (!dialogs.length)
            return { closed: !route };
        if (dialogs.length === 1 && list)
            return { closed: false };
        return fail('Unexpected Instagram dialog. Close it and scan again.');
    }
    const busy = '[role=progressbar], [aria-busy=true]';
    const loading = list && (list.matches(busy) || all(list, busy).length);
    if (list && command !== 'close') {
        if (/^(suggested for you|suggestions for you|discover people|see all suggestions)$/im.test(text(list))) {
            return fail('Instagram mixed suggestions into the list. Cannot verify every relationship.');
        }
        if (loading && command !== 'read') {
            if (command === 'verify')
                return { confirmed: false };
            return fail('The relationship list is still loading. Close it and compare again.');
        }
    }
    if ((args.command === 'click' || args.command === 'confirm' || args.command === 'prompt') && 'author' in args) {
        if (counts.followers !== args.followers || counts.following !== args.following) {
            return fail('Relationships changed while waiting. Close the list and compare again.');
        }
    }
    const stale = () => !('expires' in args && Number.isFinite(args.expires) && args.expires > Date.now());
    const expired = 'The comparison is too old. Close the open list and compare again.';
    const promptError = 'Cannot verify the unfollow prompt. Check Instagram.';
    const prompting = command === 'confirm' || command === 'prompt';
    const waitingForPrompt = command === 'prompt' && dialogs.length === 1;
    if (!list || dialogs.length !== (prompting && !waitingForPrompt ? 2 : 1)) {
        if (prompting)
            return fail(promptError);
        if (command === 'read' && (!dialogs.length || (dialogs.length === 1 && !list &&
            (dialogs[0].matches(busy) || all(dialogs[0], busy).length))))
            return { waiting: true };
        if (args.command === 'verify' && 'author' in args && dialogs.length <= 2 && dialogs.some(d => text(d).includes(`@${args.author}`))) {
            return { confirmed: false };
        }
        return fail('Unexpected Instagram dialog. Close it and scan again.');
    }
    if (command === 'close') {
        const close = one(buttons(list).filter(el => {
            const labels = [text(el), el.ariaLabel, ...all(el, '[aria-label]').map(icon => icon.ariaLabel)];
            return labels.some(Boolean) && labels.every(value => !value || /^(close|cerrar)$/i.test(value));
        }));
        if (!close)
            return fail('Cannot close the list. Close it manually and scan again.');
        close.click();
        return { closed: true };
    }
    const rows = anchors(list).filter((a) => /^\/[\w.]{1,30}$/.test(path(a)) &&
        text(a).toLowerCase().replace(/^@/, '') === path(a).slice(1));
    const names = rows.map(a => path(a).slice(1));
    if (names.length !== new Set(names).size || names.includes(owner)) {
        return fail('Ambiguous relationship list. Close it and compare again.');
    }
    if (command === 'read') {
        let moved = false;
        if (names.length !== counts[kind]) {
            const scroller = [...all(list, 'div, ul, section, [role=list]'), list].find(el => (!rows.length || el.contains(rows[0])) && /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight);
            if (scroller) {
                const previous = scroller.scrollTop;
                scroller.scrollBy({ top: scroller.clientHeight * 0.85, behavior: 'instant' });
                moved = scroller.scrollTop > previous;
            }
        }
        return loading ? { waiting: true, moved } : { names, counts, moved };
    }
    if (!('author' in args) || !('action' in args) || !('following' in args))
        return fail('Invalid profile request.');
    const { author, action } = args;
    if (!['follow', 'unfollow'].includes(action) || author === owner || !/^[\w.]{1,30}$/.test(author))
        return fail('Invalid profile request.');
    if (command !== 'verify' && names.length !== counts[kind])
        return fail('Incomplete relationship list. Compare again.');
    const link = one(rows.filter((a) => path(a) === `/${author}`));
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
    if (prompting) {
        if (action !== 'unfollow' || state !== 'following')
            return fail(promptError);
        if (stale())
            return fail(expired);
        if (waitingForPrompt)
            return { ready: false };
        const question = one(dialogs.filter((el) => el !== list));
        if (!question)
            return fail(promptError);
        const body = text(question).toLowerCase();
        const choices = buttons(question);
        const pending = question.matches(busy) || all(question, busy).length > 0;
        const mentions = `${body} ${question.ariaLabel || ''}`.toLowerCase().match(/@[\w.]+/g) || [];
        if (mentions.some(name => name !== `@${author}`))
            return fail(promptError);
        // A dialog shell can mount before Instagram fills in the question and its buttons.
        if (command === 'prompt' && !choices.length && !question.ariaLabel &&
            (!body || (pending && /^loading[.…]*$/.test(body))))
            return { ready: false };
        if (!body.includes('unfollow') || !body.match(/@[\w.]+/g)?.includes(`@${author}`))
            return fail(promptError);
        const cancelOnly = choices.every(el => label(el) === 'Cancel' && (!text(el) || text(el) === 'Cancel'));
        if (command === 'prompt' && (!choices.length || (pending && cancelOnly)))
            return { ready: false };
        const confirm = one(choices.filter((el) => /^unfollow$/i.test(label(el)) || /^unfollow$/i.test(text(el))));
        if (!confirm || label(confirm) !== 'Unfollow' ||
            (text(confirm) && text(confirm) !== 'Unfollow'))
            return fail(promptError);
        if (stale())
            return fail(expired);
        if (command === 'prompt')
            return { ready: !pending };
        if (pending)
            return fail(promptError);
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
