'use strict';
// Tiny JSON-file store. All demo data is fictional (no personal, non-public or confidential information).

const fs = require('fs');
const path = require('path');
const D = require('./dates');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'db.json');

const DEMO_MEMBERS = [
  { id: 'm1', name: 'Alex Tan (demo)', role: 'lead', avatar: '🦊', skills: ['planning', 'public speaking'] },
  { id: 'm2', name: 'Mei Lin (demo)', role: 'secretary', avatar: '🐼', skills: ['writing', 'forms'] },
  { id: 'm3', name: 'Ravi Kumar (demo)', role: 'treasurer', avatar: '🦉', skills: ['budget', 'spreadsheets'] },
  { id: 'm4', name: 'Sara Lim (demo)', role: 'publicity', avatar: '🐙', skills: ['design', 'social media'] },
  { id: 'm5', name: 'Jun Hao (demo)', role: 'logistics', avatar: '🐻', skills: ['logistics', 'driving'] },
  { id: 'm6', name: 'Nur Aisyah (demo)', role: 'programme', avatar: '🦄', skills: ['hosting', 'run-sheets'] },
  { id: 'm7', name: 'Ken Wong (demo)', role: 'logistics', avatar: '🐯', skills: ['AV', 'set-up'], alsoRoles: ['programme'] },
  { id: 'm8', name: 'Priya (demo)', role: 'publicity', avatar: '🐨', skills: ['photography', 'video'], alsoRoles: ['secretary'] }
];

const DEMO_CLUB = { name: 'Campus Makers Club (demo)', intro: 'A fictional student club used to demonstrate ClubPilot.', advisor: 'Dr. Advisor (demo)' };

let cache = null;

function load() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch { cache = null; }
  return cache;
}

function save(db = cache) {
  cache = db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_PATH);
}

async function seed({ today = D.today() } = {}) {
  const agent = require('./agent');
  const db = { version: 4, club: { ...DEMO_CLUB }, members: DEMO_MEMBERS.map((m) => ({ ...m })), events: [], createdAt: new Date().toISOString() };
  const fmt = (n) => D.addDays(today, n);
  const requests = [
    [`Photography workshop for 40 members on ${fmt(24)} from 2pm to 5pm in the seminar room, budget RM 600, with snacks`, 'en'],
    [`${fmt(38).slice(5, 7).replace(/^0/, '')}月${fmt(38).slice(8).replace(/^0/, '')}日晚上7点在多功能厅办新年文化晚会，大概220人，预算2500，有赞助和茶点`, 'zh'],
    [`Futsal tournament on ${fmt(11)} at the sports complex for 64 players, budget RM 450`, 'en']
  ];
  for (const [text, lang] of requests) {
    const r = await agent.planEvent(text, { today, members: db.members, lang, clubName: db.club.name, forceRuleBased: true });
    if (r.event) db.events.push(r.event);
  }
  // A finished past event with registrations, feedback and receipts, so the review tools have data.
  const pastDate = fmt(-5);
  const past = await agent.planEvent(`Coding night for 30 students on ${pastDate} 7-10pm in the seminar room, budget RM 300, pizza`, { today: fmt(-30), members: db.members, lang: 'en', clubName: db.club.name, forceRuleBased: true });
  if (past.event) {
    const ev = past.event;
    ev.status = 'done';
    ev.tasks.forEach((tk) => { if (tk.due <= today) tk.status = 'done'; });
    ev.registrations = Array.from({ length: 28 }, (_, i) => ({ id: `r${i + 1}`, name: `Participant ${i + 1}`, code: String(1000 + i * 7), status: 'confirmed', checkedIn: i < 24, at: fmt(-12 + (i % 6)) }));
    ev.feedback = [
      { rating: 5, comment: 'Loved the pair-programming part' }, { rating: 4, comment: 'Pizza was great, room a bit small' }, { rating: 5, comment: 'Please do another one' },
      { rating: 3, comment: 'Started 15 min late' }, { rating: 4, comment: '' }, { rating: 5, comment: 'Mentors were very helpful' }
    ].map((f, i) => ({ id: `f${i + 1}`, ...f, at: pastDate }));
    ev.receipts = [
      { id: 'rc1', vendor: 'Pizza Shop (demo)', date: pastDate, total: 180, category: 'food', items: [{ name: 'Large pizza x8', amount: 160 }, { name: 'Drinks', amount: 20 }] },
      { id: 'rc2', vendor: 'Print Corner (demo)', date: fmt(-12), total: 25, category: 'publicity', items: [{ name: 'A3 posters x5', amount: 25 }] }
    ];
    const R = require('./rules');
    const rules = R.loadRules();
    for (const rc of ev.receipts) { const c = R.checkReceipt(rc, ev, rules, 'en', today); rc.verdict = c.verdict; rc.checks = c.checks; }
    ev.cover = { color: '#a855f7', emoji: '💻', pattern: 'grid' };
    db.events.push(ev);
  }
  save(db);
  return db;
}

async function get() {
  return load() || (await seed());
}

module.exports = { get, save, seed, load, DB_PATH, DEMO_MEMBERS };
