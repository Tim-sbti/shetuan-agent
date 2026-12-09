'use strict';
// Campus data store: one JSON file (data/campus.json), seeded with FICTIONAL data on first run.
const fs = require('fs');
const path = require('path');
const seed = require('./seed');
const { CLUB_ZH } = require('./taxonomy');

const FILE = process.env.CAMPUS_PATH || path.join(__dirname, '..', '..', 'data', 'campus.json');
let cache = null;
let chain = Promise.resolve();

function fresh(today) {
  const d = seed.build(today);
  for (const c of d.clubs) c.zh = CLUB_ZH[c.id] || c.name;
  d.invites = []; d.requests = []; d.notifications = [];
  const D = require('../dates');
  const ago = (n) => D.addDays(today, -n);
  const st = (id) => d.students.find((s) => s.id === id);
  if (st('s_aisha')) st('s_aisha').follows = ['photo', 'fis'];
  if (st('s_amir')) st('s_amir').follows = ['sports', 'makers'];
  // a few things already in motion, so the inboxes are not empty on first run (all fictional)
  d.applications.push({ id: 'ap3', studentId: 's_amir', clubId: 'sports', roleId: 'sp_media', status: 'applied', updated: ago(1), next: 'Walk-in sign-up', note: 'Can livestream with my own phone gimbal.' });
  d.applications.push({ id: 'ap4', studentId: 's_priya', clubId: 'sports', roleId: 'sp_media', status: 'interview', updated: ago(2), next: `Chat on ${D.addDays(today, 2)} 17:00` });
  d.invites.push({ id: 'iv1', from: 'film', to: 's_aisha', tag: 'photography', text: 'Hi Aisha! Film & Media Club needs a stills photographer for our documentary shoot. About 3 hours, with credit in the film. Interested?', at: ago(1), status: 'sent', date: D.addDays(today, 9) });
  const sports = d.clubs.find((c) => c.id === 'sports');
  if (sports) sports.qa.unshift({ q: 'Do I need my own racket for badminton sessions?', a: null, by: 'anon', at: ago(2), suggested: null });
  const n = (to, kind, en, zh, link, days, read = false) => d.notifications.push({ id: `nt_seed_${d.notifications.length}`, to, kind, en, zh, link, at: ago(days), read });
  n('s:s_aisha', 'invite', 'Film & Media Club invited you to help with Photography', '影视传媒社邀请你帮忙：摄影', '#/me?tab=inbox', 1);
  n('s:s_aisha', 'application', 'Finance & Investment Society invited you to an interview for Junior Research Analyst.', '金融投资协会邀请你面试（初级研究分析师）。', '#/me?tab=apps', 2);
  n('s:s_aisha', 'new_event', 'Photography Society posted a new event: Golden-hour Photowalk', '摄影协会发布了新活动：Golden-hour Photowalk', '#/events', 3, true);
  n('c:sports', 'application', 'New application: Amir Hakim for Media Crew', '新申请：Amir Hakim 申请 Media Crew', '#/hub?tab=recruit', 1);
  n('c:sports', 'question', 'New question on your club page: "Do I need my own racket for badminton sessions?"', '社团主页有新提问：「打羽毛球需要自己带球拍吗？」', '#/club/sports?tab=qa', 2);
  // club membership ranks: presidents and department heads can post announcements; presidents can grant it to members
  for (const s of d.students) for (const m of s.clubs || []) {
    m.rank = /president/i.test(m.role) ? 'president' : /head|lead|secretary|director/i.test(m.role) ? 'officer' : 'member';
    m.canPost = m.rank !== 'member';
  }
  const mem = st('s_aisha') && (st('s_aisha').clubs || []).find((m) => m.clubId === 'photo');
  if (mem) mem.canPost = true; // granted by the PhotoSoc committee, so the demo student can post too
  const A = (clubId, by, title, body, days, extra = {}) => { const c = d.clubs.find((x) => x.id === clubId); if (!c) return; c.announcements = c.announcements || []; c.announcements.push({ id: `an_seed_${clubId}_${c.announcements.length}`, by, title, body, audience: 'public', pinned: false, at: ago(days), ...extra }); };
  for (const c of d.clubs) c.announcements = c.announcements || [];
  A('fis', 's_daniel', 'Research Analyst interviews this week', 'Shortlisted applicants: check your inbox for your slot. Bring one stock you follow. Interviews run in the FIS room, 6–8pm.', 1, { pinned: true });
  A('photo', 'club', 'December assignments are open', 'Sign up for the futsal final, the Winter Concert and the stock-pitch final on the club board. First come, first served.', 2, { pinned: true });
  A('photo', 's_aisha', 'Lightroom night: bring your RAW files', 'We will review your best 3 shots from the photowalk. Laptops recommended.', 1, { audience: 'members' });
  A('sports', 's_omar', 'Volunteers needed for the futsal final', 'We need 6 ushers and 2 people for the score table on Saturday. Reply on the Join tab or message Operations.', 1, { pinned: true });
  A('sports', 'club', 'Committee meeting on Friday', 'All department heads: 8pm in the sports office. Agenda: final logistics, sponsor banner, livestream crew.', 3, { audience: 'members' });
  A('bcc', 's_sofia', 'Case drills restart next week', 'Weekly drills every Tuesday 7pm. New members are welcome to sit in before recruitment opens.', 4);
  return d;
}

function load(today) {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { cache = null; }
  if (!cache || cache.version !== seed.VERSION) { cache = fresh(today); save(); }
  return cache;
}

function save() {
  const data = JSON.stringify(cache, null, 1);
  chain = chain.then(() => fs.promises.mkdir(path.dirname(FILE), { recursive: true }).then(() => fs.promises.writeFile(FILE + '.tmp', data)).then(() => fs.promises.rename(FILE + '.tmp', FILE))).catch((e) => console.error('campus save failed', e.message));
  return chain;
}

function reset(today) { cache = fresh(today); return save().then(() => cache); }

let seq = Date.now() % 100000;
const id = (p) => `${p}${(++seq).toString(36)}`;

module.exports = { load, save, reset, id, FILE };
