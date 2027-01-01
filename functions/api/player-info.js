// Full stats for one player (called by the Player Searcher page for each result card).
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120' };
const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', accept: 'application/json' };
async function rb(url) {
  try {
    const r = await fetch(url, { headers: UA, cf: { cacheTtl: 120, cacheEverything: true } });
    let body = null; try { body = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, body };
  } catch { return { ok: false, status: 0, body: null }; }
}
const num = (r) => (r.ok && r.body && typeof r.body.count === 'number' ? r.body.count : null);

export async function onRequestGet({ request }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^\d{1,12}$/.test(id)) return out({ error: 'Bad user id.' }, 400);
  const [d, fr, fo, fg] = await Promise.all([
    rb(`https://users.roblox.com/v1/users/${id}`),
    rb(`https://friends.roblox.com/v1/users/${id}/friends/count`),
    rb(`https://friends.roblox.com/v1/users/${id}/followers/count`),
    rb(`https://friends.roblox.com/v1/users/${id}/followings/count`),
  ]);
  const b = d.ok && d.body ? d.body : {};
  return out({
    id: Number(id), username: b.name || null, displayName: b.displayName || null, banned: !!b.isBanned, verified: !!b.hasVerifiedBadge,
    created: b.created || null, description: b.description || '',
    friends: num(fr), followers: num(fo), following: num(fg),
  });
}
