// Runs in Chrome's isolated world. Each call is synchronous: no delayed clicks
// survive a stopped session or a closed panel.
export function feed(command, args) {
  const all = (root, selector) => [...root.querySelectorAll(selector)];
  const shown = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const only = (items) => (items.length === 1 ? items[0] : null);
  const text = (el) => el.innerText.trim();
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
  if (all(document, '[role="dialog"], [role="alertdialog"], dialog[open]').some(shown) ||
      all(document, '[role="alert"], [role="status"], [aria-live="assertive"]').some((el) =>
        shown(el) && /try again|restrict|blocked|failed|error|limit|slow down|couldn.t|suspicious/i.test(text(el)))) {
    return error('Check the Instagram prompt or error before continuing.');
  }

  const accounts = all(document, 'a[href]').filter((a) =>
    shown(a) && !a.closest('article, [role="article"], main, [role="main"]') && handle(a) &&
    (text(a) === 'Profile' || a.getAttribute('aria-label') === 'Profile' || a.title === 'Profile' ||
      a.querySelector('img[alt="Profile"], svg[aria-label="Profile"]') ||
      a.querySelector('img[alt*="profile picture" i]')?.alt.toLowerCase() === `${handle(a)}'s profile picture` &&
      a.closest('nav, [role="navigation"]'))
  ).map(handle);
  const owner = only([...new Set(accounts)]);
  if (!owner) return error('Cannot identify the account. Use the English Instagram home feed with the Profile link visible.');
  if (command !== 'account' && args.owner !== owner) return error('Instagram account changed. Start a new session.');

  // Some layouts put the accessible name on the button instead of its SVG.
  // A nested icon and button with the same label count as one control.
  function iconButton(controls, names) {
    const matches = [];
    for (const button of controls) {
      const svg = button.querySelector('svg');
      const marker = svg || button;
      if (marker.getBoundingClientRect().width < 20 || !shown(marker)) continue;
      const labels = [button, svg].map((el) => el?.getAttribute('aria-label')).filter((name) => names.includes(name));
      if (labels.length && marker.closest('button, [role="button"]') === button) {
        matches.push({ button, label: only([...new Set(labels)]) });
      }
    }
    return only(matches);
  }

  function read(article) {
    const links = all(article, 'a[href]').filter(shown);
    const permalinks = links.map((a) => path(a).match(/^\/(?:([\w.]+)\/)?(?:p|reel|tv)\/([\w-]+)\/?$/)).filter(Boolean);
    const id = only([...new Set(permalinks.map((match) => match[2]))]);
    const authorLink = links.find((a) => handle(a) && text(a).toLowerCase() === handle(a));
    const author = authorLink && handle(authorLink);
    if (!id || !author || author === owner || /^(Sponsored|Paid partnership.*)$/im.test(text(article))) return;
    if (permalinks.some(([, name]) => name && name.toLowerCase() !== author)) return;
    const controls = buttons(article);
    const heart = iconButton(controls, ['Like', 'Unlike']);
    if (!heart?.label || !before(authorLink, heart.button)) return;
    const like = heart.button;
    const media = all(article, 'img, video').find((el) => shown(el) && el.getBoundingClientRect().width >= 180);
    const boundary = media || like;
    const headerLinks = links.filter((a) => before(a, boundary) && handle(a));
    if (!before(authorLink, boundary) || headerLinks.some((a) => handle(a) !== author)) return;
    // Not all feed variants have a semantic header. Only trust a Follow
    // control grouped with this single author, separate from the media.
    let header = authorLink;
    while (header.parentElement !== article && !header.parentElement.contains(boundary)) {
      header = header.parentElement;
    }
    // Comment hearts can have exactly the same label and dimensions. Post
    // actions must precede caption/comment usernames and follow the media.
    const firstRow = links.find((a) => !header.contains(a) && before(media || authorLink, a) && handle(a));
    if ((media && !before(media, like)) || (firstRow && !before(like, firstRow))) return;
    const bookmark = iconButton(controls.filter((el) =>
      before(like, el) && (!firstRow || before(el, firstRow))
    ), ['Save', 'Remove', 'Unsave']);
    const save = bookmark?.button;
    const follow = only(controls.filter((el) =>
      (text(el) || el.getAttribute('aria-label')) === 'Follow' && header.contains(el) && before(authorLink, el)
    ));
    const box = only(all(article, 'textarea[aria-label^="Add a comment" i], textarea[placeholder^="Add a comment" i]').filter(shown));
    const replies = links.filter((a) => before(like, a) && handle(a) && text(a).toLowerCase() === handle(a));
    const captionLink = replies.find((a) => handle(a) === author);
    const canComment = enabled(box) && !box.readOnly && !replies.some((a) => handle(a) === owner) &&
      !/\bView (?:all |more )?[\d,.KM]*\s*comments?\b/i.test(text(article));
    // The username can be wrapped in spans. Stop at the first container with
    // actual caption text, without taking in the comments below it.
    let caption = '';
    for (let el = captionLink?.parentElement; el && el !== article; el = el.parentElement) {
      if (el.querySelector('textarea, time') || replies.some((a) => a !== captionLink && el.contains(a))) break;
      caption = text(el).slice(author.length).trim();
      if (caption) break;
    }
    const description = media?.alt || '';
    const post = {
      id, author, caption, description,
      published: links.find((a) => path(a).replace(/\/$/, '').endsWith(`/${id}`) && a.querySelector('time[datetime]'))?.querySelector('time[datetime]').dateTime || '',
      like: Boolean(enabled(like) && heart.label === 'Like'),
      save: Boolean(enabled(save) && bookmark.label === 'Save'),
      follow: Boolean(enabled(follow)),
      comment: Boolean(canComment && !box.value),
    };
    return { article, post, header, heart, like, bookmark, save, follow, box, replies, canComment };
  }

  const articles = all(document, ':is(main, [role="main"]) :is(article, [role="article"])')
    .filter((el) => shown(el) && !el.parentElement.closest('article, [role="article"]'));
  const posts = articles.map(read).filter(Boolean);
  if (command === 'account') {
    const readable = posts.filter(({ post }) => post.caption || post.description);
    const counts = {};
    for (const action of ['like', 'save', 'follow', 'comment']) {
      counts[action] = readable.filter(({ post }) => post[action] && (action !== 'comment' || post.caption)).length;
    }
    return { owner, loaded: articles.length, readable: readable.length, counts };
  }
  if (!articles.length && command !== 'locate') return error('No posts found. Wait for the home feed to load and try again.');
  if (command === 'next') {
    const next = posts.find(({ article, post }) =>
      article.getBoundingClientRect().bottom > 80 && !args.seen.includes(post.id)
    );
    if (!next) {
      if (!posts.length && !args.seen.length) return error('Could not read the feed. Check the language and post controls.');
      window.scrollBy(0, innerHeight * 0.8);
      return { waiting: true };
    }
    next.article.scrollIntoView({ block: 'center', behavior: 'instant' });
    return { post: next.post };
  }

  const target = only(posts.filter(({ post }) => post.id === args.post.id && post.author === args.post.author));
  if (!target) return command === 'locate' ? { stale: true } : error('The post changed or disappeared. Check the feed.');
  const { post, article, header, heart, like, bookmark, save, follow, box, replies, canComment } = target;
  const changed = post.caption !== args.post.caption || post.description !== args.post.description ||
    post.published !== args.post.published;
  if (command === 'locate') {
    if (changed) return { stale: true };
    article.scrollIntoView({ block: 'center', behavior: 'instant' });
    return { post };
  }
  const bounds = article.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= innerHeight) return error('The post scrolled out of view.');
  const { action, comment } = args;
  if (command === 'verify') {
    if (action === 'like') return { confirmed: heart.label === 'Unlike' };
    if (action === 'save') return { confirmed: ['Remove', 'Unsave'].includes(bookmark?.label) };
    if (action === 'follow') {
      return { confirmed: !follow && buttons(header).some((el) => /^(Following|Requested)$/.test(text(el) || el.getAttribute('aria-label'))) };
    }
    const normalize = (s) => s.trim().replace(/\s+/g, ' ');
    return { confirmed: replies.some((a) => {
      if (handle(a) !== owner) return false;
      for (let el = a.parentElement; el && el !== article; el = el.parentElement) {
        if (replies.some((other) => other !== a && el.contains(other))) break;
        const reply = normalize(text(el).slice(owner.length));
        if (reply) return reply === normalize(comment);
      }
      return false;
    }) };
  }
  if (changed) {
    return error('Post content changed during analysis. Check the feed.');
  }
  if (command === 'draft' && post.comment) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(box, comment);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return { ready: true };
  }
  if (command !== 'click') return error('The comment field is no longer empty or available.');
  let control;
  if (action === 'like' && post.like) control = like;
  if (action === 'save' && post.save) control = save;
  if (action === 'follow' && post.follow) control = follow;
  if (action === 'comment' && canComment && box.value === comment) {
    control = only(buttons(box.closest('form') || article).filter((el) => text(el) === 'Post'));
  }
  if (!enabled(control) || !article.contains(control)) {
    return error('The action is no longer available. Check the post before continuing.');
  }
  control.click();
  return { clicked: true };
}
