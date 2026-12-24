import { startEffects } from '/js/effects.js';
export const $ = (s, r = document) => r.querySelector(s);
const KW = new Set('and break do else elseif end for function goto if in local not or repeat return then until while continue'.split(' '));
const CONST = new Set(['true', 'false', 'nil']);
const BUILTIN = new Set('print warn error assert pairs ipairs next select type typeof tostring tonumber pcall xpcall require loadstring load setmetatable getmetatable rawget rawset rawequal rawlen unpack tick time wait spawn delay task game workspace script shared _G _VERSION Instance Vector3 Vector2 CFrame Color3 BrickColor UDim UDim2 Enum TweenInfo Rect Ray Random string table math os coroutine bit32 utf8 debug buffer getgenv getrenv getfenv setfenv getrawmetatable setreadonly hookfunction hookmetamethod newcclosure checkcaller request readfile writefile isfile'.split(' '));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sp = (c, s) => '<span class="' + c + '">' + esc(s) + '</span>';

export function highlight(src) {
  const n = src.length;
  let i = 0, out = '', prev = '', depth = 0;
  while (i < n) {
    const ch = src[i];
    const head = src.slice(i, i + 48);
    if (ch === '-' && src[i + 1] === '-') {
      const m = /^--\[(=*)\[/.exec(head);
      let end;
      if (m) {
        const close = ']' + m[1] + ']';
        const k = src.indexOf(close, i + m[0].length);
        end = k < 0 ? n : k + close.length;
      } else {
        const k = src.indexOf('\n', i);
        end = k < 0 ? n : k;
      }
      out += sp('c', src.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < n && src[j] !== ch && src[j] !== '\n') {
        if (src[j] === '\\') j++;
        j++;
      }
      if (src[j] === ch) j++;
      if (j > n) j = n;
      out += sp('s', src.slice(i, j));
      prev = 'str';
      i = j;
      continue;
    }
    if (ch === '[') {
      const m = /^\[(=*)\[/.exec(head);
      if (m) {
        const close = ']' + m[1] + ']';
        const k = src.indexOf(close, i + m[0].length);
        const end = k < 0 ? n : k + close.length;
        out += sp('s', src.slice(i, end));
        prev = 'str';
        i = end;
        continue;
      }
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || '') && prev !== 'id' && prev !== ')' && prev !== ']')) {
      const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9]+)?|\.[0-9][0-9_]*(?:[eE][+-]?[0-9]+)?)/.exec(head);
      if (m) {
        out += sp('n', m[0]);
        prev = 'num';
        i += m[0].length;
        continue;
      }
    }
    if (/[A-Za-z_]/.test(ch)) {
      const w = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i, i + 80))[0];
      i += w.length;
      const after = /^\s*(?:\(|"|'|\[=*\[|\{)/.test(src.slice(i, i + 12));
      const member = prev === '.' || prev === ':';
      if (!member && KW.has(w)) { out += sp('k', w); prev = 'kw:' + w; }
      else if (!member && CONST.has(w)) { out += sp('t', w); prev = 'id'; }
      else if (prev === 'kw:function') { out += sp('f', w); prev = 'id'; }
      else if (member) { out += sp(after ? 'f' : 'p', w); prev = 'id'; }
      else if (BUILTIN.has(w)) { out += sp(after ? 'f' : 'b', w); prev = 'id'; }
      else if (after) { out += sp('f', w); prev = 'id'; }
      else { out += esc(w); prev = 'id'; }
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') {
      out += sp('d' + (depth % 3), ch);
      depth++;
      prev = ch;
      i++;
      continue;
    }
    if (ch === ')' || ch === '}' || ch === ']') {
      depth = Math.max(0, depth - 1);
      out += sp('d' + (depth % 3), ch);
      prev = ch;
      i++;
      continue;
    }
    if (ch === '.' && src.startsWith('...', i)) { out += sp('o', '...'); prev = 'op'; i += 3; continue; }
    if (ch === '.' && src[i + 1] === '.') { out += sp('o', '..'); prev = 'op'; i += 2; continue; }
    if (/[+\-*\/%^#=<>~.:,;|&?!@]/.test(ch)) { out += sp('o', ch); prev = ch; i++; continue; }
    out += esc(ch);
    if (!/\s/.test(ch)) prev = ch;
    i++;
  }
  return out;
}

export function codeBox(src) {
  const n = src.split('\n').length;
  return `<div class="codebox"><pre class="gutter">${Array.from({ length: n }, (_, i) => i + 1).join('\n')}</pre><pre><code>${highlight(src)}</code></pre></div>`;
}

export function editor(host) {
  host.classList.add('ed');
  host.innerHTML = '<pre class="ed-hl" aria-hidden="true"><code></code></pre><textarea class="ed-ta" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Lua source"></textarea>';
  const pre = host.querySelector('pre');
  const code = host.querySelector('code');
  const ta = host.querySelector('textarea');
  const sync = () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; };
  const paint = () => { code.innerHTML = highlight(ta.value) + '\n'; sync(); };
  ta.addEventListener('input', paint);
  ta.addEventListener('scroll', sync);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      ta.setRangeText('\t', ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
  });
  paint();
  return { get: () => ta.value, set: (v) => { ta.value = v; ta.scrollTop = 0; ta.scrollLeft = 0; paint(); } };
}

export function toast(msg, err = false) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; box.append(t);
  setTimeout(() => t.remove(), 3500);
}
export async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); if (btn) { const o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => (btn.textContent = o), 1500); } }
  catch { toast('Copy failed', true); }
}
export function confirmDialog(message) {
  return new Promise((res) => {
    const d = document.createElement('dialog');
    d.innerHTML = '<p></p><div class="row"><button class="btn danger" value="y">Confirm</button><button class="btn ghost" value="n">Cancel</button></div>';
    d.querySelector('p').textContent = message;
    d.addEventListener('click', (e) => { if (e.target.value) { d.close(); res(e.target.value === 'y'); d.remove(); } });
    d.addEventListener('cancel', () => { res(false); d.remove(); });
    document.body.append(d); d.showModal();
  });
}
export async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
  const data = await r.json().catch(() => null);
  if (!r.ok || data === null) {
    const msg = (data && data.error) || (r.status === 404 ? 'The server API was not found. Make sure the functions folder is deployed with the site.' : 'Request failed (' + r.status + ').');
    const e = new Error(msg); e.status = r.status; throw e;
  }
  return data;
}

function fx() {
  const glow = $('.glow');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cur = null;
  document.addEventListener('pointermove', (e) => {
    if (glow) glow.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
    const p = e.target.closest ? e.target.closest('.card') : null;
    if (cur && cur !== p) cur.style.transform = '';
    cur = p;
    if (!p) return;
    const r = p.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    p.style.setProperty('--mx', x + 'px');
    p.style.setProperty('--my', y + 'px');
    if (!calm && !p.querySelector('textarea,input,select,.ed,.codebox,.list')) {
      p.style.transform = 'perspective(1000px) rotateX(' + (y / r.height - 0.5) * -7 + 'deg) rotateY(' + (x / r.width - 0.5) * 7 + 'deg) translateY(-4px)';
    }
  });
  document.documentElement.addEventListener('pointerleave', () => { if (cur) cur.style.transform = ''; cur = null; });
}

const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
const PREV = '<svg viewBox="0 0 24 24"><path d="M18 5l-9 7 9 7zM7 5H5v14h2z"/></svg>';
const NEXT = '<svg viewBox="0 0 24 24"><path d="M6 5l9 7-9 7zM17 5h2v14h-2z"/></svg>';
const VOL = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 010 7l-1.4-1.4a3 3 0 000-4.2zM18.8 5.7a9 9 0 010 12.6l-1.4-1.4a7 7 0 000-9.8z"/></svg>';
const MUTE = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9.6l1.4-1.4 2.1 2.1 2.1-2.1L23 9.6 20.9 11.7 23 13.8l-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1z"/></svg>';


export const VIS_TEXT = {
  private: 'Private: the raw link only works when loaded by a script (HttpGet). Browsers see "-- Access denied. This link only works when loaded by a script."',
  public: 'Public: anyone can open the raw link and read the source.',
};
export function seg(name, value = 'private') {
  const c = (v) => (v === value ? ' checked' : '');
  return `<div class="seg" role="radiogroup" aria-label="Raw link access"><input type="radio" name="${name}" id="${name}-private" value="private"${c('private')}><label for="${name}-private">Private</label><input type="radio" name="${name}" id="${name}-public" value="public"${c('public')}><label for="${name}-public">Public</label></div><p class="muted visnote" id="${name}-note"></p>`;
}
export function segGet(name) { const r = document.querySelector(`input[name="${name}"]:checked`); return r ? r.value : 'private'; }
export function segSet(name, v) {
  const r = document.querySelector(`input[name="${name}"][value="${v}"]`);
  if (r) r.checked = true;
  const n = document.getElementById(name + '-note'); if (n) n.textContent = VIS_TEXT[segGet(name)];
}
export function segInit(name, v = 'private') {
  document.querySelectorAll(`input[name="${name}"]`).forEach((r) => r.addEventListener('change', () => segSet(name, segGet(name))));
  segSet(name, v);
}


const GESTURES = ['pointerup', 'click', 'touchend', 'keydown'];
const GH = { repo: 'cometluau/cometluau', branch: 'main', dir: 'public/music' };
const AUDIO = /\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|webm)$/i;
const toTrack = (file) => ({ name: decodeURIComponent(file).replace(AUDIO, '').replace(/[_-]+/g, ' ').trim(), url: '/music/' + encodeURIComponent(file) });
async function fromPlaylist() {
  try {
    const r = await fetch('/music/playlist.json', { cache: 'no-cache' });
    if (!r.ok) return [];
    const l = await r.json();
    return Array.isArray(l) ? l.filter((t) => t && AUDIO.test(t.file || '')).map((t) => toTrack(t.file)) : [];
  } catch { return []; }
}
async function fromApi() {
  try { const d = await Promise.race([api('/api/music'), wait(6000).then(() => ({}))]); return d.tracks || []; } catch { return []; }
}
async function fromGithub() {
  try {
    const c = JSON.parse(sessionStorage.getItem('cm_gh') || 'null');
    if (c && Date.now() - c.t < 600000) return c.list;
  } catch {}
  try {
    const r = await fetch(`https://api.github.com/repos/${GH.repo}/contents/${GH.dir}?ref=${GH.branch}`, { headers: { accept: 'application/vnd.github+json' } });
    if (!r.ok) return [];
    const files = await r.json();
    const list = (Array.isArray(files) ? files : []).filter((f) => f.type === 'file' && AUDIO.test(f.name)).sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })).map((f) => toTrack(f.name));
    try { sessionStorage.setItem('cm_gh', JSON.stringify({ t: Date.now(), list })); } catch {}
    return list;
  } catch { return []; }
}
const isMain = (t) => /^comet\.[a-z0-9]+$/i.test(decodeURIComponent(String(t.url).split('/').pop()));
const pinMain = (l) => [...l.filter(isMain), ...l.filter((t) => !isMain(t))];
async function loadTracks() {
  let t = await fromPlaylist();
  if (!t.length) t = await fromApi();
  if (!t.length) t = await fromGithub();
  return pinMain(t);
}

const LOOP = '<svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2zM17 17H7v-3l-4 4 4 4v-3h12v-6h-2z"/></svg>';
const ARR = '<svg viewBox="0 0 24 24"><path d="M12 4l-8 8h5v8h6v-8h5z"/></svg>';
const LYR = '<svg viewBox="0 0 24 24"><path d="M4 6h10v2H4zM4 11h8v2H4zM4 16h10v2H4zM16 4v10.3A3 3 0 1018 17V8h3V4z"/></svg>';

const tsec = (m, sec) => (+m) * 60 + parseFloat(String(sec).replace(':', '.'));
export function parseLrc(text) {
  let off = 0; const lines = [];
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const o = raw.match(/^\[offset:\s*([+-]?\d+)\s*\]/i); if (o) { off = +o[1] / 1000; continue; }
    const m = raw.match(/^((?:\[\d+:\d+(?:[.:]\d+)?\])+)(.*)$/); if (!m) continue;
    const times = [...m[1].matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)].map((x) => tsec(x[1], x[2]));
    let body = m[2], words = null;
    if (/<\d+:\d+(?:[.:]\d+)?>/.test(body)) {
      words = [...body.matchAll(/<(\d+):(\d+(?:[.:]\d+)?)>([^<]*)/g)].map((x) => ({ t: tsec(x[1], x[2]), w: x[3] })).filter((x) => x.w.length);
      body = words.map((x) => x.w).join('');
    }
    for (const t of times) lines.push({ t, text: body.trim(), words: words && words.length ? words : null });
  }
  lines.sort((a, b) => a.t - b.t);
  lines.forEach((l) => { l.t += off; if (l.words) l.words.forEach((w) => (w.t += off)); });
  return lines;
}
async function fetchLyrics(url) {
  try {
    const r = await fetch(url.replace(/\.[^./]+$/, '.lrc'), { cache: 'no-cache' });
    if (!r.ok || /text\/html/i.test(r.headers.get('content-type') || '')) return [];
    return parseLrc(await r.text());
  } catch { return []; }
}
function lineProgress(l, end, t) {
  if (l.words) {
    const W = l.words, total = W.reduce((n, w) => n + w.w.length, 0) || 1; let before = 0;
    for (let i = 0; i < W.length; i++) {
      const ws = W[i].t, we = i + 1 < W.length ? W[i + 1].t : end;
      if (t < ws) return before / total;
      if (t < we) return (before + W[i].w.length * Math.min(1, (t - ws) / Math.max(0.05, we - ws))) / total;
      before += W[i].w.length;
    }
    return 1;
  }
  return Math.min(1, Math.max(0, (t - l.t) / Math.max(0.2, end - l.t)));
}


const THEME = `
.ll .lt{color:rgba(120,160,235,.36)}
.ll:hover .lt{color:rgba(160,200,255,.62)}
.ll.on{filter:drop-shadow(0 0 14px rgba(60,130,255,.65))}
.ll.on .lt{color:transparent;background:linear-gradient(90deg,#2f6bff 0,#6fb0ff calc(var(--p) * .45),#fff var(--p),rgba(120,160,235,.36) calc(var(--p) + 14%),rgba(120,160,235,.36) 100%);-webkit-background-clip:text;background-clip:text}
.lyrics{border-color:rgba(77,163,255,.55);background:linear-gradient(180deg,rgba(6,16,48,.9),rgba(4,10,34,.92))}
.lyr-jump{position:absolute;right:12px;bottom:12px;width:36px;height:36px;border-radius:50%;border:0;cursor:pointer;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#1f5fff,#4da3ff);box-shadow:0 8px 22px -6px rgba(31,95,255,.9);transition:transform .2s,filter .2s}
.lyr-jump:hover{transform:translateY(-2px);filter:brightness(1.15)}
.lyr-jump[hidden]{display:none}
.lyr-jump svg{width:18px;height:18px;fill:currentColor;transition:transform .25s}
.lyr-jump.down svg{transform:rotate(180deg)}
`;
function injectTheme() { if (document.getElementById('cm-theme')) return; const st = document.createElement('style'); st.id = 'cm-theme'; st.textContent = THEME; document.head.append(st); }
async function music() {
  injectTheme();
  const tracks = await loadTracks();
  if (!tracks.length) { console.warn('Comet: no music found. Check /api/music and that an audio file is in public/music.'); return { has: false }; }
  const ls = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let loopOn = ls('cm_loop', '0') === '1';
  let idx = 0;
  let paused = false;
  const a = new Audio();
  a.preload = 'auto';
  a.volume = Math.min(1, Math.max(0, parseFloat(ls('cm_vol', '0.5'))));
  a.muted = ls('cm_muted', '0') === '1';
  const box = document.createElement('div');
  box.className = 'player'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Music');
  box.innerHTML = '<button type="button" id="mb" aria-label="Previous track">' + PREV + '</button><button type="button" id="mp" aria-label="Play or pause"></button><button type="button" id="mx" aria-label="Next track">' + NEXT + '</button><button type="button" id="mr" aria-label="Repeat song" aria-pressed="false">' + LOOP + '</button><span class="tn" id="mn"></span><input id="ms" class="seek" type="range" min="0" max="1" step="0.1" value="0" aria-label="Song position"><span class="tt" id="mt">0:00 / 0:00</span><button type="button" id="ml" aria-label="Show lyrics" aria-pressed="false">' + LYR + '</button><button type="button" id="mm" aria-label="Mute"></button><input id="mv" class="vol" type="range" min="0" max="1" step="0.01" aria-label="Volume">';
  document.body.append(box);
  const panel = document.createElement('div'); panel.className = 'lyrics'; panel.hidden = true; panel.setAttribute('aria-label', 'Lyrics');
  panel.innerHTML = '<div class="lyr-scroll" id="lyr"></div><button type="button" class="lyr-jump" id="lj" aria-label="Jump to current lyric" hidden>' + ARR + '</button>';
  document.body.append(panel);
  const q = (id) => box.querySelector(id);
  const name = q('#mn'), pp = q('#mp'), mm = q('#mm'), mv = q('#mv'), ms = q('#ms'), mt = q('#mt');
  const fmt = (t) => { t = Math.max(0, Math.floor(Number.isFinite(t) ? t : 0)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec; };
  let dragging = false;
  const paint = () => { pp.innerHTML = a.paused ? PLAY : PAUSE; mm.innerHTML = a.muted ? MUTE : VOL; mv.value = a.volume; };
  const tick = () => {
    const d = Number.isFinite(a.duration) ? a.duration : 0;
    ms.max = d || 1;
    if (!dragging) ms.value = a.currentTime;
    mt.textContent = fmt(dragging ? +ms.value : a.currentTime) + ' / ' + fmt(d);
    ms.style.setProperty('--p', d ? ((dragging ? +ms.value : a.currentTime) / d * 100).toFixed(1) + '%' : '0%');
  };
  let lyricsReady = false, blobUrl = '';
  const load = (i) => {
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ''; }
    idx = (i + tracks.length) % tracks.length;
    a.src = tracks[idx].url;
    a.loop = loopOn || tracks.length === 1;
    name.textContent = tracks[idx].name; name.title = tracks[idx].name;
    ms.value = 0; tick(); if (lyricsReady) loadLyrics();
  };
  load(0);
  paint();


  const lyr = panel.querySelector('#lyr'); let L = [], els = [], cur = -1, raf = 0, hold = 0, token = 0;
  const lend = (i) => (i + 1 < L.length ? L[i + 1].t : L[i].t + 6);
  const loadLyrics = async () => {
    const my = ++token; L = []; els = []; cur = -1; lyr.textContent = '';
    const got = await fetchLyrics(tracks[idx].url);
    if (my !== token) return; L = got;
    if (!L.length) { const e = document.createElement('div'); e.className = 'lyr-none'; e.textContent = 'No lyrics for this song yet.'; lyr.append(e); return; }
    const pad = document.createElement('div'); pad.className = 'lyr-pad'; lyr.append(pad);
    L.forEach((l, i) => {
      const d = document.createElement('div'); d.className = 'll' + (l.text ? '' : ' gap'); d.dataset.i = i;
      const t = document.createElement('span'); t.className = 'lt'; t.textContent = l.text || '♪'; d.append(t);
      d.onclick = async () => { await seekTo(l.t); if (a.paused && !paused) play(); };
      lyr.append(d); els.push(d);
    });
    const pad2 = pad.cloneNode(); lyr.append(pad2); frame();
  };

  const jump = q('#lj') || panel.querySelector('#lj');
  const updateJump = () => {
    if (cur < 0 || !els[cur]) { jump.hidden = true; return; }
    const e = els[cur], top = e.offsetTop - lyr.scrollTop;
    if (top + e.offsetHeight < 0) { jump.hidden = false; jump.classList.remove('down'); jump.setAttribute('aria-label', 'Scroll up to the current lyric'); }
    else if (top > lyr.clientHeight) { jump.hidden = false; jump.classList.add('down'); jump.setAttribute('aria-label', 'Scroll down to the current lyric'); }
    else jump.hidden = true;
  };
  jump.onclick = () => { hold = 0; if (cur >= 0 && els[cur]) { const e = els[cur]; lyr.scrollTo({ top: e.offsetTop - lyr.clientHeight / 2 + e.offsetHeight / 2, behavior: 'smooth' }); } };
  lyr.addEventListener('scroll', updateJump, { passive: true });
  const frame = () => {
    cancelAnimationFrame(raf);
    if (panel.hidden || !L.length) return;
    const t = a.currentTime; let lo = 0, hi = L.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m].t <= t) { i = m; lo = m + 1; } else hi = m - 1; }
    if (i !== cur) {
      if (cur >= 0 && els[cur]) { els[cur].classList.remove('on'); els[cur].style.removeProperty('--p'); }
      cur = i;
      if (cur >= 0) els[cur].classList.add('on');
      els.forEach((e, k) => e.classList.toggle('past', k < cur));
      if (cur >= 0 && Date.now() > hold) { const e = els[cur]; lyr.scrollTo({ top: e.offsetTop - lyr.clientHeight / 2 + e.offsetHeight / 2, behavior: 'smooth' }); }
    }
    updateJump();
    if (cur >= 0) els[cur].style.setProperty('--p', (lineProgress(L[cur], lend(cur), t) * 100).toFixed(2) + '%');
    raf = requestAnimationFrame(frame);
  };
  ['wheel', 'touchmove'].forEach((e) => lyr.addEventListener(e, () => { hold = Date.now() + 3500; }, { passive: true }));
  const setLyrics = (on) => { panel.hidden = !on; q('#ml').classList.toggle('on', on); q('#ml').setAttribute('aria-pressed', on ? 'true' : 'false'); set('cm_lyrics', on ? '1' : '0'); if (on) { hold = 0; cur = -1; frame(); } else cancelAnimationFrame(raf); };
  q('#ml').onclick = () => setLyrics(panel.hidden);
  a.addEventListener('play', frame);
  window.__cometPause = () => { paused = true; a.pause(); paint(); };
  lyricsReady = true; loadLyrics();
  if (ls('cm_lyrics', '0') === '1') setLyrics(true);



  const seekTo = async (t) => {
    t = Math.max(0, Math.min(t, (Number.isFinite(a.duration) ? a.duration : t) - 0.05));
    const wasPlaying = !a.paused;
    const done = () => Math.abs(a.currentTime - t) < 1.5;
    const canStream = a.seekable.length && a.seekable.end(a.seekable.length - 1) >= t - 0.5;
    if (canStream) {
      a.currentTime = t;
      await new Promise((r) => { const to = setTimeout(r, 900); a.addEventListener('seeked', () => { clearTimeout(to); r(); }, { once: true }); });
      if (done()) return;
    }
    if (!blobUrl) {
      try {
        const buf = await (await fetch(a.currentSrc || tracks[idx].url)).blob();
        blobUrl = URL.createObjectURL(buf);
        a.src = blobUrl;
        await new Promise((r) => { const to = setTimeout(r, 4000); a.addEventListener('loadedmetadata', () => { clearTimeout(to); r(); }, { once: true }); });
      } catch { return; }
    }
    a.currentTime = t;
    if (wasPlaying && !paused) play();
  };
  const play = () => a.play().then(() => { paint(); return true; }).catch(() => false);
  let armed = false;
  const arm = () => {
    if (armed) return; armed = true;
    const go = async () => {
      if (paused) return;
      if (a.paused && !(await play())) return;
      GESTURES.forEach((g) => removeEventListener(g, go, true)); armed = false;
    };
    GESTURES.forEach((g) => addEventListener(g, go, true));
  };
  const ensure = () => { if (paused || !a.paused) return; play().then((ok) => { if (!ok) arm(); }); };
  pp.onclick = () => { if (a.paused) { paused = false; play(); } else { paused = true; a.pause(); paint(); } };

  const hist = [];
  const nextIndex = () => { if (tracks.length < 2) return idx; if (loopOn) return idx + 1; let r; do { r = Math.floor(Math.random() * tracks.length); } while (r === idx); return r; };
  const goNext = () => { hist.push(idx); if (hist.length > 50) hist.shift(); load(nextIndex()); };
  const lp = q('#mr');
  const paintLoop = () => { lp.classList.toggle('on', loopOn); lp.setAttribute('aria-pressed', loopOn ? 'true' : 'false'); lp.title = loopOn ? 'Repeating this song (click for random)' : 'Random next song (click to repeat this song)'; };
  lp.onclick = () => { loopOn = !loopOn; set('cm_loop', loopOn ? '1' : '0'); a.loop = loopOn || tracks.length === 1; paintLoop(); };
  paintLoop();
  q('#mx').onclick = () => { if (tracks.length < 2) { a.currentTime = 0; return; } goNext(); if (!paused) play(); };
  q('#mb').onclick = () => { if (a.currentTime > 3 || tracks.length < 2) { a.currentTime = 0; return; } load(hist.length ? hist.pop() : idx - 1); if (!paused) play(); };
  ms.addEventListener('input', () => { dragging = true; tick(); });
  ms.addEventListener('change', async () => { const t = +ms.value; await seekTo(t); dragging = false; tick(); });
  mm.onclick = () => { a.muted = !a.muted; set('cm_muted', a.muted ? '1' : '0'); paint(); };
  mv.oninput = () => { a.volume = +mv.value; a.muted = false; set('cm_vol', mv.value); set('cm_muted', '0'); paint(); };
  a.addEventListener('ended', () => { if (tracks.length === 1 || loopOn) { a.currentTime = 0; play(); } else { goNext(); play(); } });
  a.addEventListener('error', () => { if (tracks.length > 1) { goNext(); play(); } else name.textContent = 'Music unavailable'; });
  a.addEventListener('play', paint); a.addEventListener('pause', paint);
  ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked'].forEach((e) => a.addEventListener(e, tick));
  fromGithub().then((extra) => {
    let added = false;
    for (const t of extra) if (!tracks.some((x) => x.url === t.url)) { tracks.push(t); added = true; }
    if (added) a.loop = loopOn || tracks.length === 1;
  });
  return { has: true, userPaused: () => paused, play, ensure };
}


const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function intro(musicReady) {
  const root = document.documentElement;
  if (!root.classList.contains('intro')) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bg = document.createElement('div'); bg.id = 'splash'; bg.className = 'splash-el';
  const img = new Image(); img.id = 'splash-logo'; img.className = 'splash-el'; img.alt = ''; img.src = '/img/logo-large.jpg';
  const hint = document.createElement('p'); hint.id = 'splash-hint'; hint.className = 'splash-el'; hint.textContent = 'Click or tap anywhere to enter';
  document.body.append(bg, img, hint);
  const done = () => { root.classList.remove('intro', 'revealing', 'landing'); bg.remove(); img.remove(); hint.remove(); };
  try {
    await Promise.race([img.decode().catch(() => {}), wait(2500)]);
    const W = innerWidth, Hh = innerHeight;
    const S = Math.max(150, Math.min(420, Math.min(W, Hh) * 0.46));
    const cx = W / 2, cy = Hh * 0.46;
    const at = (x, y, k) => `translate(${x - (S * k) / 2}px, ${y - (S * k) / 2}px) scale(${k})`;
    img.style.width = img.style.height = S + 'px';
    img.style.transform = at(cx, cy, 1);
    if (!calm) await img.animate([{ opacity: 0, transform: at(cx, cy, 0.5), filter: 'blur(10px)' }, { opacity: 1, transform: at(cx, cy, 1), filter: 'blur(0)' }], { duration: 1200, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).finished;
    else await wait(250);

    const m = await Promise.race([musicReady, wait(7000).then(() => ({ has: false }))]);
    if (m.has && !m.userPaused() && !(await m.play())) {
      hint.classList.add('on');
      await new Promise((res) => {
        const go = async () => { if (await m.play()) { GESTURES.forEach((g) => removeEventListener(g, go, true)); res(); } };
        GESTURES.forEach((g) => addEventListener(g, go, true));
        setTimeout(res, 60000);
      });
    }
    const mark = document.querySelector('nav .mark');
    const t = mark ? mark.getBoundingClientRect() : null;
    root.classList.add('revealing', 'landing');
    hint.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
    if (calm || !t) { await bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished; return; }
    bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1000, delay: 250, easing: 'ease', fill: 'forwards' });
    await img.animate([{ transform: at(cx, cy, 1) }, { transform: at(t.left + t.width / 2, t.top + t.height / 2, t.width / S) }], { duration: 1300, easing: 'cubic-bezier(.65,0,.2,1)', fill: 'forwards' }).finished;
  } catch {  } finally { done(); try { (await musicReady).ensure?.(); } catch {} }
}


let navSeq = 0, pageScript = null;
const SKIP = /^\/(raw|img|music|api)(\/|$)|^\/main\.lua$|\.lua$/;
function setActive() {
  const here = location.pathname.replace(/\/+$/, '').split('/')[1] || '';
  document.querySelectorAll('nav a[data-nav]').forEach((a) => { if (a.dataset.nav === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
async function go(url, push = true) {
  const my = ++navSeq;
  const old = document.querySelector('body > main');
  if (old) old.classList.add('page-out');
  try {
    const r = await fetch(url, { headers: { accept: 'text/html' } });
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const next = doc.querySelector('main');
    if (!next) throw new Error('no page');
    if (my !== navSeq) return;
    const final = new URL(r.url);
    if (final.origin !== location.origin) throw new Error('left site');
    const asked = new URL(url, location.href);

    const shown = asked.pathname === '/' ? final : asked;
    const code = doc.querySelector('body > script[type="module"]');
    document.title = doc.title || document.title;
    const fresh = document.adoptNode(next);
    fresh.classList.add('page-in');
    if (old) old.replaceWith(fresh); else document.body.prepend(fresh);
    if (push) history.pushState({}, '', shown.pathname + shown.search + asked.hash);
    scrollTo(0, 0);
    setActive();
    if (pageScript) pageScript.remove();
    pageScript = document.createElement('script'); pageScript.type = 'module'; pageScript.textContent = code ? code.textContent : '';
    document.body.append(pageScript);
  } catch { location.href = url; }
}
export function navigate(url) { return go(url); }
function router() {
  history.scrollRestoration = 'manual';
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || SKIP.test(u.pathname)) return;
    if (u.pathname === location.pathname && u.search === location.search) { if (!u.hash) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } return; }
    e.preventDefault();
    go(u.pathname + u.search + u.hash);
  });
  addEventListener('popstate', () => go(location.pathname + location.search, false));
}

let booted = false;
export function shell() {
  if (booted) { setActive(); return; }
  booted = true;
  const link = (href, key, text) => `<a href="${href}" data-nav="${key}">${text}</a>`;
  document.body.insertAdjacentHTML('afterbegin', '<div class="wrap"><nav aria-label="Main"><a class="logo" href="/dashboard"><img class="mark" src="/img/logo.png" alt="" width="44" height="44">Comet</a>' + '<a href="/player" data-nav="player" class="navicon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5z"/><circle cx="17" cy="9" r="2.6"/><path d="M16.4 14.2c2.9-.4 5.6 1.4 5.6 4.3h-4.6c0-1.7-.4-3.1-1-4.3z"/></svg>Player Searcher</a>' + link('/dashboard', 'dashboard', 'Home') + link('/scripts', 'scripts', 'Scripts') + link('/pastebin', 'pastebin', 'Pastebin') + '<a class="btn" href="/pastebin">Create Paste</a></nav></div>');
  document.body.insertAdjacentHTML('afterbegin', '<div class="aurora"><i></i><i></i><i></i></div><div class="mesh"></div><div class="glow"></div>');
  document.body.insertAdjacentHTML('beforeend', '<footer>Comet · Lua script hosting · <a href="/scripts">Scripts</a> · <a href="/pastebin">Pastebin</a></footer>');
  setActive();
  fx();
  startEffects();
  router();
  const intro_ = document.documentElement.classList.contains('intro');
  const ready = music();
  intro(ready);
}
