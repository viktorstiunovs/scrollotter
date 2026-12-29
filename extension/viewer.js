// Install once per connection in Chrome's isolated world. Both page adapters
// must read the current identity synchronously, in the same task as the click.
export function installViewer() {
    // Chrome can delay tabs.onUpdated until the replacement document commits.
    // Block queued operations in this document before notifying the side panel.
    if (!globalThis.scrollOtterViewer)
        globalThis.addEventListener?.('beforeunload', () => {
            globalThis.scrollOtterViewer = () => ({ error: 'Instagram is leaving this page.', identityError: true, noClick: true });
            void chrome.runtime.sendMessage('scrollotter:leaving').catch(() => { });
        });
    globalThis.scrollOtterNotice = (owner, expected, liveReady) => {
        const heading = /^(?:action blocked|(?:help us )?confirm it['’]s you|you['’]re temporarily blocked)[.!…]?$/im;
        const restriction = /\byour account (?:has been|is) (?:temporarily )?(?:blocked|restricted|suspended|compromised)\b/i;
        const warning = /\bwe (?:restrict certain activity|limit how often|suspect automated behavio(?:u)?r on your account|suspended your account)\b/i;
        const security = /\bwe(?:['’]ve| have)? detected (?:automated behavio(?:u)?r on your account|suspicious activity on your account|an unusual login attempt)\b/i;
        const content = 'article, [role=article], [contenteditable=true], a, [role=link], button, [role=button]';
        const item = 'li, [role=listitem]';
        const regions = '[role=dialog], [role=alertdialog], dialog[open], [role=alert], [role=status], [aria-live=assertive], [aria-live=polite]';
        const visible = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        for (const region of document.querySelectorAll(regions)) {
            if (!visible(region) || region.closest(content) || !/block|restrict|suspend|compromis|confirm|limit|automat|detect/i.test(region.innerText))
                continue;
            // Ignore user content and controls without throwing away a notice that links to Help.
            const container = region.closest(item);
            const parts = [];
            const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                const el = node.parentElement;
                const text = node.textContent?.trim();
                if (el && text && !el.closest(content) && el.closest(item) === container && visible(el))
                    parts.push(text);
            }
            const message = parts.join(' ').replace(/\s+/g, ' ');
            if (parts.some(text => heading.test(text)) || heading.test(message) ||
                restriction.test(message) || warning.test(message) || security.test(message)) {
                return {
                    error: 'Instagram displayed an account restriction or security warning. Resolve it on Instagram, then reconnect.',
                    noClick: true,
                    ...(liveReady && (!expected || expected === owner) ? { restrictedOwner: owner } : {}),
                };
            }
        }
        return null;
    };
    // Both adapters need exact integers. Never turn a decimal or abbreviation into a total.
    globalThis.scrollOtterCount = (text) => {
        const digits = text.trim().replace(/[\u00a0\u202f]/g, ' ')
            .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
            .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
        if (!/^(?:\d+|\d{1,3}([., ٬])\d{3}(?:\1\d{3})*)$/.test(digits))
            return null;
        const count = Number(digits.replace(/[., ٬]/g, ''));
        return Number.isSafeInteger(count) ? count : null;
    };
    globalThis.scrollOtterViewer = (expected, refreshingOwner) => {
        const fail = (error) => ({ error, identityError: true, noClick: true });
        const conflict = 'Instagram account details disagree. Reload Instagram and reconnect.';
        const invalid = 'Cannot verify your Instagram sign-in. Check your account, reload Instagram and reconnect.';
        function numericId(value) {
            if (typeof value !== 'string' && !Number.isSafeInteger(value))
                return null;
            return /^[1-9]\d{0,19}$/.test(String(value)) ? String(value) : null;
        }
        const cookies = [...document.cookie.matchAll(/(?:^|;\s*)ds_user_id=([^;]*)/g)];
        const cookieId = numericId(cookies[0]?.[1]);
        if (cookies.length && (!cookieId || cookies.some(match => match[1] !== cookieId)))
            return fail(invalid);
        let id = cookieId;
        let username = null;
        let error = '';
        function checkId(value) {
            const next = numericId(value);
            if (!next)
                error = invalid;
            else if (id && id !== next)
                error = conflict;
            else
                id = next;
        }
        // Only named Instagram configuration modules carry viewer evidence.
        // Results, suggestions and arbitrary nested {id, username} objects do not.
        function inspect(box, depth = 0) {
            if (Array.isArray(box?.define))
                for (const entry of box.define) {
                    if (!Array.isArray(entry))
                        continue;
                    const [name, , value] = entry;
                    if (name !== 'PolarisViewer' && name !== 'XIGSharedData')
                        continue;
                    const config = value?.native?.config;
                    const data = name === 'PolarisViewer' ? value?.data : config?.viewer;
                    if (name === 'PolarisViewer')
                        checkId(value?.id);
                    else {
                        if (config?.viewerId === undefined)
                            continue;
                        checkId(config.viewerId);
                        if (data?.username === undefined)
                            continue;
                    }
                    if (data?.id !== undefined)
                        checkId(data.id);
                    const handle = data?.username;
                    if (typeof handle !== 'string' || !/^(?!\.)(?!.*\.\.)[\w.]{1,30}(?<!\.)$/.test(handle)) {
                        error = invalid;
                        return;
                    }
                    if (username && username !== handle.toLowerCase())
                        error = conflict;
                    username = handle.toLowerCase();
                }
            if (depth < 4 && Array.isArray(box?.require))
                for (const entry of box.require) {
                    if (!Array.isArray(entry) || !['ScheduledServerJS', 'ScheduledServerJSWithCSS'].includes(entry[0]) ||
                        !Array.isArray(entry[3]))
                        continue;
                    for (const item of entry[3])
                        inspect(item?.__bbox ?? item, depth + 1);
                }
        }
        for (const script of document.querySelectorAll('script[type="application/json"]:not(article *, [role="article"] *)')) {
            const text = script.textContent || '';
            if (!text.includes('"PolarisViewer"') && !text.includes('"XIGSharedData"'))
                continue;
            if (text.length > 4 * 1024 * 1024)
                return fail(invalid);
            try {
                const data = JSON.parse(text);
                inspect(data?.__bbox ?? data);
            }
            catch {
                return fail(invalid);
            }
            if (error)
                return fail(error);
        }
        const hasCookie = cookieId !== null;
        // Chrome drops null object properties from executeScript arguments.
        // A read-only account check can add late evidence for the same handle.
        // Never lose an ID, cookie or name, or relax a dispatch-time check.
        const added = refreshingOwner && username === refreshingOwner && expected &&
            (!expected.id || expected.id === id) && (!expected.username || expected.username === username) &&
            (!expected.hasCookie || hasCookie);
        if (expected && !added && ((expected.id ?? null) !== id || (expected.username ?? null) !== username || expected.hasCookie !== hasCookie)) {
            return fail('Instagram account changed. Reload Instagram and reconnect.');
        }
        return { id, username, hasCookie };
    };
    globalThis.scrollOtterNavigation = (viewer) => {
        const accounts = new Set();
        const sources = new Set();
        function identify(name, source) {
            accounts.add(name);
            sources.add(source);
        }
        const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        const text = (el) => (el.innerText ?? el.textContent ?? '').trim();
        const path = (a) => a.origin === location.origin ? a.pathname : '';
        const profileName = (a) => {
            const name = path(a).match(/^\/([\w.]{1,30})\/?$/)?.[1].toLowerCase();
            return name && ['reels', 'explore', 'direct', 'stories', 'accounts', 'notifications', 'create', 'search'].includes(name)
                ? undefined : name;
        };
        const excluded = 'article, [role="article"], [role="dialog"], [role="alertdialog"], dialog[open]';
        const pageArea = 'main, [role="main"]';
        const landmark = 'nav, [role="navigation"], aside, [role="complementary"], header, footer';
        const localGroup = (el) => Boolean(el && el !== document.body &&
            !el.matches(pageArea) && !el.querySelector(`article, [role="article"], ${pageArea}`));
        // Instagram can render its sidebar as plain divs. Require two different
        // visible destinations, not two copies of one icon or a page-wide wrapper.
        const markers = new Map();
        for (const el of document.querySelectorAll('a[href], svg[aria-label]')) {
            if (el.closest(excluded))
                continue;
            const route = el instanceof HTMLAnchorElement
                ? (path(el) === '/' ? 'home' : path(el).replace(/^\/|\/$/g, ''))
                : (el.getAttribute('aria-label') || '').toLowerCase();
            const name = ['direct/inbox', 'messenger'].includes(route) ? 'messages' : route;
            if (['reels', 'messages', 'explore', 'home'].includes(name) && shown(el))
                markers.set(el, name);
        }
        function inRail(link) {
            const region = link.closest(landmark);
            const destinations = new Set();
            for (let group = link.parentElement; localGroup(group); group = group.parentElement) {
                for (const [el, name] of markers) {
                    if (group.contains(el) && el.closest(landmark) === region)
                        destinations.add(name);
                }
                if (destinations.size >= 2)
                    return true;
            }
            return false;
        }
        const avatarName = (img) => img?.alt.trim().match(/^@?([\w.]{1,30})['’]s profile picture$/i)?.[1].toLowerCase();
        const profileLabel = (el) => Boolean(el.closest('[aria-label="Profile" i], [title="Profile" i]'));
        for (const link of document.querySelectorAll('a[href]')) {
            if (link.closest(excluded))
                continue;
            const name = profileName(link);
            if (!name)
                continue;
            const avatar = [...link.querySelectorAll('img')].find(shown);
            if (!shown(link) && !avatar)
                continue;
            const labeled = text(link) === 'Profile' || profileLabel(link) ||
                avatar?.alt === 'Profile' || [...link.querySelectorAll('[aria-label="Profile" i]')].some(shown);
            const navigation = link.closest('nav, [role="navigation"]');
            if (labeled && (!link.closest(pageArea) || navigation))
                identify(name, 'Profile link');
            // Only use translated navigation to corroborate a separately identified account.
            else if (viewer && navigation && inRail(link))
                identify(name, 'profile navigation');
            // A nearby avatar alone can contradict evidence but cannot establish ownership.
            else if (avatar && inRail(link))
                accounts.add(name);
            else
                continue;
            const pictured = avatarName(avatar);
            if (pictured)
                accounts.add(pictured);
        }
        for (const img of document.querySelectorAll('[role="link"] img[alt], [role="button"] img[alt]')) {
            const name = avatarName(img);
            if (name && !img.closest(`a, ${excluded}`) && shown(img) && inRail(img)) {
                if (profileLabel(img))
                    identify(name, 'sidebar avatar');
                else
                    accounts.add(name);
            }
        }
        // Only the switcher's own row counts, never any suggestions below it.
        const buttons = 'button, [role="button"]';
        for (const button of document.querySelectorAll(buttons)) {
            if (button.closest(excluded) || !shown(button) ||
                !/^Switch( accounts)?$/i.test(text(button) || button.getAttribute('aria-label') || ''))
                continue;
            for (let row = button.parentElement; localGroup(row); row = row.parentElement) {
                const links = [...row.querySelectorAll('a[href]')].filter(shown);
                if (!links.length)
                    continue;
                const name = profileName(links[0]);
                if (name && links.every(link => profileName(link) === name) && [...row.querySelectorAll(buttons)].filter(shown).length === 1 &&
                    links.some(link => text(link).toLowerCase().replace(/^@/, '') === name)) {
                    identify(name, 'account switcher');
                    for (const img of [...row.querySelectorAll('a img[alt]')].filter(shown)) {
                        const pictured = avatarName(img);
                        if (pictured)
                            accounts.add(pictured);
                    }
                }
                break;
            }
        }
        return { accounts, sources };
    };
}
