import { discardReview, lifetime, saveReview } from './review.js';
import { actions, validComment } from './rules.js';
import { locate } from './session.js';
import { button, byId, element, input, message, status } from './ui.js';
const activity = byId('activity');
const selected = button('selected');
const matchesOnly = input('matchesOnly');
const progress = byId('progress', 'progress');
export function reviewPanel(current, busy, onDiscard) {
    const queue = [];
    const skips = byId('skips', 'details');
    const reasons = new Map();
    let restored = false;
    let expires = 0;
    let expiryTimer;
    let inspection;
    function clear() {
        inspection?.abort();
        clearTimeout(expiryTimer);
        expires = 0;
        queue.length = 0;
        restored = false;
        reasons.clear();
        skips.hidden = true;
        skips.open = false;
        byId('skipSummary').textContent = '';
        byId('skipReasons').replaceChildren();
        activity.replaceChildren();
        byId('queue').hidden = byId('send').hidden = true;
        byId('empty').hidden = false;
        byId('reviewCount').textContent = '';
        matchesOnly.checked = true;
        byId('results').classList.remove('onlyMatches');
    }
    function countSelected() {
        const checked = [...activity.querySelectorAll('input:checked:enabled')];
        const count = checked.length;
        const account = current();
        if (account && !account.cleanup && (account.held || !account.liveReady)) {
            selected.disabled = true;
            selected.textContent = 'Preview only';
            byId('selectionDetail').textContent = account.held ? 'Live actions are on hold for this account.'
                : 'Reload Instagram Home to verify the active account.';
            return;
        }
        selected.textContent = `Run ${count} selected ${count === 1 ? 'action' : 'actions'} live`;
        selected.disabled = count === 0;
        byId('selectionDetail').textContent = actions.map(action => {
            const n = checked.filter(box => box.value === action).length;
            return n ? `${n} ${action}${n === 1 ? '' : 's'}` : '';
        }).filter(Boolean).join(' · ') || 'Choose at least one action.';
    }
    function show() {
        // A pass with only skips still offers Show in feed.
        if (!busy() && activity.childElementCount && !expires)
            setExpiry(Date.now() + lifetime);
        const visible = Boolean(queue.length && current() && !busy());
        byId('queue').hidden = byId('send').hidden = !visible;
        byId('empty').hidden = Boolean(activity.childElementCount || busy());
        byId('reviewCount').textContent = visible ? String(queue.length) : '';
        const matches = `${queue.length} ${queue.length === 1 ? 'match' : 'matches'}`;
        byId('matches').textContent = restored ? `${matches} restored` : `${matches} · ${activity.childElementCount} checked`;
        byId('results').classList.toggle('onlyMatches', visible && matchesOnly.checked);
        if (!busy() && reasons.size) {
            const rows = [...reasons].sort((a, b) => b[1] - a[1]);
            const total = rows.reduce((sum, [, count]) => sum + count, 0);
            byId('skipSummary').textContent = `${total} ${total === 1 ? 'post' : 'posts'} skipped`;
            byId('skipReasons').replaceChildren(...rows.flatMap(([reason, count]) => [element('dt', reason), element('dd', String(count))]));
            if (skips.hidden)
                skips.open = !queue.length;
            skips.hidden = false;
        }
        activity.inert = busy();
        for (const box of activity.querySelectorAll('input')) {
            const allowed = input(box.value);
            box.disabled = !allowed.checked || allowed.disabled;
            if (box.disabled)
                box.checked = false;
        }
        for (const inspect of activity.querySelectorAll('.inspect'))
            inspect.disabled = !current() || busy();
        countSelected();
    }
    function chosen(choices, selector) {
        return [...choices.querySelectorAll(selector)].map(el => el.value);
    }
    function edit() {
        countSelected();
        const account = current();
        if (!account || !queue.length || expires <= Date.now())
            return;
        const items = queue.map(({ post, decision, choices, draft }) => ({
            post, decision, draft: draft.value, suggestions: chosen(choices, 'input'), checked: chosen(choices, 'input:checked'),
        }));
        saveReview(account, expires, items).catch(() => {
            if (account === current())
                byId('saved').textContent = 'Could not save edits. Keep this panel open.';
        });
    }
    function expire() {
        clear();
        status('Review expired. Preview your feed again.');
    }
    function setExpiry(time) {
        expires = time;
        const until = new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        byId('saved').textContent = `Drafts kept until ${until}. Review before sending.`;
        expiryTimer = window.setTimeout(expire, Math.max(0, time - Date.now()));
    }
    function report(post, reason, comment = '', suggestions = [], decision, checked = suggestions) {
        const entry = document.createElement('li');
        if (busy())
            progress.value++;
        byId('empty').hidden = true;
        const result = document.createElement('b');
        const inspect = element('button', `@${post.author} · Show in feed`);
        inspect.type = 'button';
        inspect.className = 'inspect';
        inspect.disabled = true;
        inspect.onclick = async () => {
            const account = current();
            if (!account || busy())
                return;
            if (expires <= Date.now())
                return expire();
            inspection?.abort();
            inspection = new AbortController();
            const { signal } = inspection;
            status(`Finding @${post.author} in the feed…`);
            try {
                const { stale } = await locate(post, signal, args => account.call('locate', { owner: account.owner, ...args }));
                if (!signal.aborted)
                    status(stale ? 'Post changed or no longer loaded.' : `Showing @${post.author} in the feed.`, stale);
            }
            catch (error) {
                if (!signal.aborted)
                    status(message(error), true);
            }
        };
        entry.append(inspect, result);
        const text = post.caption || post.description;
        if (text.length > 95) {
            const source = element('details', '');
            source.className = 'source';
            source.append(element('summary', `${text.slice(0, 95)}…`), element('p', text));
            entry.append(source);
        }
        else if (text)
            entry.append(element('q', text));
        entry.append(element('p', reason));
        if (suggestions.length && decision) {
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
            if (!expires)
                setExpiry(Date.now() + lifetime);
            if (busy())
                edit();
        }
        else if (comment) {
            entry.append(element('q', comment));
        }
        activity.append(entry);
        const likes = post.likes !== null && Number.isSafeInteger(post.likes)
            ? ` · ${post.likes.toLocaleString()} ${post.likes === 1 ? 'like' : 'likes'}` : '';
        return (outcome, skipped) => {
            result.textContent = outcome + likes;
            if (skipped)
                reasons.set(skipped, (reasons.get(skipped) ?? 0) + 1);
        };
    }
    function restore(review) {
        restored = true;
        setExpiry(review.expires);
        for (const { post, decision, draft, suggestions, checked } of review.items) {
            report(post, decision.reason, draft, suggestions, decision, checked)('Restored suggestion');
        }
        show();
    }
    function selection() {
        if (expires <= Date.now())
            throw new Error('Review expired. Preview your feed again.');
        const items = [];
        for (const { post, decision, choices, draft } of queue) {
            const checked = chosen(choices, 'input:checked:enabled');
            if (!checked.length)
                continue;
            const comment = draft.value.trim();
            if (checked.includes('comment') && !validComment(comment)) {
                draft.focus();
                throw new Error('Use 6–180 characters on one line, without links, tags or mentions.');
            }
            items.push({ post, decision: { ...decision, comment }, actions: checked });
        }
        return { queue: items, expires };
    }
    activity.oninput = edit;
    matchesOnly.onchange = show;
    for (const name of ['all', 'none'])
        button(name).onclick = () => {
            for (const box of activity.querySelectorAll('input:enabled'))
                box.checked = name === 'all';
            edit();
        };
    button('discard').onclick = async () => {
        const account = current();
        if (!account || busy())
            return;
        activity.inert = selected.disabled = true;
        try {
            await discardReview(account);
            if (account !== current() || busy())
                return;
            clear();
            onDiscard();
            status('Review discarded.');
        }
        catch (error) {
            if (account === current()) {
                show();
                status(message(error), true);
            }
        }
    };
    return { clear, report, restore, show, selection, hasDrafts: () => queue.length > 0 };
}
