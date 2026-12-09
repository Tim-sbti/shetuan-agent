'use strict';
const ZHT = require('../../public/content-zh.js'); // Chinese display text for the demo dataset
const L10 = { ms: require('../../public/lang-ms.js').dict, ru: require('../../public/lang-ru.js').dict }; // Malay / Russian
const trFor = (lang) => (lang === 'zh' ? (s) => ZHT[s] || s : L10[lang] ? (s) => L10[lang][s] || s : (s) => s);
// Campus engines: matching, comparison, poster extraction, talent search, resource exchange,
// demand clustering, club memory search, handover packs, CV bullets and club analytics.
// All deterministic and explainable: every result carries the reasons it was chosen.

const D = require('../dates');
const { tagsOf, programmeOf, tokens, LABEL, hasWord } = require('./taxonomy');
const { parseRequest } = require('../parser');

const byId = (arr, id) => arr.find((x) => x.id === id);
const uniq = (a) => [...new Set(a)];
const jaccard = (a, b) => { const A = new Set(a), B = new Set(b); const i = [...A].filter((x) => B.has(x)).length; return A.size + B.size ? i / (A.size + B.size - i) : 0; };

/* ------------------------------------------------------------------ */
/* Profile from free text                                              */
/* ------------------------------------------------------------------ */

const GOAL_CUES = /(want|wants|hope|hoping|looking for|interested in|goal|aim|learn|gain|build|get into|career in|move into|希望|想|目标|学习|积累|感兴趣|打算|进入)/i;
const SKILL_CUES = /(good at|can |skilled|experience in|experienced|i do |i shoot|i edit|know how|have .* skills|ability|会|擅长|具备|能力|熟悉|做过)/i;
const KIND_WORDS = [
  ['competition', /(competition|contest|case comp|challenge|hackathon|比赛|竞赛|商赛)/i], ['volunteer', /(volunteer|志愿|公益)/i], ['research', /(research assistant|\bra\b|lab|科研|研究助理)/i],
  ['visit', /(company visit|industry visit|office tour|企业参访|参访)/i], ['role', /(join a club|join club|recruit|招新|加入社团)/i], ['crew', /(paid|gig|crew|helper|临时|兼职)/i], ['project', /(team ?mate|teammates|组队|队友|project)/i]
];

function profileFromText(text) {
  const raw = String(text || '');
  const clauses = raw.split(/[，,。.;；!?！？\n]|\band\b|\balso\b|\bbut\b|同时|而且|并且|还/i).map((c) => c.trim()).filter(Boolean);
  const prof = { programme: programmeOf(raw), skills: [], goals: [], interests: [], kinds: [], availability: [] };
  for (const c of clauses) {
    let tags = tagsOf(c);
    const isProgrammeClause = /(major|student|studying|专业|学生|year \d|大[一二三四])/i.test(c) && programmeOf(c);
    if (isProgrammeClause) tags = tags.filter((t) => t !== prof.programme && !(prof.programme === 'accounting' && t === 'accounting'));
    if (!tags.length) continue;
    if (SKILL_CUES.test(c)) prof.skills.push(...tags);
    else if (GOAL_CUES.test(c)) prof.goals.push(...tags);
    else prof.interests.push(...tags);
  }
  for (const [k, re] of KIND_WORDS) if (re.test(raw)) prof.kinds.push(k);
  if (/(weekend|saturday|sunday|周末|周六|周日)/i.test(raw)) prof.availability.push('weekend');
  if (/(evening|night|after class|晚上|下课后)/i.test(raw)) prof.availability.push('weekday_evening');
  prof.skills = uniq(prof.skills); prof.goals = uniq(prof.goals); prof.interests = uniq(prof.interests.filter((t) => !prof.goals.includes(t) && !prof.skills.includes(t)));
  prof.empty = !prof.programme && !prof.skills.length && !prof.goals.length && !prof.interests.length;
  return prof;
}

function profileOfStudent(s) {
  return { programme: s.programme, skills: s.skills.map((x) => x.tag), skillLevel: Object.fromEntries(s.skills.map((x) => [x.tag, x.level])), goals: s.goals, interests: s.interests, kinds: [], availability: s.availability, friends: s.friends || [], follows: s.follows || [], studentId: s.id };
}

function mergeProfiles(base, extra) {
  if (!base) return extra;
  if (!extra) return base;
  return {
    ...base,
    programme: extra.programme || base.programme,
    skills: uniq([...(extra.skills || []), ...base.skills]),
    goals: uniq([...(extra.goals || []), ...base.goals]),
    interests: uniq([...(extra.interests || []), ...base.interests]),
    kinds: uniq([...(extra.kinds || []), ...(base.kinds || [])]),
    availability: extra.availability && extra.availability.length ? extra.availability : base.availability,
    fromText: { skills: extra.skills || [], goals: extra.goals || [], interests: extra.interests || [] }
  };
}

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

const PROGRAMME_TAG = { accounting: 'accounting', finance: 'finance', cs: 'coding', communication: 'writing', design: 'design', economics: 'finance', law: 'law', business: 'marketing', engineering: 'robotics', chinese: 'language' };

function candidates(data, today) {
  const out = [];
  for (const e of data.events) if (e.date >= today && e.status !== 'proposed') out.push({ kind: 'event', id: e.id, title: e.title, org: e.clubId, orgName: e.org, tags: e.tags, date: e.date, start: e.start, deadline: e.deadline, category: e.category, interested: e.interested, full: e.capacity && e.registered >= e.capacity, ref: e });
  for (const o of data.opportunities) if (!o.deadline || o.deadline >= today) out.push({ kind: 'opportunity', id: o.id, title: o.title, org: o.clubId, orgName: o.org, tags: o.tags, deadline: o.deadline, oppKind: o.kind, programmes: o.programmes, commitment: o.commitment, reward: o.reward, ref: o });
  for (const c of data.clubs) if (c.recruitment.open && c.recruitment.to >= today) for (const r of c.recruitment.roles) {
    if (data.opportunities.some((o) => o.roleId === r.id)) continue; // already listed as an opportunity
    out.push({ kind: 'role', id: `${c.id}:${r.id}`, title: `${r.title} – ${c.name}`, org: c.id, tags: uniq([...r.tags]), deadline: c.recruitment.to, commitment: r.commitment, ref: r });
  }
  for (const p of data.projects) for (const [i, n] of p.needs.entries()) if (!n.filled && p.status === 'recruiting') out.push({ kind: 'project', id: `${p.id}:${i}`, projectId: p.id, title: `${n.role} – ${p.title}`, tags: n.tags, deadline: p.deadline, ref: p });
  return out;
}

function scoreItem(prof, it, ctx) {
  let score = 0; const reasons = [];
  const tags = it.tags || [];
  for (const t of tags) {
    if (prof.goals.includes(t)) { score += 4; reasons.push({ k: 'goal', tag: t }); }
    else if (prof.skills.includes(t)) { const lvl = (prof.skillLevel && prof.skillLevel[t]) || 2; score += 2 + lvl; reasons.push({ k: 'skill', tag: t }); }
    else if (prof.interests.includes(t)) { score += 2.5; reasons.push({ k: 'interest', tag: t }); }
  }
  if (prof.programme) {
    if (it.programmes && it.programmes.includes(prof.programme)) { score += 3; reasons.push({ k: 'programme', p: prof.programme }); }
    else if (tags.includes(PROGRAMME_TAG[prof.programme]) && !reasons.some((r) => r.tag === PROGRAMME_TAG[prof.programme])) { score += 1.5; reasons.push({ k: 'programme', p: prof.programme }); }
  }
  const kindMap = { event: it.category === 'competition' ? 'competition' : it.category === 'volunteer' ? 'volunteer' : 'event', opportunity: it.oppKind, role: 'role', project: 'project' };
  if (prof.kinds && prof.kinds.includes(kindMap[it.kind])) { score += 2.5; reasons.push({ k: 'kind', kind: kindMap[it.kind] }); }
  if (prof.follows && it.org && prof.follows.includes(it.org)) { score += 1.5; reasons.push({ k: 'follows' }); }
  if (it.interested && prof.friends) {
    const f = it.interested.filter((x) => prof.friends.includes(x));
    if (f.length) { score += Math.min(3, f.length); reasons.push({ k: 'friends', ids: f }); }
  }
  const dl = it.deadline || it.date;
  if (dl) { const days = D.diffDays(dl, ctx.today); if (days >= 0 && days <= 7) { score += 0.5; reasons.push({ k: 'closing', days }); } }
  if (it.date && prof.availability && prof.availability.length) {
    const weekend = [0, 6].includes(D.weekday(it.date));
    const evening = it.start && it.start >= '17:00';
    const ok = (weekend && prof.availability.includes('weekend')) || (!weekend && evening && prof.availability.includes('weekday_evening')) || (!weekend && !evening && prof.availability.includes('weekday_day'));
    if (ok) { score += 0.5; reasons.push({ k: 'fits_time' }); } else if (!weekend || !prof.availability.includes('weekend')) { score -= 1.5; reasons.push({ k: 'clash' }); }
  }
  if (it.full) { score -= 1; reasons.push({ k: 'full' }); }
  if (prof.studentId && it.kind === 'role' && ctx.data.applications.some((a) => a.studentId === prof.studentId && `${a.clubId}:${a.roleId}` === it.id)) { score -= 10; reasons.push({ k: 'applied' }); }
  return { score: Math.round(score * 10) / 10, reasons };
}

function matchProfile(prof, data, { today = D.today(), limit = 12, perKind = 4, minScore = 4 } = {}) {
  const ctx = { today, data };
  const scored = candidates(data, today).map((it) => ({ ...it, ...scoreItem(prof, it, ctx) })).filter((x) => x.score >= minScore);
  scored.sort((a, b) => b.score - a.score || String(a.deadline || a.date).localeCompare(String(b.deadline || b.date)));
  const out = [], count = {};
  for (const s of scored) { count[s.kind] = (count[s.kind] || 0) + 1; if (count[s.kind] <= perKind) out.push(s); if (out.length >= limit) break; }
  return out.map(({ ref, ...x }) => x);
}

function clubFit(prof, club) {
  let score = 0; const reasons = [];
  for (const t of club.tags) {
    if (prof.goals.includes(t)) { score += 4; reasons.push({ k: 'goal', tag: t }); }
    else if (prof.skills.includes(t)) { score += 3; reasons.push({ k: 'skill', tag: t }); }
    else if (prof.interests.includes(t)) { score += 2; reasons.push({ k: 'interest', tag: t }); }
  }
  return { score, reasons };
}

/* ------------------------------------------------------------------ */
/* Club comparison                                                     */
/* ------------------------------------------------------------------ */

function compareClubs(ids, data, { profile = null, today = D.today() } = {}) {
  const rows = ids.map((id) => byId(data.clubs, id)).filter(Boolean).map((c) => {
    const avg = (k) => (c.reviews.length ? Math.round((c.reviews.reduce((s, r) => s + r[k], 0) / c.reviews.length) * 10) / 10 : null);
    const upcoming = data.events.filter((e) => e.clubId === c.id && e.date >= today).length;
    return {
      id: c.id, name: c.name, emoji: c.emoji, color: c.color, hoursPerWeek: c.commitment.hoursPerWeek, fee: c.commitment.fee, peak: c.commitment.peak, eventsPerSem: c.commitment.eventsPerSem,
      members: c.members, rating: avg('rating'), workload: avg('workload'), reviews: c.reviews.length, recruiting: c.recruitment.open && c.recruitment.to >= today, recruitTo: c.recruitment.to, recruitFrom: c.recruitment.from,
      roles: c.recruitment.roles.map((r) => r.title), achievements: c.achievements, upcoming, fit: profile ? clubFit(profile, c) : null
    };
  });
  const verdict = [];
  if (rows.length >= 2) {
    const lightest = [...rows].sort((a, b) => a.hoursPerWeek - b.hoursPerWeek)[0];
    const busiest = [...rows].sort((a, b) => b.eventsPerSem - a.eventsPerSem)[0];
    const best = [...rows].filter((r) => r.rating).sort((a, b) => b.rating - a.rating)[0];
    verdict.push({ k: 'lightest', id: lightest.id, v: lightest.hoursPerWeek });
    verdict.push({ k: 'most_events', id: busiest.id, v: busiest.eventsPerSem });
    if (best) verdict.push({ k: 'best_rated', id: best.id, v: best.rating });
    if (profile) { const fit = [...rows].sort((a, b) => b.fit.score - a.fit.score)[0]; if (fit.fit.score > 0) verdict.push({ k: 'best_fit', id: fit.id, v: fit.fit.score }); }
    const open = rows.filter((r) => r.recruiting);
    if (open.length) verdict.push({ k: 'recruiting_now', ids: open.map((r) => r.id) });
  }
  return { rows, verdict };
}

/* ------------------------------------------------------------------ */
/* Poster / promo text -> structured event                              */
/* ------------------------------------------------------------------ */

const CATEGORY = { workshop: 'workshop', talk: 'talk', competition: 'competition', sports: 'sports', performance: 'performance', trip: 'social', recruitment: 'career', charity: 'volunteer', cultural: 'culture', social: 'social', other: 'social' };

function extractEvent(text, data, rules, { today = D.today() } = {}) {
  const raw = String(text || '').trim();
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '').trim()).filter(Boolean);
  const p = parseRequest(raw, { rules, today });
  const lower = raw.toLowerCase();
  const found = {};
  // title: first line that is not just date/time/venue info
  const infoRe = /^(date|time|venue|where|when|fee|register|rsvp|日期|时间|地点|报名|费用)\b|^\d{1,2}[\/.-]\d|^(mon|tue|wed|thu|fri|sat|sun)/i;
  found.title = (lines.find((l) => /[a-z一-鿿]{3,}/i.test(l) && !infoRe.test(l) && l.length <= 90) || p.title || '').replace(/[*_#]+/g, '').trim();
  // organiser
  let org = null;
  for (const c of data.clubs) {
    const words = [c.name.toLowerCase(), c.short.toLowerCase()];
    if (words.some((w) => w.length > 2 && hasWord(lower, w)) || (c.zh && raw.includes(c.zh))) { org = c.id; break; }
  }
  const venueRule = rules.venues.find((v) => v.id === p.venueId);
  const link = (raw.match(/https?:\/\/[^\s)]+|\b(?:forms\.gle|bit\.ly|tinyurl\.com)\/[^\s)]+/i) || [null])[0];
  let fee = null;
  if (/\b(free|no fee|free entry)\b|免费/.test(lower)) fee = 0;
  const feeM = lower.match(/(?:fee|ticket|entry|admission|price|报名费|门票)[^\d\n]{0,12}rm\s?(\d+(?:\.\d+)?)/) || lower.match(/rm\s?(\d+(?:\.\d+)?)\s*(?:\/|per)?\s*(?:pax|person|ticket|entry)/);
  if (feeM) fee = Number(feeM[1]);
  let deadline = null;
  const dlM = raw.match(/(?:register|registration|sign[- ]?up|apply|rsvp|submit)[^\n]{0,20}?(?:by|before|closes?|deadline|until)[:：\s]*([^\n.]+)/i) || raw.match(/(?:deadline|截止|报名截止)[:：\s]*([^\n。]+)/i);
  if (dlM) { const dp = parseRequest(dlM[1], { rules, today }); deadline = dp.date; }
  const capM = lower.match(/(?:limited to|only|max(?:imum)?|capacity|up to)\s*(\d{1,4})\s*(?:seats|spots|places|pax|people|participants)?/) || lower.match(/(\d{1,4})\s*(?:seats|spots|places)\b/) || raw.match(/名额\s*(\d{1,4})/);
  const capacity = capM ? Number(capM[1]) : null;
  const tags = tagsOf(raw);
  const draft = {
    title: found.title || p.title, clubId: org, category: tags.includes('career') && p.type === 'talk' ? 'career' : CATEGORY[p.type] || 'social', date: p.date, start: p.startTime, end: p.endTime,
    venue: venueRule ? venueRule.en.replace(' (sample)', '') : (p.offCampus ? 'Off-campus' : null), capacity, deadline, fee, link, tags, description: lines.slice(1, 6).join(' ').slice(0, 400)
  };
  const missing = ['title', 'date', 'start', 'venue'].filter((k) => !draft[k]);
  // duplicates: same date and similar title, or same link
  const tk = tokens(draft.title);
  const duplicates = data.events.map((e) => {
    const sim = jaccard(tk, tokens(e.title));
    const sameDay = draft.date && e.date === draft.date;
    const sameLink = link && e.link && e.link === link;
    const score = sameLink ? 1 : sameDay ? sim + 0.3 : sim * 0.6;
    return { id: e.id, title: e.title, date: e.date, similarity: Math.round(Math.min(1, score) * 100) / 100 };
  }).filter((x) => x.similarity >= 0.55).sort((a, b) => b.similarity - a.similarity).slice(0, 3);
  return { draft, missing, duplicates, ambiguities: p.ambiguities };
}

/* ------------------------------------------------------------------ */
/* Talent search                                                       */
/* ------------------------------------------------------------------ */

const PEOPLE_TAGS = ['photography', 'video', 'design', 'hosting', 'coding', 'writing', 'event_planning', 'music', 'public_speaking', 'data', 'marketing', 'language', 'dance', 'research', 'robotics', 'investment', 'finance', 'accounting'];
const COUNT_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, 一: 1, 一个: 1, 两: 2, 两个: 2, 二: 2, 三: 3, 三个: 3, 四: 4, 五: 5 };

function parseNeed(text, rules, today) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const { TAGS } = require('./taxonomy');
  const roles = [];
  for (const tag of PEOPLE_TAGS) {
    const words = TAGS[tag];
    const w = words.find((x) => hasWord(lower, x));
    if (!w) continue;
    let count = 1;
    const re = /[一-鿿]/.test(w)
      ? new RegExp(`(\\d+|一个|两个|三个|一|两|二|三|四|五)\\s*(?:个|名|位)?\\s*${w}`)
      : new RegExp(`(\\d+|a|an|one|two|three|four|five)\\s+(?:[a-z-]+\\s+){0,2}${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    const m = raw.match(re);
    if (m) count = /^\d+$/.test(m[1]) ? +m[1] : COUNT_WORDS[m[1].toLowerCase()] || 1;
    roles.push({ tag, count: Math.min(count, 10) });
  }
  const p = parseRequest(raw, { rules, today });
  return { roles, date: p.date, start: p.startTime, weekend: p.date ? [0, 6].includes(D.weekday(p.date)) : /weekend|saturday|sunday|周末|周六|周日/i.test(raw), evening: p.startTime ? p.startTime >= '17:00' : /evening|night|晚上/i.test(raw) };
}

function findTalent(needText, data, rules, { today = D.today(), clubId = null } = {}) {
  const need = parseNeed(needText, rules, today);
  const result = need.roles.map((role) => {
    const cands = data.students.map((s) => {
      const sk = s.skills.find((x) => x.tag === role.tag);
      if (!sk) return null;
      let score = sk.level * 4; const reasons = [{ k: 'level', tag: role.tag, v: sk.level }];
      const exp = s.experiences.filter((e) => tagsOf(`${e.title} ${e.outcome}`).includes(role.tag) || (role.tag === 'video' && /livestream|video|edit/i.test(e.title)));
      if (exp.length) { score += exp.length * 2; reasons.push({ k: 'experience', title: exp[0].title, outcome: exp[0].outcome }); }
      if (s.rating) { score += (s.rating - 4) * 2; reasons.push({ k: 'rating', v: s.rating }); }
      if (!s.openToShortTerm) { score -= 6; reasons.push({ k: 'not_open' }); } else reasons.push({ k: 'open' });
      if (need.weekend !== null && need.weekend !== undefined) {
        const ok = need.weekend ? s.availability.includes('weekend') : (need.evening ? s.availability.includes('weekday_evening') : true);
        if (ok) { score += 2; reasons.push({ k: 'available' }); } else { score -= 4; reasons.push({ k: 'unavailable' }); }
      }
      if (need.date) {
        const clash = data.events.find((e) => e.date === need.date && e.interested.includes(s.id));
        if (clash) { score -= 3; reasons.push({ k: 'busy', title: clash.title }); }
      }
      if (clubId && s.clubs.some((c) => c.clubId === clubId)) { score += 1; reasons.push({ k: 'member' }); }
      return { id: s.id, name: s.name, avatar: s.avatar, programme: s.programme, score: Math.round(score * 10) / 10, reasons };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    const clubs = data.clubs.filter((c) => c.id !== clubId).flatMap((c) => c.offers.filter((o) => o.tags.includes(role.tag)).map((o) => ({ clubId: c.id, name: c.name, emoji: c.emoji, offer: o.title, offerId: o.id })));
    return { tag: role.tag, count: role.count, candidates: cands.slice(0, Math.max(3, role.count + 2)), clubs };
  });
  return { need, roles: result };
}

function inviteMessage(need, role, cand, club, lang = 'en') {
  const when = need.date ? `${need.date}${need.start ? ' ' + need.start : ''}` : (lang === 'zh' ? '（日期待定）' : '(date TBC)');
  const tagName = LABEL[lang][role.tag];
  return lang === 'zh'
    ? `你好 ${cand.name}！我们是${club ? club.name : '一个学生社团'}，${when} 需要${tagName}方面的帮手。在平台上看到你的经历，觉得很合适。大概需要 2–3 小时，会提供证书和署名。有兴趣的话回复一下就好～`
    : `Hi ${cand.name}! ${club ? club.name : 'Our club'} needs help with ${tagName.toLowerCase()} on ${when}. Your experience on the platform looks like a great fit. It is about 2–3 hours, with a certificate and credit. Interested? Just reply here.`;
}

/* ------------------------------------------------------------------ */
/* Resource exchange between clubs                                     */
/* ------------------------------------------------------------------ */

function matchResources(clubId, data) {
  const me = byId(data.clubs, clubId);
  if (!me) return { forNeeds: [], forOffers: [] };
  const forNeeds = me.needs.map((need) => {
    const matches = [];
    for (const c of data.clubs) {
      if (c.id === me.id) continue;
      for (const o of c.offers) {
        const overlap = o.tags.filter((t) => need.tags.includes(t));
        const typeMatch = o.type === need.type;
        if (!overlap.length && !(typeMatch && need.type !== 'people')) continue;
        let score = overlap.length * 3 + (typeMatch ? 2 : 0);
        const reasons = [];
        if (overlap.length) reasons.push({ k: 'tags', tags: overlap });
        if (typeMatch) reasons.push({ k: 'type', type: o.type });
        // reciprocity: they need something we offer
        const swap = c.needs.map((n) => ({ n, o: me.offers.find((mo) => mo.tags.some((t) => n.tags.includes(t)) || (mo.type === n.type && n.type !== 'people')) })).find((x) => x.o);
        if (swap) { score += 3; reasons.push({ k: 'swap', theyNeed: swap.n.title, weOffer: swap.o.title }); }
        matches.push({ clubId: c.id, name: c.name, emoji: c.emoji, offerId: o.id, offer: o.title, detail: o.detail, score, reasons, swap: !!swap });
      }
    }
    matches.sort((a, b) => b.score - a.score);
    return { need, matches: matches.slice(0, 4) };
  });
  const forOffers = me.offers.map((offer) => ({
    offer,
    wantedBy: data.clubs.filter((c) => c.id !== me.id).flatMap((c) => c.needs.filter((n) => n.tags.some((t) => offer.tags.includes(t)) || (n.type === offer.type && n.type !== 'people')).map((n) => ({ clubId: c.id, name: c.name, emoji: c.emoji, need: n.title, needId: n.id })))
  }));
  return { forNeeds, forOffers };
}

/* ------------------------------------------------------------------ */
/* Student wishes -> demand signals                                    */
/* ------------------------------------------------------------------ */

function clusterWishes(data, { today = D.today(), strong = 5 } = {}) {
  const tagged = data.wishes.map((w) => ({ ...w, tags: tagsOf(w.text) }));
  const freq = {};
  for (const w of tagged) for (const t of w.tags) freq[t] = (freq[t] || 0) + 1;
  const groups = {};
  for (const w of tagged) {
    const key = w.tags.length ? [...w.tags].sort((a, b) => freq[b] - freq[a] || a.localeCompare(b))[0] : 'other:' + (tokens(w.text)[0] || w.id);
    (groups[key] = groups[key] || []).push(w);
  }
  return Object.entries(groups).map(([key, ws]) => {
    const people = uniq(ws.map((w) => w.by));
    const tag = key.startsWith('other:') ? null : key;
    const responders = tag ? data.clubs.map((c) => ({ c, s: (c.tags.includes(tag) ? 3 : 0) + c.offers.filter((o) => o.tags.includes(tag)).length * 2 })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => ({ clubId: x.c.id, name: x.c.name, emoji: x.c.emoji })) : [];
    const related = tag ? data.events.filter((e) => e.date >= today && e.tags.includes(tag)).slice(0, 2).map((e) => ({ id: e.id, title: e.title, date: e.date })) : [];
    const projects = tag ? data.projects.filter((p) => p.tags.includes(tag) && p.status !== 'closed').map((p) => ({ id: p.id, title: p.title })) : [];
    return { key, tag, count: people.length, strong: people.length >= strong, samples: ws.slice(0, 4).map((w) => w.text), wishIds: ws.map((w) => w.id), people, responders, related, projects };
  }).sort((a, b) => b.count - a.count);
}

/* ------------------------------------------------------------------ */
/* Club memory: BM25 search, answers, handover pack                    */
/* ------------------------------------------------------------------ */

function searchArchive(query, data, { clubId = null, limit = 4 } = {}) {
  const docs = data.archive.filter((a) => !clubId || a.clubId === clubId);
  const q = uniq(tokens(query));
  if (!q.length || !docs.length) return [];
  const toks = docs.map((d) => tokens(`${d.title} ${d.title} ${d.body} ${(d.tags || []).join(' ')} ${d.kind}`));
  const avg = toks.reduce((s, t) => s + t.length, 0) / toks.length;
  const df = {}; for (const t of q) df[t] = toks.filter((ts) => ts.includes(t)).length;
  const k1 = 1.4, b = 0.75, N = docs.length;
  const need = Math.min(2, q.length); // a single shared word is not enough evidence
  return docs.map((d, i) => {
    let s = 0;
    if (q.filter((t) => toks[i].includes(t)).length < need) return { doc: d, score: 0 };
    for (const t of q) {
      const tf = toks[i].filter((x) => x === t).length;
      if (!tf) continue;
      const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
      s += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * toks[i].length / avg));
    }
    return { doc: d, score: Math.round(s * 100) / 100 };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}

function bestSentences(body, query, n = 2) {
  const q = new Set(tokens(query));
  const sents = body.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
  return sents.map((s, i) => ({ s, i, sc: tokens(s).filter((t) => q.has(t)).length })).sort((a, b) => b.sc - a.sc || a.i - b.i).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}

function answerFromArchive(question, data, { clubId = null, lang = 'en' } = {}) {
  const hits = searchArchive(question, data, { clubId });
  const T4 = trFor(lang);
  if (!hits.length) return { answer: L10[lang] ? T4('none') : lang === 'zh' ? '往届记录里没有找到相关内容。可以把这次的经验记下来，留给下一届。' : 'Nothing about this in past records yet. Record what you learn this time so the next committee has it.', sources: [] };
  const zhT = trFor(lang);
  // Chinese: the archive entries are short, so show the whole translated entry instead of picking English sentences
  const lines = hits.slice(0, 3).map((h, i) => `[${i + 1}] ${zhT(h.doc.title)} (${h.doc.year}): ${lang !== 'en' && zhT(h.doc.body) !== h.doc.body ? zhT(h.doc.body) : bestSentences(h.doc.body, question).join(' ')}`);
  const head = lang === 'zh' ? '往届干部留下的记录：' : T4('What past committees recorded:');
  return { answer: `${head}\n${lines.join('\n')}`, sources: hits.slice(0, 3).map((h, i) => ({ n: i + 1, id: h.doc.id, title: zhT(h.doc.title), year: h.doc.year, kind: h.doc.kind, score: h.score })) };
}

function handover(clubId, data, { today = D.today(), lang = 'en' } = {}) {
  const c = byId(data.clubs, clubId);
  if (!c) return null;
  const arch = data.archive.filter((a) => a.clubId === clubId).sort((a, b) => b.year - a.year);
  const kinds = (k) => arch.filter((a) => a.kind === k);
  const evPast = data.events.filter((e) => e.clubId === clubId && e.date < today);
  const evNext = data.events.filter((e) => e.clubId === clubId && e.date >= today);
  const openCollabs = data.collabs.filter((x) => (x.from === clubId || x.to === clubId) && x.status !== 'done');
  const zh = lang === 'zh';
  const T = trFor(lang);
  const H = (en, z) => (zh ? z : T(en)); // section headings
  const sec = (title, items) => (items.length ? [`## ${title}`, ...items, ''] : []);
  const body = [
    `# ${H('Handover pack', '交接手册')} – ${zh ? c.zh || c.name : T(c.name)}`, `${H('Generated', '生成日期')}: ${today}`, '',
    ...sec(H('Structure', '组织架构'), c.structure.map((s) => `- ${T(s.dept)} (${s.size}): ${T(s.duties)}`)),
    ...sec(H('Past event reports', '往届活动报告'), kinds('event_report').map((a) => `- [${a.year}] ${T(a.title)}: ${T(a.body)}`)),
    ...sec(H('Sponsorship know-how', '赞助经验'), kinds('sponsor').map((a) => `- [${a.year}] ${T(a.body)}`)),
    ...sec(H('Vendors', '供应商'), kinds('vendor').map((a) => `- [${a.year}] ${T(a.body)}`)),
    ...sec(H('Lessons learned', '教训'), kinds('lesson').map((a) => `- [${a.year}] ${T(a.body)}`)),
    ...sec(H('Previous handover notes', '上届交接备注'), kinds('handover').map((a) => `- [${a.year}] ${T(a.body)}`)),
    ...sec(H('What we can offer other clubs', '我们能提供的资源'), c.offers.map((o) => `- ${T(o.title)} – ${T(o.detail)}`)),
    ...sec(H('What we still need', '仍在寻找的资源'), c.needs.map((n) => `- ${T(n.title)}${n.date ? ' (' + n.date + ')' : ''}`)),
    ...sec(H('Open collaborations', '进行中的合作'), openCollabs.map((x) => `- ${T(x.title)} [${x.status}]`)),
    ...sec(H('Upcoming events', '接下来的活动'), evNext.map((e) => `- ${e.date} ${T(e.title)}`)),
    ...sec(H('Recent past events', '近期已办活动'), evPast.map((e) => `- ${e.date} ${T(e.title)} – ${e.registered} ${H('people', '人')}`))
  ].join('\n');
  return { clubId, title: `${H('Handover pack', '交接手册')} – ${zh ? c.zh || c.name : T(c.name)}`, body, counts: { reports: kinds('event_report').length, lessons: kinds('lesson').length, sponsors: kinds('sponsor').length, vendors: kinds('vendor').length } };
}

/* ------------------------------------------------------------------ */
/* CV bullets from the experience record                               */
/* ------------------------------------------------------------------ */

function cvFor(studentId, data, { lang = 'en' } = {}) {
  const s = byId(data.students, studentId);
  if (!s) return null;
  const club = (id) => (byId(data.clubs, id) || {}).name || id;
  const zh = lang === 'zh';
  const verb = { competition: zh ? '参加' : 'Competed in ', volunteer: zh ? '志愿服务：' : 'Volunteer: ' };
  const bullets = [];
  for (const c of s.clubs) bullets.push({ section: 'leadership', text: zh ? `${club(c.clubId)} · ${c.role}（${c.from} – ${c.to || '至今'}）` : `${c.role}, ${club(c.clubId)} (${c.from} – ${c.to || 'present'})` });
  for (const e of s.experiences) bullets.push({ section: e.type === 'volunteer' ? 'service' : 'experience', text: zh ? `${verb[e.type] || ''}${e.title}${e.org ? `（${club(e.org)}）` : ''}：${e.outcome}` : `${verb[e.type] || ''}${e.title}${e.org ? ` (${club(e.org)})` : ''} – ${e.outcome}` });
  const hours = s.experiences.reduce((a, e) => a + (e.type === 'volunteer' ? e.hours : 0), 0);
  if (hours) bullets.push({ section: 'service', text: zh ? `累计志愿服务 ${hours} 小时` : `${hours} verified volunteer hours` });
  const skills = s.skills.sort((a, b) => b.level - a.level).map((x) => `${LABEL[lang][x.tag]}${x.level >= 3 ? (zh ? '（熟练）' : ' (advanced)') : ''}`);
  const facts = { numbers: uniq((JSON.stringify(s).match(/\d+(?:\.\d+)?/g) || []).map(Number)) };
  return { studentId, name: s.name, bullets, skills, portfolio: s.portfolio, facts, text: [s.name, '', zh ? '课外经历' : 'Extracurricular experience', ...bullets.map((b) => `• ${b.text}`), '', `${zh ? '技能' : 'Skills'}: ${skills.join(', ')}`].join('\n') };
}

/* ------------------------------------------------------------------ */
/* Club analytics + personal deadlines                                  */
/* ------------------------------------------------------------------ */

function clubAnalytics(clubId, data, { today = D.today() } = {}) {
  const evs = data.events.filter((e) => e.clubId === clubId);
  const past = evs.filter((e) => e.date < today), next = evs.filter((e) => e.date >= today);
  const fill = evs.filter((e) => e.capacity && e.registered).map((e) => e.registered / e.capacity);
  const ratings = past.flatMap((e) => e.reviews.map((r) => r.rating));
  const interest = evs.reduce((s, e) => s + e.interested.length, 0);
  const apps = data.applications.filter((a) => a.clubId === clubId).length;
  const c = byId(data.clubs, clubId);
  return {
    events: evs.length, upcoming: next.length, past: past.length,
    registrations: evs.reduce((s, e) => s + (e.registered || 0), 0),
    avgFill: fill.length ? Math.round((fill.reduce((a, b) => a + b, 0) / fill.length) * 100) : null,
    avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
    interest, applications: apps, members: c ? c.members : 0,
    perEvent: evs.map((e) => ({ id: e.id, title: e.title, date: e.date, registered: e.registered, capacity: e.capacity, fill: e.capacity ? Math.round((e.registered / e.capacity) * 100) : null }))
  };
}

function deadlinesFor(studentId, data, { today = D.today(), days = 21 } = {}) {
  const s = byId(data.students, studentId);
  const out = [];
  const within = (dte) => dte && D.diffDays(dte, today) >= 0 && D.diffDays(dte, today) <= days;
  for (const e of data.events) if ((e.interested.includes(studentId) || (s && (s.registeredEvents || []).includes(e.id))) && within(e.deadline || e.date)) out.push({ kind: 'event', id: e.id, title: e.title, date: e.deadline || e.date, what: e.deadline ? 'register_by' : 'happens' });
  for (const a of data.applications.filter((x) => x.studentId === studentId && ['applied', 'interview', 'offer'].includes(x.status))) out.push({ kind: 'application', id: a.id, title: a.oppId ? (byId(data.opportunities, a.oppId) || {}).title : (byId(data.clubs, a.clubId) || {}).name, date: ((a.next || '').match(/\d{4}-\d{2}-\d{2}/) || [a.updated])[0], what: a.status, next: a.next });
  for (const o of data.opportunities) if ((s && (s.savedOpps || []).includes(o.id)) && within(o.deadline)) out.push({ kind: 'opportunity', id: o.id, title: o.title, date: o.deadline, what: 'apply_by' });
  return out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

/* ------------------------------------------------------------------ */
/* Applicant fit + event report for the archive                        */
/* ------------------------------------------------------------------ */

function roleFit(s, tags) {
  let score = 0; const reasons = [];
  for (const t of tags || []) {
    const sk = s.skills.find((x) => x.tag === t);
    if (sk) { score += 2 + sk.level; reasons.push({ k: 'level', tag: t, v: sk.level }); }
    else if (s.goals.includes(t)) { score += 2; reasons.push({ k: 'goal', tag: t }); }
    else if (s.interests.includes(t)) { score += 1; reasons.push({ k: 'interest', tag: t }); }
  }
  const exp = s.experiences.filter((e) => tagsOf(`${e.title} ${e.outcome}`).some((t) => (tags || []).includes(t)));
  if (exp.length) { score += exp.length; reasons.push({ k: 'experience', title: exp[0].title, outcome: exp[0].outcome }); }
  if (s.rating) { score += Math.max(0, s.rating - 4) * 2; reasons.push({ k: 'rating', v: s.rating }); }
  const max = Math.max(1, (tags || []).length * 5 + 3);
  return { score: Math.round(score * 10) / 10, pct: Math.min(100, Math.round((score / max) * 100)), reasons };
}

function eventReport(e, data, { lang = 'en' } = {}) {
  const c = byId(data.clubs, e.clubId);
  const avg = e.reviews.length ? Math.round((e.reviews.reduce((a, r) => a + r.rating, 0) / e.reviews.length) * 10) / 10 : null;
  const fill = e.capacity ? Math.round((e.registered / e.capacity) * 100) : null;
  const trim = (t) => String(t).replace(/[.。!！s]+$/, '');
  const low = e.reviews.filter((r) => r.rating <= 4).map((r) => trim(r.text));
  const high = e.reviews.filter((r) => r.rating >= 5).map((r) => trim(r.text));
  const zh = lang === 'zh';
  const body = zh
    ? [`${e.date} 于 ${e.venue} 举办，${e.registered} 人参加${fill !== null ? `（名额 ${e.capacity}，上座率 ${fill}%）` : ''}。`, avg !== null ? `平均评分 ${avg}/5（${e.reviews.length} 条评价）。` : '暂无评价。', high.length ? `做得好的：${high.slice(0, 2).join('；')}。` : '', low.length ? `需要改进：${low.slice(0, 2).join('；')}。` : '', '下次：（请补充预算实际支出、供应商和联系人角色）'].filter(Boolean).join(' ')
    : [`Held on ${e.date} at ${e.venue} with ${e.registered} attendees${fill !== null ? ` (capacity ${e.capacity}, ${fill}% full)` : ''}.`, avg !== null ? `Average rating ${avg}/5 from ${e.reviews.length} reviews.` : 'No reviews yet.', high.length ? `What worked: ${high.slice(0, 2).join('; ')}.` : '', low.length ? `To improve: ${low.slice(0, 2).join('; ')}.` : '', 'Next time: (add actual spend, vendors and contact roles)'].filter(Boolean).join(' ');
  return { kind: 'event_report', clubId: c ? c.id : null, title: `${e.title} ${e.date.slice(0, 4)} – ${zh ? '活动报告' : 'report'}`, body, stats: { registered: e.registered, fill, avg, reviews: e.reviews.length } };
}

module.exports = { roleFit, eventReport, profileFromText, profileOfStudent, mergeProfiles, matchProfile, clubFit, compareClubs, extractEvent, parseNeed, findTalent, inviteMessage, matchResources, clusterWishes, searchArchive, answerFromArchive, handover, cvFor, clubAnalytics, deadlinesFor, candidates, jaccard };
