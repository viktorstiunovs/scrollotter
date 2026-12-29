// Runs in Chrome's isolated world. Each call is synchronous: no delayed clicks
// survive a stopped session or a closed panel.
export function feed(args) {
    const command = args.command;
    const all = (root, selector) => [...root.querySelectorAll(selector)];
    const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const only = (items) => (items.length === 1 ? items[0] : null);
    const text = (el) => (el.innerText ?? el.textContent ?? '').trim();
    const anchors = (root) => all(root, 'a[href]');
    const buttons = (root) => all(root, 'button, [role="button"]').filter(shown);
    const enabled = (el) => el && !el.matches(':disabled, [aria-disabled="true"]');
    const path = (link) => (link.origin === location.origin ? link.pathname : '');
    const handle = (link) => path(link).match(/^\/([\w.]{1,30})\/?$/)?.[1].toLowerCase();
    const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const error = (message) => ({ error: message, noClick: command === 'click' });
    if (location.origin !== 'https://www.instagram.com' || location.pathname !== '/' ||
        document.visibilityState !== 'visible') {
        return error('Keep the Instagram home feed open in the active tab.');
    }
    const viewer = globalThis.scrollOtterViewer(args.viewer, command === 'account' ? args.owner : undefined);
    if ('error' in viewer)
        return viewer;
    const { accounts, sources } = globalThis.scrollOtterNavigation(viewer.username);
    const identityError = (message) => ({ ...error(message), identityError: true });
    // The initial viewer record can outlive an in-page account switch.
    const liveReady = viewer.hasCookie || sources.size > 0;
    if (viewer.username) {
        accounts.add(viewer.username);
        sources.add('Instagram sign-in');
    }
    if (accounts.size > 1)
        return identityError('Found multiple accounts. Close open menus, refresh Instagram and reconnect.');
    const owner = only([...accounts]);
    if (!owner || !sources.size)
        return {
            ...identityError('Cannot identify the account. Check that you’re signed in, reload Instagram Home and reconnect.'),
            waitingForProfile: true,
        };
    if (command !== 'account' && args.owner !== owner)
        return identityError('Instagram account changed. Start a new session.');
    const notice = globalThis.scrollOtterNotice(owner, args.owner, liveReady);
    if (notice)
        return notice;
    if (all(document, '[role="dialog"], [role="alertdialog"], dialog[open]').some(shown) ||
        all(document, '[role="alert"], [role="status"], [aria-live="assertive"]').some((el) => shown(el) && /try again|restrict|blocked|failed|error|limit|slow down|couldn.t|suspicious/i.test(text(el)))) {
        return error('Check the Instagram prompt or error before continuing.');
    }
    if (!liveReady && (command === 'click' || command === 'draft' || command === 'verify')) {
        return identityError('Cannot verify the active account for live actions. Reload Instagram Home and reconnect.');
    }
    // Some layouts put the accessible name on the button instead of its SVG.
    // A nested icon and button with the same label count as one control.
    function iconButton(controls, names) {
        const matches = [];
        for (const button of controls) {
            const icons = all(button, 'svg').filter(el => shown(el) && el.closest('button, [role="button"]') === button);
            if (!(icons.length ? icons : [button]).some(el => el.getBoundingClientRect().width >= 20))
                continue;
            const labels = [button, ...icons].map(el => el.getAttribute('aria-label')).filter((name) => typeof name === 'string' && names.includes(name));
            if (labels.length) {
                matches.push({ button, label: only([...new Set(labels)]) });
            }
        }
        return only(matches);
    }
    const ids = new Map();
    function read(article) {
        const links = anchors(article).filter(shown);
        const permalinks = links.map((a) => path(a).match(/^\/(?:([\w.]+)\/)?(?:p|reel|tv)\/([\w-]+)\/?$/)).filter((match) => match !== null);
        const codes = [...new Set(permalinks.map(match => match[2]))];
        for (const code of codes)
            ids.set(code, (ids.get(code) ?? 0) + 1);
        const id = only(codes);
        // Count duplicate permalinks everywhere, but only parse controls we can use.
        if (!id || ('post' in args && args.post.id !== id) || (args.command === 'next' && args.seen.includes(id)))
            return;
        const authorLink = links.find((a) => handle(a) && text(a).toLowerCase() === handle(a));
        const author = authorLink && handle(authorLink);
        if (!authorLink || !author || author === owner || /^(Sponsored|Paid partnership.*)$/im.test(text(article)))
            return;
        if (permalinks.some(([, name]) => name && name.toLowerCase() !== author))
            return;
        const controls = buttons(article);
        const media = all(article, 'img, video').find((el) => shown(el) && el.getBoundingClientRect().width >= 180);
        const firstReply = media && links.find(a => before(media, a) && handle(a));
        const heart = iconButton(controls.filter(el => !firstReply || before(el, firstReply)), ['Like', 'Unlike']);
        if (!heart?.label || !before(authorLink, heart.button))
            return;
        const like = heart.button;
        const boundary = media || like;
        const headerLinks = links.filter((a) => before(a, boundary) && handle(a));
        if (!before(authorLink, boundary) || headerLinks.some((a) => handle(a) !== author))
            return;
        // Not all feed variants have a semantic header. Only trust a Follow
        // control grouped with this single author, separate from the media.
        let header = authorLink;
        while (header.parentElement && header.parentElement !== article && !header.parentElement.contains(boundary)) {
            header = header.parentElement;
        }
        // Comment hearts can have exactly the same label and dimensions. Post
        // actions must precede caption/comment usernames and follow the media.
        const firstRow = firstReply || links.find((a) => !header.contains(a) && before(authorLink, a) && handle(a));
        if ((media && !before(media, like)) || (firstRow && !before(like, firstRow)))
            return;
        const bookmark = iconButton(controls.filter((el) => before(like, el) && (!firstRow || before(el, firstRow))), ['Save', 'Remove', 'Unsave']);
        const save = bookmark?.button;
        const relationship = only(controls.filter(el => header.contains(el) && before(authorLink, el) &&
            [text(el), el.getAttribute('aria-label')].some(label => label && /^(Follow|Following|Requested)$/.test(label))));
        const state = relationship && only([...new Set([text(relationship), relationship.getAttribute('aria-label')].filter(Boolean))]);
        const follow = state === 'Follow' ? relationship : null;
        const box = only(all(article, 'textarea[aria-label^="Add a comment" i], textarea[placeholder^="Add a comment" i]').filter(shown));
        const replies = links.filter((a) => before(like, a) && handle(a) && text(a).toLowerCase() === handle(a));
        const captionLink = replies.find((a) => handle(a) === author);
        const canComment = enabled(box) && !box?.readOnly && !replies.some((a) => handle(a) === owner) &&
            !/\bView (?:all |more )?[\d,.KM]*\s*comments?\b/i.test(text(article));
        // The username can be wrapped in spans. Stop at the first container with
        // actual caption text, without taking in the comments below it.
        let caption = '';
        for (let el = captionLink?.parentElement; el && el !== article; el = el.parentElement) {
            if (el.querySelector('textarea, time') || replies.some((a) => a !== captionLink && el.contains(a)))
                break;
            caption = text(el).slice(author.length).trim();
            if (caption)
                break;
        }
        const description = media instanceof HTMLImageElement ? media.alt : '';
        // Only exact post counts. Rounded values, views and "N others" are not totals.
        const totals = new Set();
        const count = (value) => globalThis.scrollOtterCount(value.replace(/\s+likes?$/i, ''));
        for (const el of all(article, 'a, span, [aria-label]')) {
            if (!before(like, el) || (firstRow && !before(el, firstRow)) || (firstRow && el.contains(firstRow)))
                continue;
            for (const label of [text(el), el.getAttribute('aria-label')?.trim()]) {
                if (label && /^\p{Nd}[\p{Nd},.٬\s]*[KMB]?\s+likes?$/iu.test(label))
                    totals.add(shown(el) ? count(label) : null);
            }
        }
        function readHeart(el) {
            for (const node of [el, ...all(el, '*')]) {
                const values = [node.getAttribute('aria-label')?.trim(), node.getAttribute('title')?.trim()];
                if (node === el)
                    values.push(text(el));
                if (!shown(node) && getComputedStyle(node).display !== 'contents' &&
                    [node.textContent, ...values].some(value => value && /\p{Nd}/u.test(value)))
                    totals.add(null);
                for (const value of values) {
                    if (value && !/^(?:like|unlike)$/i.test(value))
                        totals.add(count(value));
                }
            }
        }
        readHeart(like);
        // Check the whole gap up to the next action. Two different totals are unsafe.
        const nextIcon = all(article, '[aria-label]').find(el => shown(el) && before(like, el) && !like.contains(el) &&
            (!firstRow || before(el, firstRow)) && /^(comment|share|share post|send|repost)$/i.test(el.getAttribute('aria-label') || ''));
        const nextAction = nextIcon?.closest('button, [role=button], a[href]') ?? nextIcon;
        for (let node = like; nextAction && node && node !== article && !node.contains(nextAction); node = node.parentElement) {
            for (let sibling = node.nextSibling; sibling; sibling = sibling.nextSibling) {
                if (sibling.contains(nextAction)) {
                    if (sibling !== nextAction) {
                        const prefix = document.createRange();
                        prefix.setStart(sibling, 0);
                        prefix.setEndBefore(nextAction);
                        const fragment = prefix.cloneContents();
                        if (/\p{Nd}/u.test(fragment.textContent || '') || all(fragment, '[aria-label], [title]').some(el => /\p{Nd}/u.test(`${el.getAttribute('aria-label')} ${el.getAttribute('title')}`)))
                            totals.add(null);
                    }
                    break;
                }
                if (sibling instanceof HTMLElement && !sibling.querySelector('svg, img, video, a:not([href$="/liked_by/"])') &&
                    (!(sibling instanceof HTMLAnchorElement) || path(sibling).endsWith('/liked_by/'))) {
                    readHeart(sibling);
                }
                else if (sibling.nodeType === Node.TEXT_NODE && sibling.textContent?.trim()) {
                    totals.add(count(sibling.textContent.trim()));
                }
                else if (sibling instanceof Element)
                    totals.add(null);
            }
        }
        const post = {
            id, author, caption, description, likes: only([...totals]),
            published: links.find((a) => path(a).replace(/\/$/, '').endsWith(`/${id}`) && a.querySelector('time[datetime]'))?.querySelector('time[datetime]')?.dateTime || '',
            like: Boolean(enabled(like) && heart.label === 'Like'),
            save: Boolean(enabled(save) && bookmark?.label === 'Save'),
            follow: Boolean(enabled(follow)),
            comment: Boolean(canComment && !box?.value),
        };
        return { article, post, state, heart, like, bookmark, save, follow, box, replies, canComment };
    }
    const articles = all(document, ':is(main, [role="main"]) :is(article, [role="article"])')
        .filter((el) => shown(el) && !el.parentElement?.closest('article, [role="article"]'));
    const parsed = articles.map(read).filter(item => item !== undefined);
    const posts = parsed.filter(({ post }) => ids.get(post.id) === 1);
    if (command === 'account') {
        const readable = posts.filter(({ post }) => post.caption || post.description);
        const counts = { like: 0, save: 0, follow: 0, comment: 0 };
        for (const action of ['like', 'save', 'follow', 'comment']) {
            counts[action] = readable.filter(({ post }) => post[action] && (action !== 'comment' || post.caption)).length;
        }
        return { owner, viewer, liveReady, sources: [...sources], loaded: articles.length, readable: readable.length, counts };
    }
    function feedPane() {
        // Home can scroll inside a pane while the page itself stays fixed.
        for (let el = articles.at(-1)?.parentElement ?? document.querySelector('main, [role=main]'); el && el !== document.scrollingElement; el = el.parentElement) {
            if (el.scrollHeight > el.clientHeight && /^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)) {
                return el;
            }
        }
        return document.scrollingElement ?? document.documentElement;
    }
    if (command === 'next') {
        const scroller = feedPane();
        const top = Math.max(80, scroller.getBoundingClientRect().top);
        const next = posts.find(({ article }) => article.getBoundingClientRect().bottom > top);
        if (!next) {
            const previous = scroller.scrollTop;
            scroller.scrollBy({ top: scroller.clientHeight * 0.8, behavior: 'instant' });
            return { waiting: true, moved: scroller.scrollTop > previous };
        }
        next.article.scrollIntoView({ block: 'center', behavior: 'instant' });
        // Only the latest pass in this document and pane. A position is never evidence of identity.
        const positions = globalThis.scrollOtterPositions ??= new WeakMap();
        if (!args.seen.length || !positions.has(scroller))
            positions.set(scroller, new Map());
        positions.get(scroller).set(`${owner}:${next.post.id}`, scroller.scrollTop);
        return { post: next.post };
    }
    if (!('post' in args) || !['locate', 'verify', 'draft', 'click'].includes(command))
        return error('Invalid feed request.');
    const target = only(posts.filter(({ post }) => post.id === args.post.id && post.author === args.post.author));
    if (!target && command === 'locate' && !ids.has(args.post.id)) {
        const scroller = feedPane();
        const top = globalThis.scrollOtterPositions?.get(scroller)?.get(`${owner}:${args.post.id}`);
        if (top !== undefined) {
            if (!args.checking)
                scroller.scrollTo({ top, behavior: 'instant' });
            return { waiting: true, moved: !args.checking };
        }
    }
    if (!target)
        return command === 'locate' ? { stale: true } : error('The post changed or disappeared. Check the feed.');
    const { post, article, state, heart, like, bookmark, save, follow, box, replies, canComment } = target;
    const changed = post.caption !== args.post.caption || post.description !== args.post.description ||
        post.published !== args.post.published;
    if (command === 'locate') {
        if (changed)
            return { stale: true };
        article.scrollIntoView({ block: 'center', behavior: 'instant' });
        return { post };
    }
    const bounds = article.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= innerHeight)
        return error('The post scrolled out of view.');
    if (!('action' in args) || !('comment' in args) || !('skipLikes' in args))
        return error('Invalid feed request.');
    const { action, comment } = args;
    if (!['like', 'save', 'follow', 'comment'].includes(action))
        return error('Invalid feed request.');
    if (command === 'verify') {
        if (action === 'like')
            return { confirmed: heart.label === 'Unlike' };
        if (action === 'save')
            return { confirmed: ['Remove', 'Unsave'].includes(bookmark?.label || '') };
        if (action === 'follow')
            return { confirmed: state === 'Following' || state === 'Requested' };
        const normalize = (s) => s.trim().replace(/\s+/g, ' ');
        return { confirmed: replies.some((a) => {
                if (handle(a) !== owner)
                    return false;
                for (let el = a.parentElement; el && el !== article; el = el.parentElement) {
                    if (replies.some((other) => other !== a && el.contains(other)))
                        break;
                    const reply = normalize(text(el).slice(owner.length));
                    if (reply)
                        return reply === normalize(comment);
                }
                return false;
            }) };
    }
    if (changed) {
        return error('Post content changed during analysis. Check the feed.');
    }
    if (args.skipLikes && (post.likes === null || !Number.isSafeInteger(post.likes) || post.likes >= args.skipLikes)) {
        return error('The like count changed or is hidden. Check the post before continuing.');
    }
    // Injection can be queued in Chrome until after the panel's last deadline check.
    const expired = () => args.expires !== undefined && !(Number.isFinite(args.expires) && args.expires > Date.now());
    if (command === 'draft' && action === 'comment' && post.comment && box) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        if (!setter)
            return error('Cannot prepare the comment field.');
        if (expired())
            return error('Review expired. Preview your feed again.');
        setter.call(box, comment);
        box.dispatchEvent(new Event('input', { bubbles: true }));
        return { ready: true };
    }
    if (command !== 'click')
        return error('The comment field is no longer empty or available.');
    let control;
    if (action === 'like' && post.like)
        control = like;
    if (action === 'save' && post.save)
        control = save;
    if (action === 'follow' && post.follow)
        control = follow;
    if (action === 'comment' && canComment && box && box.value === comment) {
        control = only(buttons(box.closest('form') || article).filter((el) => text(el) === 'Post'));
    }
    if (!control || !enabled(control) || !article.contains(control)) {
        return error('The action is no longer available. Check the post before continuing.');
    }
    if (expired())
        return error('Review expired. Check for an unsent draft and preview again.');
    control.click();
    return { clicked: true };
}
