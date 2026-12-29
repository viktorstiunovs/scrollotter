import { activityTypes, attempts, csv, remaining24h, usedToday } from './rules.js';
import { button, byId, download, element, input } from './ui.js';
const filter = byId('filter', 'select');
const period = byId('period', 'select');
const creator = input('findActivity');
const save = button('export');
let history = [];
let owner = '';
function filtered() {
    const term = creator.value.trim().toLowerCase().replace(/^@/, '');
    const days = Number(period.value);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - days + 1);
    return history.filter(row => (!days || row.time >= start.getTime()) && (!term || row.author?.includes(term)) &&
        (filter.value === 'uncertain' ? !row.confirmed : !filter.value || row.action === filter.value));
}
function draw() {
    const rows = filtered();
    byId('summary').textContent = `${rows.length} ${rows.length === 1 ? 'attempt' : 'attempts'} · ${rows.filter(row => row.confirmed).length} observed on screen` +
        (rows.length > 100 ? ' · Showing latest 100' : '');
    save.disabled = !rows.length;
    byId('log').replaceChildren(...rows.slice(0, 100).map(row => {
        const item = document.createElement('li');
        const link = element('a', row.author ? `@${row.author}` : row.id ?? 'Post');
        link.href = row.id ? `https://www.instagram.com/p/${encodeURIComponent(row.id)}/`
            : `https://www.instagram.com/${encodeURIComponent(row.author ?? '')}/`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        item.append(link, element('b', `${row.action} · ${row.confirmed ? 'Observed' : 'Unconfirmed'}`), element('p', new Date(row.time).toLocaleString()));
        if (row.comment)
            item.append(element('q', row.comment));
        return item;
    }));
}
filter.onchange = period.onchange = creator.oninput = draw;
save.onclick = () => download(`${owner}-activity.csv`, csv(filtered()), 'text/csv');
export function clearHistoryView() {
    owner = '';
    history = [];
    byId('log').replaceChildren();
    byId('remaining').replaceChildren();
    byId('allowance').textContent = '';
    byId('ruleAllowance').textContent = '';
    byId('summary').textContent = '';
    save.disabled = true;
    creator.value = filter.value = '';
    period.value = '0';
}
export function showRuleAllowance() {
    const cap = input('totalCap');
    byId('ruleAllowance').textContent = owner && cap.validity.valid
        ? `${remaining24h(history, cap.valueAsNumber)} of ${cap.value} left at this limit.` : '';
}
export function showHistory(account, stored, rules) {
    history = attempts(account.owner, stored);
    owner = account.owner;
    if (!rules)
        return showRuleAllowance();
    const left = remaining24h(history, rules.totalCap);
    byId('allowance').textContent = `${left} of ${rules.totalCap} left across all actions, including profile changes.`;
    byId('remaining').replaceChildren(...activityTypes.map(action => {
        const line = element('span', `${action[0].toUpperCase()}${action.slice(1)}s`);
        const cap = rules[`${action}Cap`];
        line.append(element('b', `${Math.max(0, cap - usedToday(history, action))} / ${cap}`));
        return line;
    }));
    draw();
}
