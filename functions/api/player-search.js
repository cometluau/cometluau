// Player Searcher: finds members of a Roblox group by user ID, username or display name.
// Runs on the server because Roblox's APIs refuse requests made straight from other websites' pages (CORS).
const H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', accept: 'application/json' };
const MAX_PLAYERS = 100;   // matches returned per search (full stats load per card afterwards)
const MAX_SCAN_PAGES = 20; // public member list: 20 pages x 100 = first 2,000 members
// Cloudflare limits how many outside requests one call may make (50 on the free plan), so everything below stays well under that.

async function rb(url, init = {}, ttl = 60) {
  try {
    const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, cf: { cacheTtl: init.method === 'POST' ? 0 : ttl, cacheEverything: init.method !== 'POST' } });
    let body = null; try { body = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, body };
  } catch (e) { return { ok: false, status: 0, body: null }; }
}
const errText = (r) => (r.body && Array.isArray(r.body.errors) && r.body.errors[0] && r.body.errors[0].message) || '';
const cleanCookie = (v) => String(v || '').replace(/\s+/g, '').replace(/^["']+|["']+$/g, '').replace(/^\.ROBLOSECURITY=/i, '').replace(/;$/, '');
const roleOf = (roles) => { const r = Array.isArray(roles) && roles[0] ? roles[0] : null; return r ? { name: r.name, rank: r.rank } : null; };

// 1) Roblox's own group-member search (the URL you use in your browser). Needs a logged-in caller.
async function groupSearch(env, gid, q) {
  const cookie = cleanCookie(env.ROBLOX_COOKIE);
  const headers = cookie ? { cookie: '.ROBLOSECURITY=' + cookie } : {};
  const found = []; let cursor = '', totalResults = null;
  for (let page = 0; page < 3; page++) {
    const url = `https://groups.roblox.com/v2/groups/${gid}/users/search?query=${encodeURIComponent(q)}&limit=100${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`;
    const r = await rb(url, { headers }, 0);
    if (!r.ok || !r.body || !Array.isArray(r.body.data)) return { ok: false, status: r.status, message: errText(r), hadCookie: !!cookie };
    totalResults = r.body.totalResults ?? totalResults;
    for (const m of r.body.data) {
      const u = m.user || m.member || m;
      const id = u.userId || u.id;
      if (!id) continue;
      found.push({ id, username: u.username || u.name || null, displayName: u.displayName || null, verified: !!u.hasVerifiedBadge, role: roleOf(m.roles) || (m.role ? { name: m.role.name, rank: m.role.rank } : null) });
    }
    cursor = r.body.nextPageCursor || '';
    if (!cursor) break;
  }
  return { ok: true, found, totalResults };
}

// 2) Fallback that needs no login.
//    a) exact username / numeric id / Roblox user search, each checked for group membership;
//    b) a scan of the group's public member list, matching username or display name.
async function fallbackSearch(env, gid, q, memberCount) {
  const ck = cleanCookie(env.ROBLOX_COOKIE); const auth = ck ? { cookie: '.ROBLOSECURITY=' + ck } : {};
  const map = new Map();
  const ql = q.toLowerCase();
  const isId = /^\d{1,12}$/.test(q);
  // b) scan members (sequential, cursor based)
  let cursor = '', scanned = 0, pages = 0, complete = false, blocked = null;
  for (; pages < MAX_SCAN_PAGES; pages++) {
    let r = null;
    for (const lim of [100, 50, 25]) {
      r = await rb(`https://groups.roblox.com/v1/groups/${gid}/roles`.replace('/roles', '/users') + `?limit=${lim}&sortOrder=Asc${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`, { headers: auth }, ck ? 0 : 120);
      if (r.ok || r.status !== 400) break;
    }
    if (!r.ok || !r.body || !Array.isArray(r.body.data)) { blocked = r.status + (errText(r) ? ': ' + errText(r) : ''); break; }
    for (const m of r.body.data) {
      const u = m.user || m; scanned++;
      const id = u.userId || u.id; if (!id) continue;
      const un = String(u.username || u.name || ''), dn = String(u.displayName || '');
      if ((isId && String(id) === q) || un.toLowerCase().includes(ql) || dn.toLowerCase().includes(ql)) {
        map.set(id, { id, username: un || null, displayName: dn || null, verified: !!u.hasVerifiedBadge, role: m.role ? { name: m.role.name, rank: m.role.rank } : null });
      }
    }
    cursor = r.body.nextPageCursor || '';
    if (!cursor) { complete = true; break; }
  }
  // a) cheap direct lookups (also catches members beyond the scanned part)
  const ids = new Set();
  if (isId) ids.add(Number(q));
  const exact = await rb('https://users.roblox.com/v1/usernames/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usernames: [q], excludeBannedUsers: false }) });
  if (exact.ok && exact.body && exact.body.data) exact.body.data.forEach((u) => ids.add(u.id));
  if (!complete) {
    const fuzzy = await rb(`https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(q)}&limit=25`, {}, 60);
    if (fuzzy.ok && fuzzy.body && fuzzy.body.data) fuzzy.body.data.forEach((u) => ids.add(u.id));
  }
  const todo = [...ids].filter((id) => !map.has(id)).slice(0, 12);
  await Promise.all(todo.map(async (id) => {
    const g = await rb(`https://groups.roblox.com/v2/users/${id}/groups/roles?includeLocked=true`, {}, 60);
    const hit = g.ok && g.body && Array.isArray(g.body.data) ? g.body.data.find((x) => x.group && x.group.id === Number(gid)) : null;
    if (hit) map.set(id, { id, username: null, displayName: null, verified: false, role: hit.role ? { name: hit.role.name, rank: hit.role.rank } : null });
  }));
  return { found: [...map.values()], scanned, complete, blocked, memberCount };
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const gid = (u.searchParams.get('group') || '').trim();
  const q = (u.searchParams.get('q') || '').trim().slice(0, 60);
  if (!/^\d{1,12}$/.test(gid)) return out({ error: 'Enter a numeric group ID.' }, 400);
  if (q.length < 1) return out({ error: 'Enter a user ID, username or display name.' }, 400);

  const grp = await rb(`https://groups.roblox.com/v1/groups/${gid}`, {}, 300);
  if (grp.status === 400 || grp.status === 404) return out({ error: 'That group does not exist.' }, 404);
  const group = { id: Number(gid), name: grp.ok && grp.body ? grp.body.name : null, memberCount: grp.ok && grp.body ? grp.body.memberCount : null, url: `https://www.roblox.com/communities/${gid}` };

  let via = 'group-search', note = null, found = [], total = 0;
  const gs = await groupSearch(env, gid, q);
  if (gs.ok) {
    found = gs.found;
    // a numeric search that Roblox's search missed: check that exact id too
    if (/^\d{1,12}$/.test(q) && !found.some((f) => f.id === Number(q))) {
      const g = await rb(`https://groups.roblox.com/v2/users/${q}/groups/roles?includeLocked=true`, {}, 60);
      const hit = g.ok && g.body && Array.isArray(g.body.data) ? g.body.data.find((x) => x.group && x.group.id === Number(gid)) : null;
      if (hit) found.push({ id: Number(q), username: null, displayName: null, verified: false, role: hit.role ? { name: hit.role.name, rank: hit.role.rank } : null });
    }
  } else {
    via = 'fallback';
    const fb = await fallbackSearch(env, gid, q, group.memberCount);
    found = fb.found;
    let why;
    if (!gs.hadCookie) why = 'no ROBLOX_COOKIE secret is set on the site';
    else if (gs.status === 403 && /permission/i.test(gs.message || '')) why = `the login account is not allowed to see this group's member list (HTTP 403). The burner account must JOIN the group (and be accepted) — Roblox only shows this list to members when the group restricts it`;
    else if (gs.status === 401 || gs.status === 403) why = `Roblox rejected the login cookie (HTTP ${gs.status}${gs.message ? ': ' + gs.message : ''}). It may be expired, or Roblox may refuse it when used from a server. Create a fresh cookie from the burner account and update the secret`;
    else if (gs.status === 429) why = 'Roblox is rate limiting this server';
    else why = `Roblox's member search answered HTTP ${gs.status || 'no response'}${gs.message ? ': ' + gs.message : ''}`;
    const cover = fb.blocked ? `the group's public member list was not available (HTTP ${fb.blocked})` : fb.complete ? `checked all ${fb.scanned.toLocaleString()} members` : `checked the first ${fb.scanned.toLocaleString()}${group.memberCount ? ' of ' + group.memberCount.toLocaleString() : ''} members`;
    note = `Roblox's own member search was not used because ${why}. Used the public member list instead (${cover}).`;
    if (!fb.complete && !fb.blocked && !found.length) note += ' A player further down a very large group may not be found this way.';
  }

  // put exact matches first
  const ql = q.toLowerCase();
  const score = (f) => (String(f.id) === q ? 0 : (f.username || '').toLowerCase() === ql ? 0 : (f.displayName || '').toLowerCase() === ql ? 1 : 2);
  found.sort((a, b) => score(a) - score(b) || a.id - b.id);
  total = found.length;
  const picked = found.slice(0, MAX_PLAYERS);
  const ids = picked.map((f) => f.id);
  if (!ids.length) return out({ group, via, note, total: 0, shown: 0, players: [] });

  const [thumbs, basics] = await Promise.all([
    rb(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${ids.join(',')}&size=150x150&format=Png&isCircular=false`, {}, 300),
    rb('https://users.roblox.com/v1/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userIds: ids, excludeBannedUsers: false }) }),
  ]);
  const thumb = {}; if (thumbs.ok && thumbs.body && thumbs.body.data) thumbs.body.data.forEach((t) => { if (t.state === 'Completed') thumb[t.targetId] = t.imageUrl; });
  const basic = {}; if (basics.ok && basics.body && basics.body.data) basics.body.data.forEach((b) => (basic[b.id] = b));

  const players = picked.map((f) => {
    const b = basic[f.id] || {};
    return {
      id: f.id, username: b.name || f.username, displayName: b.displayName || f.displayName, verified: !!(b.hasVerifiedBadge || f.verified),
      avatar: thumb[f.id] || null, role: f.role, profile: `https://www.roblox.com/users/${f.id}/profile`,
    };
  });
  return out({ group, via, note, total, shown: players.length, players });
}
