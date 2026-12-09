'use strict';
// Rule engine: every date, amount and compliance verdict is computed here, never guessed by the LLM.

const fs = require('fs');
const path = require('path');
const D = require('./dates');
const { t } = require('./i18n');

const RULES_PATH = process.env.RULES_PATH || path.join(__dirname, '..', 'config', 'rules.json');

function loadRules() {
  return JSON.parse(fs.readFileSync(RULES_PATH, 'utf8'));
}

function venueById(rules, id) { return rules.venues.find((v) => v.id === id) || null; }
function venueName(rules, id, lang) { const v = venueById(rules, id); return v ? v[lang] || v.en : null; }
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/* ---------------- timeline ---------------- */

function requiredMilestones(ev) {
  const ids = ['proposal'];
  if (!ev.offCampus) ids.push('venue');
  if ((ev.budget || 0) > 0 || (ev.budgetPlan && ev.budgetPlan.total > 0)) ids.push('budgetApproval');
  ids.push('publicity', 'registrationOpen');
  if (ev.externalGuests) ids.push('externalGuest');
  if (ev.offCampus) ids.push('riskAssessment');
  if (ev.sponsorship) ids.push('sponsorship');
  if (ev.food) ids.push('foodVendor');
  return ids;
}

function buildTimeline(ev, rules, lang = 'en', todayStr = D.today()) {
  if (!ev.date) return [];
  const items = [];
  for (const id of requiredMilestones(ev)) {
    const r = rules.leadTimes[id];
    if (!r) continue;
    const due = D.addDays(ev.date, -r.daysBefore);
    items.push({ id, label: r[lang] || r.en, due, offset: -r.daysBefore, critical: id === 'proposal' || id === 'riskAssessment' || id === 'venue' });
  }
  items.push({ id: 'event', label: t(lang, 'event_day'), due: ev.date, offset: 0, critical: true });
  for (const [id, r] of Object.entries(rules.postEvent)) {
    items.push({ id, label: r[lang] || r.en, due: D.addDays(ev.date, r.daysAfter), offset: r.daysAfter, critical: id === 'claim' });
  }
  const done = new Set(ev.doneMilestones || []);
  for (const it of items) {
    const left = D.diffDays(it.due, todayStr);
    it.daysLeft = left;
    it.status = done.has(it.id) ? 'done' : left < 0 ? 'overdue' : left <= 3 ? 'due_soon' : 'upcoming';
  }
  items.sort((a, b) => a.due.localeCompare(b.due));
  return items;
}

/* ---------------- budget ---------------- */

const TEMPLATES = {
  workshop:    (n) => [['venue', 0], ['materials', 6 * n], ['publicity', 40], ['speaker', 80], ['equipment', 50]],
  talk:        (n) => [['venue', 0], ['publicity', 40], ['speaker', 120], ['equipment', 40], ['materials', 1 * n]],
  competition: (n) => [['venue', 0], ['prizes', Math.max(300, 3 * n)], ['publicity', 60], ['materials', 2 * n], ['equipment', 60]],
  sports:      (n) => [['venue', 100], ['prizes', Math.max(200, 2 * n)], ['equipment', 120], ['materials', 1.5 * n], ['publicity', 40]],
  performance: (n) => [['venue', 150], ['equipment', 400], ['publicity', 120], ['materials', 2 * n], ['prizes', 100]],
  trip:        (n) => [['transport', 25 * n], ['insurance', 5 * n], ['materials', 1 * n], ['publicity', 20]],
  recruitment: (n) => [['venue', 0], ['publicity', 120], ['materials', 2 * n], ['prizes', 80]],
  charity:     (n) => [['venue', 0], ['publicity', 80], ['materials', 3 * n], ['equipment', 50]],
  cultural:    (n) => [['venue', 100], ['materials', 4 * n], ['publicity', 80], ['equipment', 150], ['prizes', 100]],
  social:      (n) => [['venue', 0], ['materials', 2 * n], ['publicity', 30], ['prizes', 60]],
  other:       (n) => [['venue', 0], ['materials', 3 * n], ['publicity', 50]]
};

function estimateBudget(ev, rules, lang = 'en') {
  const n = ev.attendees || 50;
  const tpl = (TEMPLATES[ev.type] || TEMPLATES.other)(n);
  let items = tpl.filter(([, amt]) => amt > 0).map(([cat, amt]) => ({ cat, amount: Math.round(amt) }));
  if (ev.food) items.push({ cat: 'food', amount: Math.round(Math.min(rules.budget.maxFoodPerPerson, 10) * n) });
  if (ev.externalGuests && !items.find((i) => i.cat === 'speaker')) items.push({ cat: 'speaker', amount: 100 });
  const sub = items.reduce((s, i) => s + i.amount, 0);
  const contingency = Math.round(sub * rules.budget.contingencyPct / 100);
  let estimate = sub + contingency;
  let scaled = false;
  // If the club gave a cap, scale the flexible lines (not venue/insurance) to fit inside it.
  if (ev.budget && estimate > ev.budget) {
    const fixed = items.filter((i) => ['venue', 'insurance'].includes(i.cat)).reduce((s, i) => s + i.amount, 0);
    const flexTarget = ev.budget / (1 + rules.budget.contingencyPct / 100) - fixed;
    const flex = sub - fixed;
    if (flexTarget > flex * 0.5) {
      const k = flexTarget / flex;
      items = items.map((i) => (['venue', 'insurance'].includes(i.cat) ? i : { ...i, amount: Math.floor(i.amount * k) }));
      scaled = true;
    }
  }
  const sub2 = items.reduce((s, i) => s + i.amount, 0);
  const cont2 = Math.round(sub2 * rules.budget.contingencyPct / 100);
  items.push({ cat: 'contingency', amount: cont2 });
  items = items.map((i, idx) => ({ id: `b${idx + 1}`, ...i, label: t(lang, `cat_${i.cat}`) }));
  const total = items.reduce((s, i) => s + i.amount, 0);
  return { items, total, cap: ev.budget || null, scaled, originalEstimate: estimate, income: [] };
}

/* ---------------- compliance ---------------- */

function scanProhibited(text, rules) {
  const lower = String(text || '').toLowerCase();
  const hits = [];
  for (const p of rules.prohibited) if (p.keywords.some((k) => lower.includes(k.toLowerCase()))) hits.push(p);
  return hits;
}

function checkCompliance(ev, rules, lang = 'en', todayStr = D.today()) {
  const cur = rules.currency;
  const issues = [];
  const add = (severity, id, msgKey, vars = {}, fixKey = null, fixVars = vars) =>
    issues.push({ id, severity, message: t(lang, msgKey, vars), fix: fixKey ? t(lang, fixKey, fixVars) : null });

  if (rules.isSample) add('info', 'sample_rules', 'sample_rules');

  // date
  if (!ev.date) add('block', 'date_missing', 'date_missing', {}, 'date_missing_fix');
  else {
    const left = D.diffDays(ev.date, todayStr);
    if (left < 0) add('block', 'date_past', 'date_past', { date: ev.date }, 'date_past_fix');
    else {
      for (const m of buildTimeline(ev, rules, lang, todayStr)) {
        if (m.status !== 'overdue' || m.offset >= 0) continue;
        if (m.id === 'proposal') {
          add('block', 'lead_proposal', 'lead_block', { left, need: -m.offset, due: m.due }, 'lead_block_fix', { suggest: D.addDays(todayStr, -m.offset) });
        } else {
          add(m.critical ? 'block' : 'warn', `lead_${m.id}`, 'lead_warn', { label: m.label, due: m.due, need: -m.offset }, 'lead_warn_fix');
        }
      }
    }
  }

  // headcount
  const n = ev.attendees;
  if (!n) add('info', 'attendees_missing', 'attendees_missing', { n: 50 }, 'attendees_missing_fix');

  // venue
  if (!ev.offCampus) {
    const v = venueById(rules, ev.venueId);
    if (!v) add('warn', 'venue_missing', 'venue_missing', {}, 'venue_missing_fix', { n: n || 50 });
    else if (n && v.capacity < n) {
      const big = rules.venues.filter((x) => x.capacity >= n).sort((a, b) => a.capacity - b.capacity);
      const alt = big.find((x) => !x.suits || x.suits.includes(ev.type || 'other')) || big[0];
      add('block', 'venue_small', 'venue_small', { venue: v[lang] || v.en, cap: v.capacity, n }, 'venue_small_fix', { alt: alt ? alt[lang] || alt.en : '-', cap: v.capacity });
    }
  }

  // time of day
  if (ev.endTime && D.timeToMin(ev.endTime) > D.timeToMin(rules.time.latestEnd)) add('warn', 'end_late', 'end_late', { end: ev.endTime, limit: rules.time.latestEnd }, 'end_late_fix');
  if (ev.startTime && D.timeToMin(ev.startTime) < D.timeToMin(rules.time.earliestStart)) add('warn', 'start_early', 'start_early', { start: ev.startTime, limit: rules.time.earliestStart }, 'start_early_fix');

  if (n && n > rules.attendance.safetyPlanAbove) add('warn', 'safety_plan', 'safety_plan', { n, limit: rules.attendance.safetyPlanAbove }, 'safety_plan_fix');

  // money
  const bp = ev.budgetPlan;
  const amt = bp ? bp.total : ev.budget || 0;
  if (amt > rules.budget.ecaApprovalAbove) add('warn', 'eca_approval', 'eca_approval', { cur, amt: money(amt), limit: rules.budget.ecaApprovalAbove }, 'eca_approval_fix');
  else if (amt > rules.budget.advisorSignatureAbove) add('info', 'advisor_sig', 'advisor_sig', { cur, amt: money(amt), limit: rules.budget.advisorSignatureAbove }, 'advisor_sig_fix');
  if (bp) {
    const food = bp.items.filter((i) => i.cat === 'food').reduce((s, i) => s + i.amount, 0);
    const heads = n || 50;
    if (food > 0 && food / heads > rules.budget.maxFoodPerPerson) {
      add('warn', 'food_cap', 'food_cap', { cur, pp: money(food / heads), limit: rules.budget.maxFoodPerPerson }, 'food_cap_fix', { cur, total: money(heads * rules.budget.maxFoodPerPerson) });
    }
    for (const i of bp.items) {
      if (i.cat !== 'contingency' && i.amount > rules.budget.quotesRequiredAbove) add('info', `quotes_${i.id}`, 'quotes', { item: i.label, cur, amt: money(i.amount), limit: rules.budget.quotesRequiredAbove }, 'quotes_fix');
    }
    if (bp.cap && bp.total > bp.cap) add('warn', 'over_budget', 'over_budget', { cur, est: money(bp.total), budget: money(bp.cap) }, 'over_budget_fix', { cur, gap: money(bp.total - bp.cap) });
  }

  // content
  const textBlob = [ev.request, ev.title, ev.description, ...(bp ? bp.items.map((i) => i.label + ' ' + (i.note || '')) : [])].join(' ');
  for (const p of scanProhibited(textBlob, rules)) add('block', `prohibited_${p.id}`, 'prohibited', { item: p[lang] || p.en }, 'prohibited_fix');

  if (ev.offCampus) add('warn', 'off_campus', 'off_campus', {}, 'off_campus_fix');
  if (ev.externalGuests) add('info', 'external_guest', 'external_guest', {}, 'external_guest_fix', { need: rules.leadTimes.externalGuest.daysBefore });

  return issues;
}

function healthScore(issues, timeline, tasks = []) {
  const breakdown = [];
  let score = 100;
  const blocks = issues.filter((i) => i.severity === 'block').length;
  const warns = issues.filter((i) => i.severity === 'warn').length;
  const overdueTasks = tasks.filter((x) => x.status !== 'done' && x.due && x.overdue).length;
  if (blocks) { score -= blocks * 25; breakdown.push({ key: 'blocking', count: blocks, points: -blocks * 25 }); }
  if (warns) { score -= warns * 8; breakdown.push({ key: 'warnings', count: warns, points: -warns * 8 }); }
  if (overdueTasks) { score -= overdueTasks * 5; breakdown.push({ key: 'overdue_tasks', count: overdueTasks, points: -overdueTasks * 5 }); }
  return { score: Math.max(0, Math.min(100, score)), breakdown };
}

/* ---------------- receipts ---------------- */

function checkReceipt(receipt, ev, rules, lang = 'en', todayStr = D.today()) {
  const cur = rules.currency;
  const checks = [];
  const push = (id, pass, key, vars = {}, level = pass ? 'pass' : 'fail') => checks.push({ id, pass, level, message: t(lang, key, vars) });

  const missing = rules.receipt.requiredFields.filter((f) => receipt[f] === undefined || receipt[f] === null || receipt[f] === '');
  if (missing.length) push('fields', false, 'r_fields_missing', { fields: missing.join(', ') });
  else push('fields', true, 'r_fields');

  const total = Number(receipt.total) || 0;

  if (!ev.date) push('window', false, 'r_no_event_date', {}, 'warn');
  else {
    const from = D.addDays(ev.date, -rules.receipt.earliestDaysBeforeEvent);
    const to = D.addDays(ev.date, rules.receipt.claimWindowDaysAfterEvent);
    if (receipt.date && D.isValidDate(receipt.date)) {
      const ok = receipt.date >= from && receipt.date <= to;
      push('window', ok, ok ? 'r_window' : 'r_window_bad', { date: receipt.date, from, to });
    }
    const due = D.addDays(ev.date, rules.postEvent.claim.daysAfter);
    const ok = todayStr <= due;
    push('deadline', ok, ok ? 'r_deadline' : 'r_deadline_bad', { due });
  }

  const itemsText = [receipt.vendor, ...(receipt.items || []).map((i) => i.name)].join(' ');
  const bad = scanProhibited(itemsText, rules);
  if (bad.length) push('prohibited', false, 'r_prohibited_bad', { item: bad.map((b) => b[lang] || b.en).join(', ') });
  else push('prohibited', true, 'r_prohibited');

  const dup = (ev.receipts || []).find((r) => r.id !== receipt.id && r.vendor && receipt.vendor &&
    r.vendor.trim().toLowerCase() === String(receipt.vendor).trim().toLowerCase() && r.date === receipt.date && Number(r.total) === total);
  push('duplicate', !dup, dup ? 'r_duplicate_bad' : 'r_duplicate');

  if (receipt.items && receipt.items.length) {
    const sum = round2(receipt.items.reduce((s, i) => s + (Number(i.amount) || 0), 0));
    const ok = Math.abs(sum - total) < 0.05;
    push('sum', ok, ok ? 'r_sum' : 'r_sum_bad', { cur, sum: money(sum), total: money(total) }, ok ? 'pass' : 'warn');
  }

  const cat = receipt.category || 'other';
  if (ev.budgetPlan) {
    const line = ev.budgetPlan.items.filter((i) => i.cat === cat).reduce((s, i) => s + i.amount, 0);
    const spent = (ev.receipts || []).filter((r) => r.id !== receipt.id && r.category === cat && r.verdict !== 'reject').reduce((s, r) => s + (Number(r.total) || 0), 0);
    const left = line - spent;
    const catName = t(lang, `cat_${cat}`);
    if (total <= left) push('budget', true, 'r_budget', { cat: catName, cur, left: money(left - total) });
    else push('budget', false, 'r_budget_bad', { cat: catName, cur, over: money(total - left) }, 'warn');
  }

  if (total > rules.budget.quotesRequiredAbove) push('quotes', false, 'r_quotes_bad', { cur, limit: rules.budget.quotesRequiredAbove }, 'warn');
  if (total > rules.budget.advisorSignatureAbove) push('advisor', false, 'r_advisor', { cur, limit: rules.budget.advisorSignatureAbove }, 'warn');

  const hardFail = checks.some((c) => c.level === 'fail' && ['prohibited', 'duplicate', 'deadline', 'window'].includes(c.id));
  const anyFail = checks.some((c) => c.level !== 'pass');
  const verdict = hardFail ? 'reject' : anyFail ? 'needs_fix' : 'ok';
  return { verdict, checks };
}

module.exports = { loadRules, buildTimeline, estimateBudget, checkCompliance, healthScore, checkReceipt, scanProhibited, venueById, venueName, money, requiredMilestones };
