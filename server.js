'use strict';
// ClubPilot server: zero dependencies, Node 18+.  Run:  node server.js   (PORT, APP_PASSWORD, LLM_* env vars optional)

const http = require('http');
const fs = require('fs');
const path = require('path');
const D = require('./src/dates');
const R = require('./src/rules');
const llm = require('./src/llm');
const store = require('./src/store');
const agent = require('./src/agent');
const { localize, tools, DOC_KINDS } = require('./src/tools');
const docs = require('./src/docs');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };

const today = () => process.env.TODAY_OVERRIDE || D.today();
const langOf = (req, body) => {
  const q = new URL(req.url, 'http://x').searchParams.get('lang');
  const l = (body && body.lang) || q || req.headers['x-lang'];
  return l === 'zh' ? 'zh' : 'en';
};

function send(res, code, data, headers = {}) {
  const body = typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': typeof data === 'string' && !headers['Content-Type'] ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function authorised(req) {
  if (!APP_PASSWORD) return true;
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [, pass] = Buffer.from(h.slice(6), 'base64').toString().split(':');
  return pass === APP_PASSWORD;
}

function eventCard(ev) {
  return {
    id: ev.id, title: ev.title, type: ev.type, date: ev.date, startTime: ev.startTime, endTime: ev.endTime, venueId: ev.venueId, offCampus: ev.offCampus,
    attendees: ev.attendees, status: ev.status, cover: ev.cover, health: ev.health ? ev.health.score : null,
    openTasks: (ev.tasks || []).filter((x) => x.status !== 'done').length, tasks: (ev.tasks || []).length,
    blocking: (ev.issues || []).filter((i) => i.severity === 'block').length, registered: (ev.registrations || []).length
  };
}

function ics(ev, rules) {
  const esc = (s) => String(s || '').replace(/[\\,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClubPilot//EN', 'CALSCALE:GREGORIAN'];
  for (const m of ev.timeline || []) {
    const d = m.due.replace(/-/g, '');
    const next = D.addDays(m.due, 1).replace(/-/g, '');
    out.push('BEGIN:VEVENT', `UID:${ev.id}-${m.id}@clubpilot`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${esc(`[${ev.title}] ${m.label}`)}`, 'END:VEVENT');
  }
  out.push('END:VCALENDAR');
  return out.join('\r\n');
}

async function findEvent(id) {
  const db = await store.get();
  const ev = db.events.find((e) => e.id === id);
  if (!ev) throw Object.assign(new Error('Event not found'), { status: 404 });
  return { db, ev };
}

const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

/* ---------------- state ---------------- */
route('GET', '/api/state', async (req) => {
  const db = await store.get();
  const lang = langOf(req);
  const rules = R.loadRules();
  return {
    today: today(), club: db.club, members: db.members,
    events: db.events.map((e) => eventCard(localize(e, rules, lang, today()))).sort((a, b) => String(a.date).localeCompare(String(b.date))),
    llm: llm.publicConfig(), rules: { isSample: rules.isSample, notice: rules._notice, version: rules.version, venues: rules.venues.map((v) => ({ id: v.id, name: v[lang] || v.en, capacity: v.capacity })), currency: rules.currency },
    docKinds: DOC_KINDS
  };
});

/* ---------------- agent ---------------- */
route('POST', '/api/agent/plan', async (req, body) => {
  const db = await store.get();
  const lang = langOf(req, body);
  const text = String(body.text || '');
  const r = await agent.planEvent(text, { lang, today: today(), members: db.members, clubName: db.club.name, forceRuleBased: body.mode === 'planner' });
  if (r.status === 'planned') { db.events.push(r.event); store.save(db); }
  return { status: r.status, question: r.question || null, message: r.message || null, mode: r.mode, note: r.note, ms: r.ms, trace: r.trace, eventId: r.status === 'planned' ? r.event.id : null, draft: r.status !== 'planned' ? r.event : null };
});

route('POST', '/api/events/:id/chat', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const lang = langOf(req, body);
  const r = await agent.chatAboutEvent(ev, body.message, { lang, today: today(), members: db.members });
  store.save(db);
  return { ...r, event: ev };
});

/* ---------------- events ---------------- */
route('GET', '/api/events/:id', async (req, body, p) => {
  const { ev } = await findEvent(p.id);
  return localize(ev, R.loadRules(), langOf(req), today());
});

route('PATCH', '/api/events/:id', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const lang = langOf(req, body);
  const ctx = { event: ev, rules: R.loadRules(), lang, today: today(), members: db.members, trace: [], ran: new Set(), decisions: [] };
  const fields = {};
  for (const k of ['title', 'date', 'startTime', 'endTime', 'venueId', 'attendees', 'budget', 'offCampus', 'externalGuests', 'food', 'sponsorship', 'description']) if (k in body) fields[k] = body[k];
  let result = null;
  if (Object.keys(fields).length) result = tools.set_event_details.run(fields, ctx);
  if (body.cover && typeof body.cover === 'object') ev.cover = { color: String(body.cover.color || '#7c5cff').slice(0, 9), emoji: String(body.cover.emoji || '✨').slice(0, 4), pattern: String(body.cover.pattern || 'dots').slice(0, 10) };
  if (fields.date) { tools.create_tasks.run({}, ctx); tools.assign_tasks.run({}, ctx); }
  localize(ev, ctx.rules, lang, today());
  store.save(db);
  return { event: ev, result };
});

route('POST', '/api/events/:id/approve', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const blocking = (ev.issues || []).filter((i) => i.severity === 'block');
  if (blocking.length && !body.force) return { ok: false, blocking };
  ev.status = 'approved';
  ev.approvedAt = new Date().toISOString();
  store.save(db);
  return { ok: true, event: ev };
});

route('DELETE', '/api/events/:id', async (req, body, p) => {
  const { db } = await findEvent(p.id);
  db.events = db.events.filter((e) => e.id !== p.id);
  store.save(db);
  return { ok: true };
});

route('POST', '/api/events/:id/tasks/:tid', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const tk = (ev.tasks || []).find((x) => x.id === p.tid);
  if (!tk) throw Object.assign(new Error('Task not found'), { status: 404 });
  if (['todo', 'doing', 'done'].includes(body.status)) tk.status = body.status;
  if (body.assignee && db.members.find((m) => m.id === body.assignee)) tk.assignee = body.assignee;
  if (typeof body.title === 'string' && body.title.trim()) { tk.title = body.title.trim().slice(0, 120); tk.custom = true; }
  if (tk.milestoneId && tk.status === 'done') {
    const siblings = ev.tasks.filter((x) => x.milestoneId === tk.milestoneId);
    if (siblings.every((x) => x.status === 'done')) ev.doneMilestones = [...new Set([...(ev.doneMilestones || []), tk.milestoneId])];
  } else if (tk.milestoneId) ev.doneMilestones = (ev.doneMilestones || []).filter((m) => m !== tk.milestoneId);
  localize(ev, R.loadRules(), langOf(req, body), today());
  store.save(db);
  return { event: ev };
});

route('POST', '/api/events/:id/tasks', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const title = String(body.title || '').trim().slice(0, 120);
  if (!title) throw Object.assign(new Error('Title required'), { status: 400 });
  ev.tasks.push({ id: 't_c' + Date.now().toString(36), key: 'custom', custom: true, title, due: D.isValidDate(body.due) ? body.due : ev.date, role: 'lead', status: 'todo', assignee: body.assignee || null, priority: 'normal' });
  localize(ev, R.loadRules(), langOf(req, body), today());
  store.save(db);
  return { event: ev };
});

route('POST', '/api/events/:id/draft', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const lang = body.docLang === 'zh' ? 'zh' : body.docLang === 'en' ? 'en' : langOf(req, body);
  const ctx = { event: ev, rules: R.loadRules(), lang: langOf(req, body), today: today(), members: db.members, trace: [], ran: new Set(), decisions: [], useLLM: llm.isConfigured() };
  const r = await tools.draft_document.run({ kind: body.kind, language: lang, instructions: body.instructions }, ctx);
  ev.trace = [...(ev.trace || []), { i: (ev.trace || []).length + 1, tool: 'draft_document', args: { kind: body.kind, language: lang }, result: r, by: 'user', ok: true, ms: 0 }];
  store.save(db);
  return { event: ev, result: r };
});

route('POST', '/api/events/:id/docs/:did', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const d = (ev.docs || []).find((x) => x.id === p.did);
  if (!d) throw Object.assign(new Error('Document not found'), { status: 404 });
  if (typeof body.body === 'string' && body.body !== d.body) { d.history = [...(d.history || []), { body: d.body, at: d.updatedAt }].slice(-10); d.body = body.body.slice(0, 20000); d.updatedAt = new Date().toISOString(); d.source = 'edited'; }
  if (['draft', 'final', 'submitted'].includes(body.status)) d.status = body.status;
  if (body.restore !== undefined && d.history && d.history[body.restore]) { const h = d.history[body.restore]; d.history.push({ body: d.body, at: d.updatedAt }); d.body = h.body; d.updatedAt = new Date().toISOString(); }
  store.save(db);
  return { event: ev };
});

route('POST', '/api/events/:id/receipts/read', async (req, body) => {
  return agent.readReceipt({ imageDataUrl: body.imageDataUrl, text: body.text }, { today: today() });
});

route('POST', '/api/events/:id/receipts', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const lang = langOf(req, body);
  const f = body.fields || {};
  const rc = {
    id: 'rc' + Date.now().toString(36),
    vendor: f.vendor ? String(f.vendor).slice(0, 80) : null,
    date: D.isValidDate(f.date) ? f.date : null,
    total: f.total === '' || f.total === null || f.total === undefined ? null : Math.round(Number(f.total) * 100) / 100,
    category: String(f.category || agent.guessCategory(f.vendor)).slice(0, 20),
    items: Array.isArray(f.items) ? f.items.filter((i) => i && i.name).map((i) => ({ name: String(i.name).slice(0, 80), amount: Number(i.amount) || 0 })).slice(0, 40) : [],
    source: body.source || 'manual'
  };
  const res = R.checkReceipt(rc, ev, R.loadRules(), lang, today());
  rc.verdict = res.verdict; rc.checks = res.checks;
  ev.receipts = [...(ev.receipts || []), rc];
  ev.trace = [...(ev.trace || []), { i: (ev.trace || []).length + 1, tool: 'check_receipt', args: { vendor: rc.vendor, total: rc.total, date: rc.date }, result: { verdict: rc.verdict }, by: 'user', ok: true, ms: 0 }];
  store.save(db);
  return { event: ev, receipt: rc };
});

route('DELETE', '/api/events/:id/receipts/:rid', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  ev.receipts = (ev.receipts || []).filter((r) => r.id !== p.rid);
  store.save(db);
  return { event: ev };
});

route('POST', '/api/events/:id/feedback', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 0)));
  ev.feedback = [...(ev.feedback || []), { id: 'f' + Date.now().toString(36), rating, comment: String(body.comment || '').slice(0, 500), at: today() }];
  store.save(db);
  return { event: ev };
});

route('POST', '/api/events/:id/summary', async (req, body, p) => {
  const { db, ev } = await findEvent(p.id);
  const lang = body.docLang === 'zh' || body.docLang === 'en' ? body.docLang : langOf(req, body);
  const ctx = { event: ev, rules: R.loadRules(), lang, today: today(), members: db.members, trace: [], ran: new Set(), decisions: [], useLLM: llm.isConfigured() };
  const r = await tools.summarize_event.run({ language: lang }, ctx);
  store.save(db);
  return { event: ev, result: r };
});

route('GET', '/api/events/:id/ics', async (req, body, p) => {
  const { ev } = await findEvent(p.id);
  localize(ev, R.loadRules(), langOf(req), today());
  return { __raw: ics(ev), headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="clubpilot-${ev.id}.ics"` } };
});

/* ---------------- settings / rules ---------------- */
route('GET', '/api/settings', async () => ({ llm: llm.publicConfig(), usage: llm.usage }));
route('POST', '/api/settings', async (req, body) => ({ llm: llm.saveSettings(body || {}) }));
route('POST', '/api/settings/test', async () => {
  try { return await llm.testConnection(); } catch (e) { return { ok: false, error: e.message.slice(0, 300) }; }
});
route('POST', '/api/club', async (req, body) => {
  const db = await store.get();
  if (typeof body.name === 'string' && body.name.trim()) db.club.name = body.name.trim().slice(0, 80);
  if (typeof body.intro === 'string') db.club.intro = body.intro.slice(0, 400);
  store.save(db);
  return { club: db.club };
});
route('GET', '/api/rules', async () => R.loadRules());
route('POST', '/api/reset', async () => { await store.seed({ today: today() }); return { ok: true }; });
route('GET', '/api/test-report', async () => {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'reports', 'test-report.json'), 'utf8')); } catch { return { missing: true }; }
});
/* ---------------- campus platform ---------------- */
require('./src/campus/routes').register(route, { today, langOf });

route('GET', '/api/health', async () => ({ ok: true, llm: llm.isConfigured(), today: today() }));

/* ---------------- http ---------------- */
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/api/health' && !authorised(req)) return send(res, 401, 'Authentication required', { 'WWW-Authenticate': 'Basic realm="ClubPilot"', 'Content-Type': 'text/plain' });
    if (url.pathname.startsWith('/api/')) {
      const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
      if (!r) return send(res, 404, { error: 'Not found' });
      const params = url.pathname.match(r.re).groups || {};
      const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readBody(req) : {};
      const out = await r.fn(req, body, params);
      if (out && out.__raw) return send(res, 200, out.__raw, out.headers);
      return send(res, 200, out);
    }
    // static
    let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');
    if (url.pathname === '/' || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    send(res, status, { error: e.message });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`ClubPilot running on http://localhost:${PORT}`);
    console.log(`LLM: ${llm.isConfigured() ? llm.getConfig().model + ' @ ' + llm.getConfig().baseUrl : 'not configured (rule-based planner mode)'}`);
    if (APP_PASSWORD) console.log('Password protection: on');
  });
}

module.exports = { server, routes };
