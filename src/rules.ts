import type { Action, Attempt, FeedAction, Post, Settings } from './types.js';

export const actions: FeedAction[] = ['like', 'save', 'follow', 'comment'];
export const activityTypes: Action[] = [...actions, 'unfollow'];

export function interval({ gap, extra = 0 }: Pick<Settings, 'gap' | 'extra'>) {
  return gap * 1000 + Math.floor(Math.random() * (extra * 1000 + 1));
}

export function withinHours({ from, until, weekdays }: Pick<Settings, 'from' | 'until' | 'weekdays'>, now = new Date()) {
  const time = now.toTimeString().slice(0, 5);
  // An overnight window belongs to the day it starts.
  const day = from > until && time < until ? (now.getDay() + 6) % 7 : now.getDay();
  if (weekdays && !weekdays.includes(day)) return false;
  if (from === until) return true;
  return from < until ? time >= from && time < until : time >= from || time < until;
}

export function handles(value: string) {
  return value.toLowerCase().split(/[\s,]+/).filter(Boolean).map(name => name.replace(/^@/, ''));
}

export function phrases(value: string) {
  return value.toLowerCase().normalize().split(/[,\n]/).map(term => term.trim()).filter(Boolean);
}

export function excluded(post: Post, rules: Settings, now = Date.now()) {
  const allowed = handles(rules.includeAuthors);
  if (handles(rules.excludeAuthors).includes(post.author)) return 'Excluded creator';
  if (allowed.length && !allowed.includes(post.author)) return 'Outside creator list';
  const content = `${post.caption}\n${post.description}`.toLowerCase().normalize();
  function matches(term: string) {
    if (!rules.wholeWords) return content.includes(term);
    const literal = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${literal}(?![\\p{L}\\p{M}\\p{N}_])`, 'u').test(content);
  }
  if (phrases(rules.excludeWords).some(matches)) return 'Excluded phrase';
  const required = phrases(rules.includeWords);
  if (required.length && !(rules.matchAll ? required.every(matches) : required.some(matches))) {
    return rules.matchAll ? 'Missing a required phrase' : 'No matching phrase';
  }
  if (rules.provider === 'rules' && !allowed.length && !required.length) return 'Choose a creator or phrase in Session';
  if (rules.skipLikes) {
    if (post.likes === null || !Number.isSafeInteger(post.likes)) return 'Exact like count unavailable';
    if (post.likes >= rules.skipLikes) return 'At or above like threshold';
  }
  if (rules.days) {
    const age = now - Date.parse(post.published);
    if (!Number.isFinite(age) || age < 0 || age > rules.days * 86400000) return 'Old or undated post';
  }
  return '';
}

export function validComment(value: string) {
  return value.trim().length >= 6 && value.length <= 180 &&
    !/[@#\p{C}\p{Zl}\p{Zp}]|https?:|www\.|\b\w+\.\w{2,}\b/iu.test(value);
}

type Subject = { author: string; id?: string };
export function attemptKey(owner: string, action: Action, post: Subject) {
  const target = action === 'follow' || action === 'unfollow' ? post.author : post.id;
  if (!target) throw new Error('Cannot identify the action target.');
  return `${owner}:${action}:${target}`;
}

export function attempts(owner: string, stored: Record<string, unknown>) {
  const rows: Attempt[] = [];
  for (const [key, value] of Object.entries(stored)) {
    const [handle, kind, target] = key.split(':');
    if (handle !== owner || !target) continue;
    const action = activityTypes.find(type => type === kind);
    if (!action) continue;
    // v1.0 stored only a timestamp. Never drop uncertain attempts from the budget.
    const record = typeof value === 'number' ? { time: value } : value;
    if (!record || typeof record !== 'object' || !('time' in record) ||
        typeof record.time !== 'number' || !Number.isFinite(new Date(record.time).getTime())) {
      throw new Error('Activity contains an unreadable attempt. Check local storage before continuing.');
    }
    const row: Attempt = { key, action, time: record.time, confirmed: 'confirmed' in record && record.confirmed === true };
    if (action === 'follow' || action === 'unfollow') row.author = target;
    else row.id = target;
    if ('author' in record && typeof record.author === 'string') row.author ??= record.author;
    if ('id' in record && typeof record.id === 'string') row.id ??= record.id;
    if ('comment' in record && typeof record.comment === 'string') row.comment = record.comment;
    rows.push(row);
  }
  return rows.sort((a, b) => b.time - a.time);
}

export function usedToday(rows: Attempt[], action: Action, now = new Date()) {
  return rows.filter(entry => entry.action === action &&
    new Date(entry.time).toDateString() === now.toDateString()).length;
}

export function remaining24h(rows: Attempt[], totalCap: number, now = Date.now()) {
  return Math.max(0, totalCap - rows.filter(entry => entry.time > now - 86400000).length);
}

export function blocked(owner: string, action: Action, post: Subject, comment: string, rules: Settings, rows: Attempt[]) {
  const key = attemptKey(owner, action, post);
  if (rows.some(row => row.key === key)) return 'Previously attempted';
  if (usedToday(rows, action) >= rules[`${action}Cap`]) return `Daily ${action} limit`;
  if (remaining24h(rows, rules.totalCap) === 0) return '24-hour action limit';
  if (action === 'comment') {
    if (rules.commentDays && rows.some(row => row.action === 'comment' && row.author === post.author &&
        row.time > Date.now() - rules.commentDays * 86400000)) return 'Creator comment cooldown';
    const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();
    if (comment && rows.some(row => row.comment && normalize(row.comment) === normalize(comment))) return 'Repeated comment';
  }
  return '';
}

export function csv(rows: Attempt[]) {
  const quote = (value = '') => {
    const text = value.replace(/"/g, '""');
    return `"${/^\s*[=+@-]/.test(text) ? "'" : ''}${text}"`;
  };
  return ['Time (UTC),Creator,Post ID,Action,Result,Comment', ...rows.map(entry =>
    [new Date(entry.time).toISOString(), entry.author, entry.id, entry.action,
      entry.confirmed ? 'Observed' : 'Unconfirmed', entry.comment].map(quote).join(',')
  )].join('\r\n');
}
