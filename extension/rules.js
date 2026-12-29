export const actions = ['like', 'save', 'follow', 'comment'];
export const activityTypes = [...actions, 'unfollow'];

export function interval({ gap, extra = 0 }) {
  return gap * 1000 + Math.floor(Math.random() * (extra * 1000 + 1));
}

export function withinHours({ from, until }, now = new Date()) {
  const time = now.toTimeString().slice(0, 5);
  if (from === until) return true;
  return from < until ? time >= from && time < until : time >= from || time < until;
}

export function handles(value) {
  return value.toLowerCase().split(/[\s,]+/).filter(Boolean).map((name) => name.replace(/^@/, ''));
}

export function excluded(post, rules, now = Date.now()) {
  const allowed = handles(rules.includeAuthors);
  if (handles(rules.excludeAuthors).includes(post.author)) return 'Excluded creator';
  if (allowed.length && !allowed.includes(post.author)) return 'Outside creator list';
  const content = `${post.caption}\n${post.description}`.toLowerCase();
  const matches = (list) => list.toLowerCase().split(/[,\n]/).some((term) => term.trim() && content.includes(term.trim()));
  if (matches(rules.excludeWords)) return 'Excluded phrase';
  if (rules.includeWords.trim() && !matches(rules.includeWords)) return 'No matching phrase';
  if (rules.provider === 'rules' && !allowed.length && !rules.includeWords.trim()) return 'Choose a creator or phrase in Rules';
  if (rules.skipLikes) {
    if (!Number.isSafeInteger(post.likes)) return 'Exact like count unavailable';
    if (post.likes >= rules.skipLikes) return 'At or above like threshold';
  }
  if (rules.days) {
    const age = now - Date.parse(post.published);
    if (!Number.isFinite(age) || age < 0 || age > rules.days * 86400000) return 'Old or undated post';
  }
  return '';
}

export function validComment(value) {
  return value.trim().length >= 6 && value.length <= 180 &&
    !/[@#\p{C}]|https?:|www\.|\b\w+\.\w{2,}\b/iu.test(value);
}

export function attemptKey(owner, action, post) {
  return `${owner}:${action}:${['follow', 'unfollow'].includes(action) ? post.author : post.id}`;
}

export function attempts(owner, stored) {
  const rows = [];
  for (const [key, value] of Object.entries(stored)) {
    const [handle, action, target] = key.split(':');
    if (handle !== owner || !activityTypes.includes(action)) continue;
    // Version 1 recorded only a timestamp. These still count toward today's caps.
    const record = typeof value === 'number'
      ? { time: value, [action === 'follow' ? 'author' : 'id']: target }
      : value;
    rows.push({ ...record, key, action });
  }
  return rows.sort((a, b) => b.time - a.time);
}

export function usedToday(rows, action, now = new Date()) {
  return rows.filter((entry) => entry.action === action &&
    new Date(entry.time).toDateString() === now.toDateString()).length;
}

export function blocked(owner, action, post, comment, rules, rows) {
  if (rows.some((row) => row.key === attemptKey(owner, action, post))) return 'Previously attempted';
  if (usedToday(rows, action) >= rules[`${action}Cap`]) return `Daily ${action} limit`;
  if (action === 'comment') {
    if (rules.commentDays && rows.some((row) => row.action === 'comment' && row.author === post.author &&
        row.time > Date.now() - rules.commentDays * 86400000)) return 'Creator comment cooldown';
    const normalize = (value) => value.toLowerCase().replace(/\s+/g, ' ').trim();
    if (comment && rows.some((row) => row.comment && normalize(row.comment) === normalize(comment))) return 'Repeated comment';
  }
  return '';
}

export function csv(rows) {
  const quote = (value = '') => {
    const text = String(value).replace(/"/g, '""');
    return `"${/^\s*[=+@-]/.test(text) ? "'" : ''}${text}"`;
  };
  return ['Time (UTC),Creator,Post ID,Action,Result,Comment', ...rows.map((entry) =>
    [new Date(entry.time).toISOString(), entry.author, entry.id, entry.action,
      entry.confirmed ? 'Observed' : 'Unconfirmed', entry.comment].map(quote).join(',')
  )].join('\r\n');
}
