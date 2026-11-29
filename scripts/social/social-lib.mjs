// Pure helpers for scripts/social/post.mjs (no network, no file access), so they can be tested.

export const LIMITS = { bluesky: 300, mastodon: 500 };
export const PLATFORMS = Object.keys(LIMITS);
export const MAX_PER_PLATFORM_PER_DAY = 1;

const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;

/** Length as Bluesky counts it (graphemes). Mastodon counts a URL as 23 chars; we use graphemes for both, which is stricter. */
export function textLength(text) {
  return seg ? [...seg.segment(text)].length : [...text].length;
}

/** Returns a list of problems with a queued post; empty means it is valid. */
export function validatePost(post) {
  const errs = [];
  if (!post.id) errs.push("missing id");
  if (!post.text || !post.text.trim()) errs.push("missing text");
  if (!post.game) errs.push("missing game");
  if (!Array.isArray(post.platforms) || post.platforms.length === 0) errs.push("missing platforms");
  for (const p of post.platforms ?? []) {
    if (!PLATFORMS.includes(p)) errs.push(`unknown platform ${p}`);
    else if (post.text && textLength(post.text) > LIMITS[p]) errs.push(`${p}: ${textLength(post.text)} > ${LIMITS[p]} characters`);
  }
  if (post.image && !post.alt) errs.push("image needs alt text");
  if (!post.after || Number.isNaN(Date.parse(post.after))) errs.push("missing or bad `after` date");
  return errs;
}

/** Log is an array of { id, platform, at, url }. */
export function alreadyPosted(log, id, platform) {
  return log.some((e) => e.id === id && e.platform === platform);
}

function sameDay(a, b) {
  return a.slice(0, 10) === b.slice(0, 10);
}

/**
 * Which (post, platform) pairs should go out now: due, not yet sent, valid,
 * and at most MAX_PER_PLATFORM_PER_DAY per platform per UTC day (counting what is already logged).
 * Queue order is priority order.
 */
export function pickDue(queue, log, nowIso, enabled = PLATFORMS) {
  const out = [];
  const perPlatform = Object.fromEntries(enabled.map((p) => [p, log.filter((e) => e.platform === p && sameDay(e.at, nowIso)).length]));
  for (const post of queue) {
    if (validatePost(post).length) continue;
    if (Date.parse(post.after) > Date.parse(nowIso)) continue;
    for (const platform of post.platforms) {
      if (!enabled.includes(platform)) continue;
      if (alreadyPosted(log, post.id, platform)) continue;
      if (perPlatform[platform] >= MAX_PER_PLATFORM_PER_DAY) continue;
      perPlatform[platform] += 1;
      out.push({ post, platform });
    }
  }
  return out;
}

/** Bluesky needs byte offsets for link facets. */
export function linkFacets(text) {
  const enc = new TextEncoder();
  const facets = [];
  for (const m of text.matchAll(/https?:\/\/[^\s)]+/g)) {
    const start = enc.encode(text.slice(0, m.index)).length;
    const end = start + enc.encode(m[0]).length;
    facets.push({ index: { byteStart: start, byteEnd: end }, features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }] });
  }
  return facets;
}

/** Bluesky image embeds take JPEG, PNG or WebP, not GIF. */
export function blueskyCanEmbed(path) {
  return /\.(png|jpe?g|webp)$/i.test(path ?? "");
}
