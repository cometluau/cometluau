// Player Searcher: finds members of a Roblox group by user ID, username or display name.
// Runs on the server because Roblox's APIs refuse requests made straight from other websites' pages (CORS).
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; CometPlayerSearcher/1.0)', accept: 'application/json' };
const MAX = 24;   // how many players get the full stat treatment per search

async function rb(url, init = {}, ttl = 60) {
  const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, cf: { cacheTtl: init.method === 'POST' ? 0 : ttl, cacheEverything: init.method !== 'POST' } });
  let body = null; try { body = await r.json(); } catch {}
  return { ok: r.ok, status: r.status, body };
}
const num = (r, k) => (r.ok && r.body && typeof r.body[k] === 'number' ? r.body[k] : null);

// 1) Roblox's own group-member search (the URL you gave). Roblox may require a logged-in caller for it.
async function groupSearch(env, gid, q) {
  const headers = env.ROBLOX_COOKIE ? { cookie: '.ROBLOSECURITY=' + env.ROBLOX_COOKIE } : {};
  const r = await rb(`https://groups.roblox.com/v2/groups/${gid}/users/search?query=${encodeURIComponent(q)}&limit=100`, { headers }, 30);
  if (!r.ok || !r.body || !Array.isArray(r.body.data)) return { ok: false, status: r.status };
  const found = [];
  for (const m of r.body.data) {
    const u = m.user || m.member || m;
    const id = u.userId || u.id;
    if (!id) continue;
    found.push({ id, role: m.role ? { name: m.role.name, rank: m.role.rank } : null });
  }
  return { ok: true, found };
}

// 2) Fallback that needs no login: find matching users, then keep only the ones who are in the group.
async function fallbackSearch(gid, q) {
  const ids = new Set();
  if (/^\d{1,12}$/.test(q)) ids.add(Number(q));
  const exact = await rb('https://users.roblox.com/v1/usernames/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usernames: [q], excludeBannedUsers: false }) });
  if (exact.ok && exact.body && exact.body.data) exact.body.data.forEach((u) => ids.add(u.id));
  const fuzzy = await rb(`https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(q)}&limit=25`, {}, 60);
  if (fuzzy.ok && fuzzy.body && fuzzy.body.data) fuzzy.body.data.forEach((u) => ids.add(u.id));
  const list = [...ids].slice(0, 40);
  const found = [];
  await Promise.all(list.map(async (id) => {
    const g = await rb(`https://groups.roblox.com/v2/users/${id}/groups/roles?includeLocked=true`, {}, 60);
    const hit = g.ok && g.body && Array.isArray(g.body.data) ? g.body.data.find((x) => x.group && x.group.id === Number(gid)) : null;
    if (hit) found.push({ id, role: hit.role ? { name: hit.role.name, rank: hit.role.rank } : null });
  }));
  return { found, checked: list.length };
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const gid = (u.searchParams.get('group') || '').trim();
  const q = (u.searchParams.get('q') || '').trim().slice(0, 60);
  if (!/^\d{1,12}$/.test(gid)) return out({ error: 'Enter a numeric group ID.' }, 400);
  if (q.length < 1) return out({ error: 'Enter a user ID, username or display name.' }, 400);

  const grp = await rb(`https://groups.roblox.com/v1/groups/${gid}`, {}, 300);
  if (grp.status === 400 || grp.status === 404) return out({ error: 'That group does not exist.' }, 404);
  const group = grp.ok && grp.body ? { id: Number(gid), name: grp.body.name, memberCount: grp.body.memberCount, url: `https://www.roblox.com/communities/${gid}` } : { id: Number(gid), name: null, memberCount: null, url: `https://www.roblox.com/communities/${gid}` };

  let via = 'group-search', res = await groupSearch(env, gid, q), note = null;
  if (!res.ok) {
    via = 'lookup';
    const fb = await fallbackSearch(gid, q);
    res = { ok: true, found: fb.found };
    if (!fb.checked && grp.status === 429) return out({ error: 'Roblox is rate limiting this server. Wait a minute and try again.' }, 429);
    note = 'Roblox only allows its member search for logged-in callers, so this used a lookup instead. Display names are matched through Roblox user search.';
  }
  // Numeric search that the group search missed: always try the exact ID too.
  if (via === 'group-search' && /^\d{1,12}$/.test(q) && !res.found.some((f) => f.id === Number(q))) {
    const g = await rb(`https://groups.roblox.com/v2/users/${q}/groups/roles?includeLocked=true`, {}, 60);
    const hit = g.ok && g.body && Array.isArray(g.body.data) ? g.body.data.find((x) => x.group && x.group.id === Number(gid)) : null;
    if (hit) res.found.push({ id: Number(q), role: hit.role ? { name: hit.role.name, rank: hit.role.rank } : null });
  }

  const total = res.found.length;
  const picked = res.found.slice(0, MAX);
  const ids = picked.map((f) => f.id);
  if (!ids.length) return out({ group, via, note, total: 0, players: [] });

  const [thumbs, basics] = await Promise.all([
    rb(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${ids.join(',')}&size=150x150&format=Png&isCircular=false`, {}, 300),
    rb('https://users.roblox.com/v1/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userIds: ids, excludeBannedUsers: false }) }),
  ]);
  const thumb = {}; if (thumbs.ok && thumbs.body && thumbs.body.data) thumbs.body.data.forEach((t) => { if (t.state === 'Completed') thumb[t.targetId] = t.imageUrl; });
  const basic = {}; if (basics.ok && basics.body && basics.body.data) basics.body.data.forEach((b) => (basic[b.id] = b));

  const players = await Promise.all(picked.map(async (f) => {
    const [d, fr, fo, fg] = await Promise.all([
      rb(`https://users.roblox.com/v1/users/${f.id}`, {}, 120),
      rb(`https://friends.roblox.com/v1/users/${f.id}/friends/count`, {}, 120),
      rb(`https://friends.roblox.com/v1/users/${f.id}/followers/count`, {}, 120),
      rb(`https://friends.roblox.com/v1/users/${f.id}/followings/count`, {}, 120),
    ]);
    const b = d.ok && d.body ? d.body : basic[f.id] || {};
    return {
      id: f.id, username: b.name || null, displayName: b.displayName || null, verified: !!b.hasVerifiedBadge,
      banned: !!b.isBanned, created: b.created || null, description: b.description || '',
      avatar: thumb[f.id] || null, role: f.role,
      friends: num(fr, 'count'), followers: num(fo, 'count'), following: num(fg, 'count'),
      profile: `https://www.roblox.com/users/${f.id}/profile`,
    };
  }));
  return out({ group, via, note, total, shown: players.length, players });
}
