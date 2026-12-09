'use strict';
// /api/campus/* routes. Registered by server.js through register(route, helpers).
const R = require('../rules');
const llm = require('../llm');
const D = require('../dates');
const S = require('./store');
const E = require('./engine');
const A = require('./agent');
const { tagsOf, LABEL, PROGRAMMES } = require('./taxonomy');

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const byId = (a, id) => a.find((x) => x.id === id);
const clip = (v, n = 400) => String(v == null ? '' : v).slice(0, n).trim();
const PNC_RE = /\b\d{6}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b|\b[\w.+-]+@[\w-]+\.[\w.]+\b|(?:\+?60|0)1\d[- ]?\d{3,4}[- ]?\d{4}/;
const TAGS = () => Object.keys(LABEL.en);
const AVAIL = ['weekday_day', 'weekday_evening', 'weekend'];
const AVATARS = ['🦊', '🐼', '🦉', '🐯', '🐨', '🦁', '🐸', '🐙', '🦄', '🐧', '🐻', '🦋'];
const steps = (p) => (Array.isArray(p) ? p : String(p || '').split(/\s*(?:->|→)\s*/)).filter(Boolean);

function register(route, { today, langOf }) {
  // langOf gives en/zh for the engines; ui4 also keeps ms/ru for texts that have Malay and Russian versions
  const ui4 = (req, body) => { const l = (body && body.lang) || new URL(req.url, 'http://x').searchParams.get('lang') || req.headers['x-lang']; return ['zh', 'ms', 'ru'].includes(l) ? l : 'en'; };
  const db = () => S.load(today());
  const me = () => { const d = db(); return byId(d.students, d.persona.studentId); };
  const club = (id) => { const c = byId(db().clubs, id); if (!c) throw bad('club not found', 404); return c; };
  const ev = (id) => { const e = byId(db().events, id); if (!e) throw bad('event not found', 404); return e; };
  // contributions are public: block obvious personal data (IC numbers, card numbers, emails, phone numbers)
  const noPNC = (...vals) => { if (vals.some((v) => PNC_RE.test(String(v || '')))) throw bad('Please remove personal contact or ID details (phone, email, IC or card numbers) before posting.', 422); };
  // notifications: to = 's:<studentId>' or 'c:<clubId>'
  const ZHT = require('../../public/content-zh.js'); const zt = (s) => ZHT[s] || s;
  const notify = (to, kind, en, zh, link) => { const d = db(); d.notifications = d.notifications || []; d.notifications.unshift({ id: S.id('nt'), to, kind, en, zh, link: link || null, at: today(), read: false }); if (d.notifications.length > 400) d.notifications.length = 400; };
  const sName = (id) => (byId(db().students, id) || {}).name || 'A student';

  // club powers for the current student (or the organiser view of that club)
  const membership = (s, clubId) => ((s && s.clubs) || []).find((m) => m.clubId === clubId && !m.to);
  const power = (c) => { const d = db(); const m = membership(me(), c.id); const organiser = d.persona.clubId === c.id; return { m, organiser, member: !!m || organiser, canPost: organiser || !!(m && m.canPost), canManage: organiser || !!(m && m.rank === 'president') }; };
  route('GET', '/api/campus/state', async () => {
    const d = db();
    // members-only announcements are sent only to members of that club
    const clubs = d.clubs.map((c) => { const all = c.announcements || []; if (power(c).member) return c; const pub = all.filter((a) => a.audience !== 'members'); return { ...c, announcements: pub, hiddenNotices: all.length - pub.length }; });
    return { today: today(), ...d, clubs, llm: llm.isConfigured(), labels: LABEL, programmes: PROGRAMMES };
  });

  route('POST', '/api/campus/persona', async (req, body) => {
    const d = db();
    if (body.studentId && byId(d.students, body.studentId)) d.persona.studentId = body.studentId;
    if (body.clubId && byId(d.clubs, body.clubId)) d.persona.clubId = body.clubId;
    await S.save(); return d.persona;
  });

  route('POST', '/api/campus/reset', async () => { await S.reset(today()); return { ok: true }; });

  /* ---------- notifications ---------- */
  route('GET', '/api/campus/notifications', async () => {
    const d = db(); const keys = [`s:${d.persona.studentId}`, `c:${d.persona.clubId}`];
    const stored = (d.notifications || []).filter((n) => keys.includes(n.to));
    // reminders are computed, not stored: anything the student follows that is due within 3 days
    const reminders = E.deadlinesFor(d.persona.studentId, d, { today: today(), days: 3 }).filter((x) => x.date >= today()).map((x) => ({
      id: `rm_${x.kind}_${x.id}`, to: keys[0], kind: 'reminder', at: today(), read: true, link: x.kind === 'event' ? `#/ev/${x.id}` : x.kind === 'opportunity' ? `#/opps?o=${x.id}` : '#/me?tab=apps',
      en: `Reminder: ${x.title} – ${x.what === 'register_by' ? 'registration closes' : x.what === 'apply_by' ? 'applications close' : x.what === 'happens' ? 'happens' : x.what} on ${x.date}`,
      zh: `提醒：${zt(x.title)} – ${x.what === 'register_by' ? '报名截止' : x.what === 'apply_by' ? '申请截止' : x.what === 'happens' ? '举行' : x.what}于 ${x.date}`
    }));
    return { items: [...stored, ...reminders], unread: stored.filter((n) => !n.read).length };
  });
  route('POST', '/api/campus/notifications/read', async (req, body) => {
    const d = db(); const keys = [`s:${d.persona.studentId}`, `c:${d.persona.clubId}`];
    for (const n of d.notifications || []) if (keys.includes(n.to) && (!body.ids || body.ids.includes(n.id))) n.read = true;
    await S.save(); return { ok: true };
  });

  /* ---------- discovery ---------- */
  route('POST', '/api/campus/match', async (req, body) => {
    const d = db(); const s = me();
    const said = E.profileFromText(clip(body.text, 600));
    const prof = E.mergeProfiles(E.profileOfStudent(s), said.empty ? null : said);
    return { profile: prof, said, items: E.matchProfile(prof, d, { today: today(), limit: Math.min(Number(body.limit) || 16, 200), perKind: Math.min(Number(body.perKind) || 6, 200), minScore: body.minScore === undefined ? 4 : Number(body.minScore) }) };
  });

  route('POST', '/api/campus/ask', async (req, body) => {
    const d = db(); const message = clip(body.message, 4000);
    if (!message) throw bad('empty message');
    return A.ask(message, { data: d, rules: R.loadRules(), today: today(), lang: langOf(req, body), persona: d.persona, history: Array.isArray(body.history) ? body.history : [], forceRuleBased: !!body.ruleBased, uiLang: ui4(req, body) });
  });

  route('POST', '/api/campus/compare', async (req, body) => {
    const d = db();
    return E.compareClubs((body.ids || []).slice(0, 4), d, { profile: E.profileOfStudent(me()), today: today() });
  });

  /* ---------- profile & onboarding ---------- */
  const cleanProfile = (b, s) => {
    if (b.name !== undefined) { const n = clip(b.name, 40); noPNC(n); if (n) s.name = n; }
    if (b.bio !== undefined) { const t = clip(b.bio, 300); noPNC(t); s.bio = t; }
    if (b.programme && PROGRAMMES[b.programme]) s.programme = b.programme;
    if (b.year) s.year = Math.max(1, Math.min(5, +b.year || 1));
    if (Array.isArray(b.skills)) s.skills = b.skills.filter((x) => x && TAGS().includes(x.tag)).slice(0, 10).map((x) => ({ tag: x.tag, level: Math.max(1, Math.min(3, +x.level || 1)) }));
    if (Array.isArray(b.goals)) s.goals = b.goals.filter((t) => TAGS().includes(t)).slice(0, 8);
    if (Array.isArray(b.interests)) s.interests = b.interests.filter((t) => TAGS().includes(t)).slice(0, 10);
    if (Array.isArray(b.availability)) s.availability = b.availability.filter((t) => AVAIL.includes(t));
    if (b.openToShortTerm !== undefined) s.openToShortTerm = !!b.openToShortTerm;
    return s;
  };
  route('PATCH', '/api/campus/me', async (req, body) => { const s = cleanProfile(body, me()); await S.save(); return s; });
  route('POST', '/api/campus/students', async (req, body) => {
    const d = db();
    const s = cleanProfile(body, { id: S.id('s_'), name: 'New student', avatar: AVATARS[d.students.length % AVATARS.length], programme: 'business', year: 1, skills: [], interests: [], goals: [], availability: ['weekend'], openToShortTerm: true, bio: '', clubs: [], experiences: [], portfolio: [], friends: [], rating: null, hoursVolunteered: 0, follows: [], isNew: true });
    d.students.push(s); d.persona.studentId = s.id;
    notify(`s:${s.id}`, 'welcome', 'Welcome! Your matches are ready on Discover.', '欢迎！你的推荐已经在「发现」页准备好了。', '#/');
    await S.save(); return s;
  });
  route('POST', '/api/campus/me/experience', async (req, body) => {
    const s = me(); const title = clip(body.title, 120), outcome = clip(body.outcome, 200); noPNC(title, outcome);
    if (!title) throw bad('title required');
    s.experiences.unshift({ type: ['event', 'competition', 'volunteer', 'project'].includes(body.type) ? body.type : 'event', title, org: body.org || null, date: D.isValidDate(body.date) ? body.date : today(), outcome, hours: Number(body.hours) || 0 });
    if (body.type === 'volunteer') s.hoursVolunteered = (s.hoursVolunteered || 0) + (Number(body.hours) || 0);
    await S.save(); return s;
  });

  /* ---------- events ---------- */
  route('POST', '/api/campus/events/:id/interest', async (req, body, p) => {
    const e = ev(p.id); const sid = db().persona.studentId;
    e.interested = e.interested.includes(sid) ? e.interested.filter((x) => x !== sid) : [...e.interested, sid];
    await S.save(); return { interested: e.interested };
  });
  route('POST', '/api/campus/events/:id/register', async (req, body, p) => {
    const e = ev(p.id); const s = me();
    s.registeredEvents = s.registeredEvents || [];
    if (s.registeredEvents.includes(e.id)) { s.registeredEvents = s.registeredEvents.filter((x) => x !== e.id); e.registered = Math.max(0, e.registered - 1); }
    else {
      if (e.capacity && e.registered >= e.capacity) throw bad('This event is full.', 409);
      if (e.deadline && e.deadline < today()) throw bad('Registration has closed.', 409);
      if (e.status === 'proposed') throw bad('This event is still a proposal. Mark yourself as interested instead.', 409);
      s.registeredEvents.push(e.id); e.registered++;
      if (!e.interested.includes(s.id)) e.interested.push(s.id);
      notify(`s:${s.id}`, 'registered', `You're registered for ${e.title} on ${e.date}. We'll remind you the day before.`, `已报名 ${e.title}（${e.date}），活动前一天会提醒你。`, `#/ev/${e.id}`);
    }
    await S.save(); return { registered: e.registered, mine: s.registeredEvents.includes(e.id) };
  });
  route('POST', '/api/campus/events/:id/review', async (req, body, p) => {
    const e = ev(p.id); const text = clip(body.text, 500); noPNC(text);
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 0)));
    if (e.date > today()) throw bad('You can review an event after it happens.', 409);
    e.reviews.unshift({ by: db().persona.studentId, rating, text, at: today() });
    await S.save(); return e;
  });
  route('POST', '/api/campus/events/:id/photos', async (req, body, p) => {
    const e = ev(p.id); const url = String(body.dataUrl || '');
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) throw bad('Upload a JPEG, PNG or WebP image.');
    if (url.length > 400000) throw bad('Image is too large (max ~300 KB after resizing).');
    if (e.date > today()) throw bad('Photos can be added after the event.', 409);
    e.photos = e.photos || [];
    if (e.photos.filter((x) => String(x).startsWith('data:')).length >= 12) throw bad('This event already has 12 uploaded photos.', 409);
    e.photos.push(url); await S.save(); return { photos: e.photos.length };
  });
  route('GET', '/api/campus/events/:id/report', async (req, body, p) => E.eventReport(ev(p.id), db(), { lang: langOf(req) }));

  // poster / promo text (or image via vision model) -> structured draft
  route('POST', '/api/campus/extract', async (req, body) => {
    let text = clip(body.text, 6000); let source = 'text';
    if (!text && body.imageDataUrl) {
      if (!llm.isConfigured()) return { needText: true, note: 'No vision model configured: paste the poster text instead.' };
      try {
        const msg = await llm.chat({ vision: true, maxTokens: 900, messages: [
          { role: 'system', content: 'Transcribe all text on this event poster exactly, line by line. Do not add anything.' },
          { role: 'user', content: [{ type: 'text', text: 'Transcribe this poster.' }, { type: 'image_url', image_url: { url: body.imageDataUrl } }] }] });
        text = clip(msg.content, 6000); source = 'llm-vision';
      } catch (e) { return { needText: true, note: `Could not read the image (${e.message.slice(0, 80)}). Paste the poster text instead.` }; }
    }
    if (!text) throw bad('Paste the poster text or upload an image.');
    return { source, text, ...E.extractEvent(text, db(), R.loadRules(), { today: today() }) };
  });

  route('POST', '/api/campus/events', async (req, body) => {
    const d = db(); const f = body.draft || {};
    const title = clip(f.title, 120);
    if (!title || !D.isValidDate(f.date)) throw bad('Title and a valid date are required.');
    if (f.date < today()) throw bad('That date is in the past.');
    if (f.deadline && D.isValidDate(f.deadline) && f.deadline > f.date) throw bad('The registration deadline is after the event.');
    noPNC(title, f.description);
    const src = ['official', 'public', 'student', 'ai'].includes(body.sourceType) ? body.sourceType : 'student';
    const e = {
      id: S.id('ev'), title, clubId: byId(d.clubs, f.clubId) ? f.clubId : null, org: f.clubId ? null : clip(f.org, 80) || null,
      category: f.category || 'social', date: f.date, start: /^\d{2}:\d{2}$/.test(f.start) ? f.start : '18:00', end: /^\d{2}:\d{2}$/.test(f.end) ? f.end : null,
      venue: clip(f.venue, 80) || 'TBC', capacity: Number(f.capacity) || null, registered: 0, deadline: D.isValidDate(f.deadline) ? f.deadline : null,
      fee: f.fee === null || f.fee === undefined || f.fee === '' ? null : Number(f.fee), link: /^https?:\/\//.test(f.link || '') ? clip(f.link, 200) : null,
      tags: Array.isArray(f.tags) && f.tags.length ? f.tags.filter((t) => LABEL.en[t]).slice(0, 6) : tagsOf(`${title} ${f.description || ''}`),
      description: clip(f.description, 600), interested: [], reviews: [], photos: [],
      source: { type: src, by: src === 'official' && f.clubId ? f.clubId : d.persona.studentId, at: today(), poster: body.posterText ? clip(body.posterText, 2000) : null, original: body.imageName ? clip(body.imageName, 80) : null }
    };
    d.events.push(e);
    d.contributions.unshift({ id: S.id('ct'), kind: 'event', ref: e.id, by: d.persona.studentId, at: today(), source: src });
    if (e.clubId) for (const s of d.students) if ((s.follows || []).includes(e.clubId)) notify(`s:${s.id}`, 'new_event', `${club(e.clubId).name} posted a new event: ${e.title} (${e.date})`, `${club(e.clubId).zh || club(e.clubId).name} 发布了新活动：${zt(e.title)}（${e.date}）`, `#/ev/${e.id}`);
    await S.save(); return e;
  });

  /* ---------- opportunities & applications ---------- */
  route('POST', '/api/campus/opps/:id/save', async (req, body, p) => {
    const s = me(); s.savedOpps = s.savedOpps || [];
    s.savedOpps = s.savedOpps.includes(p.id) ? s.savedOpps.filter((x) => x !== p.id) : [...s.savedOpps, p.id];
    await S.save(); return { saved: s.savedOpps };
  });
  route('POST', '/api/campus/opps/:id/apply', async (req, body, p) => {
    const d = db(); const o = byId(d.opportunities, p.id); if (!o) throw bad('not found', 404);
    if (o.deadline && o.deadline < today()) throw bad('Applications have closed.', 409);
    const sid = d.persona.studentId;
    if (d.applications.some((a) => a.studentId === sid && a.oppId === o.id)) throw bad('You already signed up for this.', 409);
    const a = { id: S.id('ap'), studentId: sid, oppId: o.id, clubId: o.clubId || null, status: 'applied', updated: today(), next: o.deadline ? `Results after ${o.deadline}` : 'Wait for the organiser to reply', note: clip(body.note, 300) };
    d.applications.unshift(a);
    if (o.clubId) notify(`c:${o.clubId}`, 'application', `${sName(sid)} signed up for ${o.title}`, `${sName(sid)} 报名了 ${o.title}`, '#/hub?tab=recruit');
    await S.save(); return a;
  });
  route('POST', '/api/campus/opps/:id/team', async (req, body, p) => {
    const d = db(); const o = byId(d.opportunities, p.id); if (!o) throw bad('not found', 404);
    const existing = d.projects.find((x) => x.fromOpp === o.id && x.owner === d.persona.studentId);
    if (existing) return { project: existing, existing: true };
    const roleFor = { finance: 'Financial modelling', investment: 'Equity research', accounting: 'Accounting & numbers', data: 'Data & Excel', coding: 'Developer', design: 'Designer / slides', marketing: 'Marketing', public_speaking: 'Presenter', research: 'Researcher', writing: 'Writer' };
    const mine = new Set(me().skills.map((x) => x.tag));
    const needs = o.tags.filter((t) => roleFor[t] && !mine.has(t)).slice(0, 3).map((t) => ({ role: roleFor[t], tags: [t], filled: null }));
    if (!needs.length) needs.push({ role: 'Teammate', tags: o.tags.slice(0, 2), filled: null });
    if (!needs.some((n) => n.tags.includes('public_speaking'))) needs.push({ role: roleFor.public_speaking, tags: ['public_speaking'], filled: null });
    const pj = { id: S.id('pj'), title: `Team for: ${o.title}`, owner: d.persona.studentId, status: 'recruiting', deadline: o.deadline || D.addDays(today(), 14), tags: o.tags, description: `Looking for teammates for ${o.title}. ${o.commitment || ''}`.trim(), needs, members: [d.persona.studentId], fromOpp: o.id };
    d.projects.unshift(pj); await S.save();
    const suggestions = pj.needs.map((n) => ({ role: n.role, people: E.findTalent(LABEL.en[n.tags[0]] || n.role, d, R.loadRules(), { today: today() }).roles.flatMap((r) => r.candidates.filter((c) => c.id !== d.persona.studentId).slice(0, 3)) }));
    return { project: pj, suggestions };
  });
  route('POST', '/api/campus/apply', async (req, body) => {
    const d = db(); const c = club(body.clubId); const role = c.recruitment.roles.find((r) => r.id === body.roleId);
    if (!role) throw bad('role not found', 404);
    if (!c.recruitment.open || c.recruitment.to < today()) throw bad('Recruitment is closed for this club.', 409);
    const sid = d.persona.studentId;
    if (d.applications.some((a) => a.studentId === sid && a.clubId === c.id && a.roleId === role.id)) throw bad('You already applied for this role.', 409);
    const a = { id: S.id('ap'), studentId: sid, clubId: c.id, roleId: role.id, status: 'applied', updated: today(), next: steps(c.recruitment.process)[1] || 'Wait for the club to reply', note: clip(body.note, 300) };
    noPNC(a.note);
    d.applications.unshift(a);
    notify(`c:${c.id}`, 'application', `New application: ${sName(sid)} for ${role.title}`, `新申请：${sName(sid)} 申请 ${role.title}`, '#/hub?tab=recruit');
    await S.save(); return a;
  });
  route('PATCH', '/api/campus/applications/:id', async (req, body, p) => {
    const d = db(); const a = byId(d.applications, p.id); if (!a) throw bad('not found', 404);
    const by = body.by === 'club' ? 'club' : 'student';
    if (['applied', 'interview', 'offer', 'rejected', 'withdrawn', 'accepted'].includes(body.status)) { a.status = body.status; a.updated = today(); }
    if (body.next !== undefined) { const n = clip(body.next, 200); noPNC(n); a.next = n; }
    if (by === 'club') {
      const what = a.roleId ? ((byId(d.clubs, a.clubId) || { recruitment: { roles: [] } }).recruitment.roles.find((r) => r.id === a.roleId) || {}).title : (byId(d.opportunities, a.oppId) || {}).title;
      const W = { interview: ['invited you to an interview', '邀请你面试'], offer: ['made you an offer', '向你发出了录取'], rejected: ['closed your application', '结束了你的申请'] }[a.status];
      if (W) notify(`s:${a.studentId}`, 'application', `${(byId(d.clubs, a.clubId) || {}).name || 'The organiser'} ${W[0]} for ${what}.${a.next ? ' Next: ' + a.next : ''}`, `${(byId(d.clubs, a.clubId) || {}).zh || '主办方'}${W[1]}（${what}）。${a.next ? '下一步：' + a.next : ''}`, '#/me?tab=apps');
    } else if (a.status === 'accepted' && a.clubId) {
      const s = byId(d.students, a.studentId); const c = byId(d.clubs, a.clubId); const role = c && c.recruitment.roles.find((r) => r.id === a.roleId);
      if (role && !s.clubs.some((m) => m.clubId === c.id)) { s.clubs.push({ clubId: c.id, role: role.title, from: today().slice(0, 7), to: null }); c.members++; }
      notify(`c:${a.clubId}`, 'application', `${s.name} accepted your offer`, `${s.name} 接受了录取`, '#/hub?tab=recruit');
    }
    await S.save(); return a;
  });
  route('GET', '/api/campus/clubs/:id/applicants', async (req, body, p) => {
    const d = db(); const c = club(p.id);
    return d.applications.filter((a) => a.clubId === c.id).map((a) => {
      const s = byId(d.students, a.studentId); const role = c.recruitment.roles.find((r) => r.id === a.roleId); const o = a.oppId ? byId(d.opportunities, a.oppId) : null;
      return { ...a, student: s && { id: s.id, name: s.name, avatar: s.avatar, programme: s.programme, year: s.year, rating: s.rating }, roleTitle: role ? role.title : o ? o.title : '', fit: s ? E.roleFit(s, role ? role.tags : o ? o.tags : []) : null };
    });
  });

  /* ---------- club wiki contributions & club page editing ---------- */
  route('PATCH', '/api/campus/clubs/:id', async (req, body, p) => {
    const c = club(p.id);
    if (body.intro !== undefined) { const t = clip(body.intro, 500); noPNC(t); if (t) c.intro = t; }
    if (body.recruitment) {
      const r = body.recruitment;
      if (r.open !== undefined) c.recruitment.open = !!r.open;
      if (D.isValidDate(r.from)) c.recruitment.from = r.from;
      if (D.isValidDate(r.to)) c.recruitment.to = r.to;
      if (r.process !== undefined) { const t = clip(r.process, 200); noPNC(t); c.recruitment.process = t; }
      if (c.recruitment.to < c.recruitment.from) throw bad('Recruitment ends before it starts.');
    }
    if (body.commitment) {
      const m = body.commitment;
      if (m.hoursPerWeek !== undefined) c.commitment.hoursPerWeek = Math.max(0, Math.min(40, +m.hoursPerWeek || 0));
      if (m.fee !== undefined) c.commitment.fee = Math.max(0, Math.min(1000, +m.fee || 0));
      if (m.peak !== undefined) c.commitment.peak = clip(m.peak, 60);
    }
    await S.save(); return c;
  });
  route('POST', '/api/campus/clubs/:id/roles', async (req, body, p) => {
    const c = club(p.id); const title = clip(body.title, 80); noPNC(title, body.requirements);
    if (!title) throw bad('Role title required.');
    const r = { id: S.id('rl'), title, dept: clip(body.dept, 40) || (c.structure[0] || {}).dept || 'General', tags: tagsOf(`${title} ${body.requirements || ''}`), requirements: clip(body.requirements, 200) || '—', commitment: clip(body.commitment, 60) || `${c.commitment.hoursPerWeek} h/week` };
    c.recruitment.roles.push(r); await S.save(); return c;
  });
  route('DELETE', '/api/campus/clubs/:id/roles/:rid', async (req, body, p) => {
    const c = club(p.id); c.recruitment.roles = c.recruitment.roles.filter((r) => r.id !== p.rid); await S.save(); return c;
  });
  /* ---------- club space: announcements, members, create a club ---------- */
  route('POST', '/api/campus/clubs/:id/announcements', async (req, body, p) => {
    const c = club(p.id); const pw = power(c);
    if (!pw.canPost) throw bad('Only the president and members with posting rights can post announcements.', 403);
    const title = clip(body.title, 100); const text = clip(body.body, 1200); noPNC(title, text);
    if (title.length < 2) throw bad('Add a title.');
    if (text.length < 5) throw bad('Write the announcement.');
    const s = me();
    const a = { id: S.id('an'), by: pw.m && pw.m.canPost ? s.id : 'club', title, body: text, audience: body.audience === 'members' ? 'members' : 'public', pinned: !!body.pinned && pw.canManage, at: today() };
    c.announcements = c.announcements || []; c.announcements.unshift(a);
    if (body.notify !== false) {
      const d = db(); const to = new Set();
      for (const st of d.students) { if (st.id === s.id) continue; if (membership(st, c.id) || (a.audience === 'public' && (st.follows || []).includes(c.id))) to.add(st.id); }
      for (const sid of to) notify(`s:${sid}`, 'announcement', `${c.name}: ${title}`, `${c.zh || c.name}：${title}`, `#/club/${c.id}?tab=news`);
      a.notified = to.size;
    }
    await S.save(); return a;
  });
  route('PATCH', '/api/campus/clubs/:id/announcements/:aid', async (req, body, p) => {
    const c = club(p.id); const pw = power(c); const a = (c.announcements || []).find((x) => x.id === p.aid);
    if (!a) throw bad('announcement not found', 404);
    if (!pw.canManage) throw bad('Only the president can pin announcements.', 403);
    if (body.pinned !== undefined) a.pinned = !!body.pinned;
    await S.save(); return a;
  });
  route('DELETE', '/api/campus/clubs/:id/announcements/:aid', async (req, body, p) => {
    const c = club(p.id); const pw = power(c); const a = (c.announcements || []).find((x) => x.id === p.aid);
    if (!a) throw bad('announcement not found', 404);
    if (!pw.canManage && a.by !== me().id) throw bad('You can only delete your own announcements.', 403);
    c.announcements = c.announcements.filter((x) => x.id !== p.aid); await S.save(); return { ok: true };
  });
  route('POST', '/api/campus/clubs/:id/members/:sid/post', async (req, body, p) => {
    const c = club(p.id); if (!power(c).canManage) throw bad('Only the president can change posting rights.', 403);
    const m = membership(byId(db().students, p.sid), c.id); if (!m) throw bad('not a member', 404);
    if (m.rank === 'president') throw bad('The president can always post.');
    m.canPost = !!body.canPost; await S.save(); return m;
  });
  route('POST', '/api/campus/clubs/:id/join', async (req, body, p) => {
    const c = club(p.id); const s = me(); s.clubs = s.clubs || [];
    if (membership(s, c.id)) throw bad('You are already a member.');
    s.clubs.push({ clubId: c.id, role: 'Member', rank: 'member', canPost: false, from: today().slice(0, 7), to: null });
    c.members = (c.members || 0) + 1;
    s.follows = [...new Set([...(s.follows || []), c.id])];
    await S.save(); return { ok: true };
  });
  route('POST', '/api/campus/clubs/:id/leave', async (req, body, p) => {
    const c = club(p.id); const s = me(); const m = membership(s, c.id);
    if (!m) throw bad('You are not a member.');
    if (m.rank === 'president') throw bad('Hand the club over to a new president before leaving.');
    s.clubs = s.clubs.filter((x) => x !== m); c.members = Math.max(0, (c.members || 1) - 1);
    await S.save(); return { ok: true };
  });
  route('POST', '/api/campus/clubs', async (req, body) => {
    const d = db(); const s = me();
    const name = clip(body.name, 60); const intro = clip(body.intro, 500); noPNC(name, intro, body.short);
    if (name.length < 2) throw bad('Give the club a name.');
    if (intro.length < 10) throw bad('Describe what the club does (at least a sentence).');
    if (d.clubs.some((c) => [c.name, c.zh].some((n) => String(n || '').toLowerCase() === name.toLowerCase()))) throw bad('A club with this name already exists.', 409);
    const short = clip(body.short, 12) || name.split(/\s+/).map((w) => w[0]).join('').slice(0, 6).toUpperCase() || name.slice(0, 6);
    const base = String(short || name).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12);
    let id = base || S.id('club'); while (byId(d.clubs, id)) id = (base || 'club') + Math.floor(Math.random() * 1000);
    const CATS = ['academic', 'tech', 'arts', 'sports', 'service', 'culture'];
    const tags = (Array.isArray(body.tags) ? body.tags : []).filter((t) => LABEL.en[t]).slice(0, 5);
    const c = {
      id, name, zh: name, short, emoji: clip(body.emoji, 4) || '🌟', color: /^#[0-9a-f]{6}$/i.test(body.color || '') ? body.color : '#4f46e5',
      category: CATS.includes(body.category) ? body.category : 'academic', tags: tags.length ? tags : tagsOf(`${name} ${intro}`).slice(0, 4),
      members: 1, founded: +today().slice(0, 4), intro, createdBy: s.id, isNew: true,
      structure: [{ dept: 'Committee', duties: 'Runs the club', size: 1 }],
      recruitment: { open: body.recruiting !== false, from: today(), to: D.addDays(today(), 30), process: 'Sign up on the club page', roles: [] },
      commitment: { hoursPerWeek: Math.max(0, Math.min(40, +body.hoursPerWeek || 2)), fee: Math.max(0, Math.min(1000, +body.fee || 0)), peak: '—', eventsPerSem: 0 },
      achievements: [], reviews: [], qa: [], interviewTips: [], offers: [], needs: [], announcements: []
    };
    d.clubs.push(c);
    s.clubs = s.clubs || []; s.clubs.push({ clubId: id, role: 'President', rank: 'president', canPost: true, from: today().slice(0, 7), to: null });
    s.follows = [...new Set([...(s.follows || []), id])];
    d.persona.clubId = id; // the founder manages it in the Club Hub straight away
    c.announcements.push({ id: S.id('an'), by: s.id, title: `Welcome to ${name}!`, body: 'The club page is live. Post announcements here, open recruitment in the Club Hub and plan the first event.', audience: 'public', pinned: true, at: today(), key: 'welcome' });
    await S.save(); return c;
  });
  route('POST', '/api/campus/clubs/:id/follow', async (req, body, p) => {
    const c = club(p.id); const s = me(); s.follows = s.follows || [];
    s.follows = s.follows.includes(c.id) ? s.follows.filter((x) => x !== c.id) : [...s.follows, c.id];
    await S.save(); return { follows: s.follows };
  });
  route('POST', '/api/campus/clubs/:id/review', async (req, body, p) => {
    const c = club(p.id); const text = clip(body.text, 600); noPNC(text);
    if (text.length < 10) throw bad('Write at least a sentence.');
    const r = { year: +today().slice(0, 4), dept: clip(body.dept, 40) || 'Member', rating: Math.max(1, Math.min(5, +body.rating || 4)), workload: Math.max(1, Math.min(5, +body.workload || 3)), text, anonymous: true, at: today() };
    c.reviews.unshift(r); await S.save(); return c;
  });
  route('POST', '/api/campus/clubs/:id/interview', async (req, body, p) => {
    const c = club(p.id);
    const questions = (Array.isArray(body.questions) ? body.questions : String(body.questions || '').split(/\n+/)).map((q) => clip(q, 160)).filter(Boolean).slice(0, 6);
    const tips = clip(body.tips, 400); noPNC(tips, ...questions);
    if (!questions.length && tips.length < 10) throw bad('Add at least one question or a tip.');
    c.interviewTips.unshift({ dept: clip(body.dept, 40) || 'General', questions, tips, year: +today().slice(0, 4), anonymous: true });
    await S.save(); return c;
  });
  route('POST', '/api/campus/clubs/:id/qa', async (req, body, p) => {
    const c = club(p.id); const q = clip(body.q, 300); noPNC(q);
    if (q.length < 5) throw bad('Question is too short.');
    // answer from the club's own archive when possible
    const hit = E.answerFromArchive(q, db(), { clubId: c.id, lang: ui4(req, body) });
    const item = { q, a: null, by: 'anon', at: today(), suggested: hit.sources.length ? hit : null };
    c.qa.unshift(item);
    notify(`c:${c.id}`, 'question', `New question on your club page: "${q}"`, `社团主页有新提问：「${q}」`, `#/club/${c.id}?tab=qa`);
    await S.save(); return c;
  });
  route('POST', '/api/campus/clubs/:id/qa/:n/answer', async (req, body, p) => {
    const c = club(p.id); const item = c.qa[+p.n]; if (!item) throw bad('not found', 404);
    const a = clip(body.a, 600); noPNC(a); if (!a) throw bad('Write an answer.');
    item.a = a; item.answeredBy = c.short;
    await S.save(); return c;
  });

  /* ---------- club side: talent, resources, collabs ---------- */
  route('POST', '/api/campus/talent', async (req, body) => {
    const d = db(); return E.findTalent(clip(body.need, 600), d, R.loadRules(), { today: today(), clubId: d.persona.clubId });
  });
  route('POST', '/api/campus/invite', async (req, body) => {
    const d = db(); const s = byId(d.students, body.studentId); if (!s) throw bad('student not found', 404);
    const c = byId(d.clubs, d.persona.clubId);
    const need = E.parseNeed(clip(body.need, 600), R.loadRules(), today());
    const text = clip(body.text, 800) || E.inviteMessage(need, { tag: body.tag || 'event_planning' }, s, c, langOf(req, body));
    noPNC(text);
    const inv = { id: S.id('iv'), from: c.id, to: s.id, tag: body.tag, text, at: today(), status: 'sent', date: need.date || null };
    d.invites.unshift(inv);
    notify(`s:${s.id}`, 'invite', `${c.name} invited you to help with ${LABEL.en[body.tag] || 'an event'}`, `${c.zh || c.name} 邀请你帮忙：${LABEL.zh[body.tag] || '活动'}`, '#/me?tab=inbox');
    await S.save(); return inv;
  });
  route('PATCH', '/api/campus/invites/:id', async (req, body, p) => {
    const d = db(); const inv = byId(d.invites, p.id); if (!inv) throw bad('not found', 404);
    if (!['accepted', 'declined'].includes(body.status)) throw bad('status must be accepted or declined');
    inv.status = body.status; inv.reply = clip(body.reply, 300); noPNC(inv.reply);
    const s = byId(d.students, inv.to);
    notify(`c:${inv.from}`, 'invite', `${s.name} ${inv.status} your invite${inv.reply ? ': "' + inv.reply + '"' : ''}`, `${s.name}${inv.status === 'accepted' ? '接受' : '婉拒'}了你的邀请${inv.reply ? '：「' + inv.reply + '」' : ''}`, '#/hub?tab=talent');
    if (inv.status === 'accepted') s.experiences.unshift({ type: 'event', title: `${LABEL.en[inv.tag] || 'Helper'} for ${byId(d.clubs, inv.from).name}`, org: inv.from, date: inv.date || today(), outcome: 'Invited through the talent network', hours: 3 });
    await S.save(); return inv;
  });
  route('GET', '/api/campus/resources/:clubId', async (req, body, p) => { club(p.clubId); return E.matchResources(p.clubId, db()); });
  route('POST', '/api/campus/collabs', async (req, body) => {
    const d = db(); const from = d.persona.clubId; const to = club(body.to).id;
    if (to === from) throw bad('Pick another club.');
    const title = clip(body.title, 200); noPNC(title);
    if (!title) throw bad('Describe the collaboration.');
    const cb = { id: S.id('cb'), from, to, title, status: 'proposed', date: today(), offerId: body.offerId || null, needId: body.needId || null };
    d.collabs.unshift(cb);
    notify(`c:${to}`, 'collab', `${club(from).name} proposed a collaboration: ${title}`, `${club(from).zh} 向你们发起合作：${title}`, '#/connect?tab=collabs');
    await S.save(); return cb;
  });
  route('PATCH', '/api/campus/collabs/:id', async (req, body, p) => {
    const d = db(); const cb = byId(d.collabs, p.id); if (!cb) throw bad('not found', 404);
    if (['proposed', 'accepted', 'declined', 'done'].includes(body.status)) {
      cb.status = body.status; if (!cb.to && body.status === 'accepted') cb.to = d.persona.clubId;
      const other = cb.from === d.persona.clubId ? cb.to : cb.from;
      if (other) notify(`c:${other}`, 'collab', `${club(d.persona.clubId).name} marked "${cb.title}" as ${cb.status}`, `${club(d.persona.clubId).zh} 将合作「${cb.title}」标记为 ${cb.status}`, '#/connect?tab=collabs');
    }
    await S.save(); return cb;
  });
  route('POST', '/api/campus/clubs/:id/offers', async (req, body, p) => {
    const c = club(p.id); const kind = body.list === 'needs' ? 'needs' : 'offers';
    const title = clip(body.title, 160); noPNC(title, body.detail);
    if (!title) throw bad('title required');
    const item = { id: S.id(kind === 'needs' ? 'nd' : 'of'), type: ['sponsor', 'people', 'equipment', 'venue'].includes(body.type) ? body.type : 'equipment', tags: tagsOf(`${title} ${body.detail || ''}`), title, detail: clip(body.detail, 300) };
    c[kind].unshift(item); await S.save(); return c;
  });
  route('DELETE', '/api/campus/clubs/:id/offers/:oid', async (req, body, p) => {
    const c = club(p.id); c.offers = c.offers.filter((x) => x.id !== p.oid); c.needs = c.needs.filter((x) => x.id !== p.oid); await S.save(); return c;
  });

  /* ---------- wishes (reverse demand) ---------- */
  route('GET', '/api/campus/wishes', async () => ({ clusters: E.clusterWishes(db(), { today: today() }) }));
  route('POST', '/api/campus/wishes', async (req, body) => {
    const d = db(); const text = clip(body.text, 240); noPNC(text);
    if (text.length < 6) throw bad('Say a bit more about what you wish existed.');
    d.wishes.unshift({ id: S.id('w'), text, by: d.persona.studentId, at: today() });
    await S.save(); return { clusters: E.clusterWishes(d, { today: today() }) };
  });
  route('POST', '/api/campus/wishes/:key/plus', async (req, body, p) => {
    const d = db(); const cl = E.clusterWishes(d, { today: today() }).find((x) => x.key === p.key); if (!cl) throw bad('not found', 404);
    if (!cl.people.includes(d.persona.studentId)) d.wishes.unshift({ id: S.id('w'), text: cl.samples[0], by: d.persona.studentId, at: today() });
    await S.save(); return { clusters: E.clusterWishes(d, { today: today() }) };
  });
  route('POST', '/api/campus/wishes/respond', async (req, body) => {
    const d = db(); const c = byId(d.clubs, d.persona.clubId);
    const cl = E.clusterWishes(d, { today: today() }).find((x) => x.key === body.key); if (!cl) throw bad('cluster not found', 404);
    const label = LABEL.en[cl.tag] || 'Student-requested';
    if (body.as === 'project') {
      const pj = { id: S.id('pj'), title: clip(body.title, 120) || `${label} project`, owner: d.persona.studentId, status: 'recruiting', deadline: D.addDays(today(), 21), tags: cl.tag ? [cl.tag] : [], description: `Started from ${cl.count} student wishes: ${cl.samples.slice(0, 2).join(' / ')}`, needs: [{ role: 'Co-organiser', tags: ['event_planning'], filled: null }, { role: 'Promoter', tags: ['marketing'], filled: null }], members: [d.persona.studentId], fromWish: cl.key };
      d.projects.unshift(pj);
      for (const sid of cl.people) if (sid !== d.persona.studentId) notify(`s:${sid}`, 'wish', `A student project started from your wish: ${pj.title}`, `有同学根据你的需求发起了项目：${pj.title}`, `#/projects?p=${pj.id}`);
      await S.save(); return { project: pj };
    }
    const e = { id: S.id('ev'), title: clip(body.title, 120) || `${label} session`, clubId: c.id, category: 'workshop', date: D.addDays(today(), 14), start: '19:00', end: '21:00', venue: 'TBC', capacity: Math.max(30, cl.count * 4), registered: 0, deadline: D.addDays(today(), 12), fee: 0, link: null, tags: cl.tag ? [cl.tag] : [], description: `Requested by ${cl.count} students on the wish board.`, interested: [...cl.people], reviews: [], photos: [], status: 'proposed', source: { type: 'wish', by: c.id, at: today(), wishKey: cl.key } };
    d.events.push(e);
    for (const sid of cl.people) notify(`s:${sid}`, 'wish', `${c.name} is responding to your wish: ${e.title}`, `${c.zh} 回应了你的需求：${zt(e.title)}`, `#/ev/${e.id}`);
    await S.save(); return { event: e, notified: cl.people.length };
  });

  /* ---------- projects ---------- */
  route('POST', '/api/campus/projects', async (req, body) => {
    const d = db(); const title = clip(body.title, 120); noPNC(title, body.description);
    if (!title) throw bad('title required');
    const needs = (Array.isArray(body.needs) ? body.needs : []).slice(0, 6).map((n) => ({ role: clip(n.role || n, 60), tags: tagsOf(n.role || n), filled: null })).filter((n) => n.role);
    if (!needs.length) throw bad('Add at least one role you need.');
    const pj = { id: S.id('pj'), title, owner: d.persona.studentId, status: 'recruiting', deadline: D.isValidDate(body.deadline) ? body.deadline : D.addDays(today(), 21), tags: tagsOf(`${title} ${body.description || ''} ${needs.map((n) => n.role).join(' ')}`), description: clip(body.description, 600), needs, members: [d.persona.studentId] };
    d.projects.unshift(pj); await S.save();
    // suggest people for each open slot right away
    const suggestions = pj.needs.map((n) => ({ role: n.role, people: E.findTalent(n.role, d, R.loadRules(), { today: today() }).roles.flatMap((r) => r.candidates.filter((c) => c.id !== d.persona.studentId).slice(0, 3)) }));
    return { project: pj, suggestions };
  });
  route('POST', '/api/campus/projects/:id/join', async (req, body, p) => {
    const d = db(); const pj = byId(d.projects, p.id); if (!pj) throw bad('not found', 404);
    const n = pj.needs[+body.need]; if (!n) throw bad('slot not found', 404);
    if (n.filled) throw bad('That slot is taken.', 409);
    if (pj.members.includes(d.persona.studentId) && pj.owner !== d.persona.studentId) throw bad('You are already in this team.', 409);
    n.filled = d.persona.studentId; if (!pj.members.includes(n.filled)) pj.members.push(n.filled);
    if (pj.needs.every((x) => x.filled)) pj.status = 'full';
    if (pj.owner !== d.persona.studentId) notify(`s:${pj.owner}`, 'project', `${sName(d.persona.studentId)} joined "${pj.title}" as ${n.role}`, `${sName(d.persona.studentId)} 以「${n.role}」加入了「${pj.title}」`, `#/projects?p=${pj.id}`);
    await S.save(); return pj;
  });
  route('POST', '/api/campus/projects/:id/invite', async (req, body, p) => {
    const d = db(); const pj = byId(d.projects, p.id); if (!pj) throw bad('not found', 404);
    const s = byId(d.students, body.studentId); if (!s) throw bad('student not found', 404);
    notify(`s:${s.id}`, 'project', `${sName(d.persona.studentId)} invited you to join "${pj.title}"`, `${sName(d.persona.studentId)} 邀请你加入「${pj.title}」`, `#/projects?p=${pj.id}`);
    await S.save(); return { ok: true };
  });

  /* ---------- club memory ---------- */
  route('POST', '/api/campus/memory/ask', async (req, body) => E.answerFromArchive(clip(body.question, 400), db(), { clubId: body.clubId || null, lang: ui4(req, body) }));
  route('POST', '/api/campus/archive', async (req, body) => {
    const d = db(); const c = club(body.clubId || d.persona.clubId);
    const title = clip(body.title, 140), text = clip(body.body, 3000); noPNC(title, text);
    if (!title || text.length < 20) throw bad('Add a title and a few sentences.');
    const kind = ['event_report', 'sponsor', 'vendor', 'lesson', 'handover', 'template'].includes(body.kind) ? body.kind : 'lesson';
    const a = { id: S.id('ar'), clubId: c.id, year: +today().slice(0, 4), kind, title, tags: tagsOf(`${title} ${text}`), body: text, eventId: body.eventId || null };
    d.archive.unshift(a); await S.save(); return a;
  });
  route('GET', '/api/campus/handover/:clubId', async (req, body, p) => { club(p.clubId); return E.handover(p.clubId, db(), { today: today(), lang: ui4(req) }); });
  route('GET', '/api/campus/analytics/:clubId', async (req, body, p) => { club(p.clubId); return E.clubAnalytics(p.clubId, db(), { today: today() }); });

  /* ---------- CV ---------- */
  route('POST', '/api/campus/cv', async (req, body) => {
    const d = db(); const lang = langOf(req, body);
    const cv = E.cvFor(d.persona.studentId, d, { lang });
    if (!body.polish || !llm.isConfigured()) return { ...cv, mode: 'template' };
    // LLM rewrites for a target (e.g. master's application); code rejects any number not in the record
    try {
      const target = clip(body.target, 200) || "a master's programme application";
      const msg = await llm.chat({ temperature: 0.4, maxTokens: 700, messages: [
        { role: 'system', content: `Rewrite CV bullets for ${target}. Use strong verbs. Keep every fact; never add numbers, awards, titles or organisations that are not given. Reply in ${lang === 'zh' ? 'Simplified Chinese' : 'English'}, one bullet per line starting with "• ".` },
        { role: 'user', content: cv.bullets.map((b) => `• ${b.text}`).join('\n') }] });
      const text = String(msg.content || '').trim();
      const nums = (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      const unknown = nums.filter((n) => !cv.facts.numbers.includes(n));
      if (!text || unknown.length) return { ...cv, mode: 'template', rejected: unknown.length ? `The AI version added numbers not in your record (${unknown.slice(0, 3).join(', ')}), so the fact-checked version is shown.` : 'Empty AI reply.' };
      return { ...cv, polished: text, mode: 'llm' };
    } catch (e) { return { ...cv, mode: 'template', rejected: `AI unavailable: ${e.message.slice(0, 80)}` }; }
  });
}

module.exports = { register, PNC_RE };
