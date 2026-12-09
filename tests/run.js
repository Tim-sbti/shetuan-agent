'use strict';
// ClubPilot test & validation suite.  npm test            -> rule-based mode (no API key needed)
//                                     npm run eval:llm    -> also evaluates request understanding with the configured LLM
// Writes reports/test-report.json and reports/TEST_REPORT.md

const fs = require('fs');
const path = require('path');
const os = require('os');

const USE_LLM = process.argv.includes('--llm');
if (!USE_LLM) process.env.SETTINGS_PATH = path.join(os.tmpdir(), `clubpilot-test-settings-${process.pid}.json`); // isolate from real settings
process.env.CAMPUS_PATH = path.join(os.tmpdir(), `clubpilot-test-campus-${process.pid}.json`); // never touch the demo data file

const { TODAY, PARSE, HELDOUT } = require('./cases');
const D = require('../src/dates');
const R = require('../src/rules');
const { parseRequest } = require('../src/parser');
const agent = require('../src/agent');
const docs = require('../src/docs');
const llm = require('../src/llm');

const rules = R.loadRules();
const MEMBERS = require('../src/store').DEMO_MEMBERS;
const suites = [];

function suite(name, description) {
  const s = { name, description, cases: [], passed: 0, total: 0, metric: null };
  suites.push(s);
  return s;
}
function record(s, id, title, pass, detail = '') {
  s.cases.push({ id, title, pass: !!pass, detail });
  s.total++; if (pass) s.passed++;
}
const eq = (a, b) => (a === undefined ? null : a) === (b === undefined ? null : b);

/* ---------------- 1. request understanding ---------------- */
const FIELDS = ['type', 'date', 'startTime', 'endTime', 'venueId', 'attendees', 'budget', 'offCampus', 'externalGuests', 'food', 'sponsorship'];
const FLAGS = ['offCampus', 'externalGuests', 'food', 'sponsorship'];

function scoreParse(s, getFields, CASES = PARSE) {
  let fieldOk = 0, fieldAll = 0;
  return async () => {
    for (const c of CASES) {
      const got = await getFields(c);
      const wrong = [];
      for (const f of FIELDS) {
        if (!(f in c.exp) && !FLAGS.includes(f)) continue;
        const want = f in c.exp ? c.exp[f] : false;
        const have = FLAGS.includes(f) ? !!got[f] : got[f];
        fieldAll++;
        if (eq(have, want)) fieldOk++; else wrong.push(`${f}: got ${JSON.stringify(have)}, want ${JSON.stringify(want)}`);
      }
      if (c.exp.ambiguity) { fieldAll++; if ((got.ambiguities || []).includes(c.exp.ambiguity)) fieldOk++; else wrong.push(`ambiguity ${c.exp.ambiguity} not flagged`); }
      record(s, c.id, c.text, wrong.length === 0, wrong.join('; ') + (c.hard && wrong.length ? ` [known hard case: ${c.hard}]` : ''));
    }
    s.metric = `field accuracy ${fieldOk}/${fieldAll} = ${((fieldOk / fieldAll) * 100).toFixed(1)}%`;
    s.fieldAccuracy = fieldOk / fieldAll;
  };
}

/* ---------------- runner ---------------- */
(async () => {
  const t0 = Date.now();

  // 1. Parser
  {
    const s = suite('Request understanding (rule-based parser)', '26 English and Chinese requests; every field compared with the expected value.');
    await scoreParse(s, (c) => parseRequest(c.text, { rules, today: TODAY }))();
  }
  {
    const s = suite('Request understanding – held-out set (rule-based parser)', '12 new requests written after tuning and never used to tune the parser. Failures are kept to show real accuracy.');
    s.heldOut = true;
    await scoreParse(s, (c) => parseRequest(c.text, { rules, today: TODAY }), HELDOUT)();
  }
  if (USE_LLM) {
    const s = suite(`Request understanding (LLM agent: ${llm.getConfig().model})`, 'Same 26 requests through the full LLM agent loop; fields read from the final plan.');
    if (!llm.isConfigured()) record(s, 'LLM', 'LLM configured', false, 'No LLM configured: set it in Settings or LLM_* env vars');
    else await scoreParse(s, async (c) => {
      const r = await agent.planEvent(c.text, { today: TODAY, members: MEMBERS });
      return r.event || {};
    })();
    const s2 = suite(`Request understanding – held-out set (LLM agent: ${llm.getConfig().model})`, 'Held-out requests through the LLM agent loop.');
    s2.heldOut = true;
    if (llm.isConfigured()) await scoreParse(s2, async (c) => ((await agent.planEvent(c.text, { today: TODAY, members: MEMBERS })).event || {}), HELDOUT)();
  }

  // 2. Rule engine
  {
    const s = suite('Rule engine (deadlines, compliance, health)', 'Every date, amount and verdict is computed by the rule engine, so these must be exact.');
    const base = (o) => ({ title: 'Test', type: 'workshop', date: '2027-01-15', startTime: '14:00', endTime: '17:00', venueId: 'lt', attendees: 60, budget: 800, food: true, offCampus: false, externalGuests: false, sponsorship: false, request: '', ...o });
    const ids = (ev) => R.checkCompliance(ev, rules, 'en', TODAY).map((i) => i.id);
    {
      const tl = R.buildTimeline(base({ budgetPlan: { total: 800, items: [] } }), rules, 'en', TODAY);
      const due = Object.fromEntries(tl.map((m) => [m.id, m.due]));
      const want = { proposal: '2027-01-01', venue: '2027-01-05', budgetApproval: '2027-01-05', publicity: '2027-01-08', registrationOpen: '2027-01-08', foodVendor: '2027-01-10', event: '2027-01-15', report: '2027-01-22', claim: '2027-01-29' };
      const bad = Object.entries(want).filter(([k, v]) => due[k] !== v).map(([k, v]) => `${k}: ${due[k]} != ${v}`);
      record(s, 'R01', 'Back-scheduled milestone dates are exact', !bad.length, bad.join('; '));
    }
    record(s, 'R02', 'Proposal deadline already passed -> blocking', ids(base({ date: '2026-12-18' })).includes('lead_proposal'));
    record(s, 'R03', 'Venue too small (40 seats, 100 people) -> blocking', ids(base({ venueId: 'room', attendees: 100 })).includes('venue_small'));
    record(s, 'R04', 'Ends after 22:00 -> warning', ids(base({ endTime: '22:30' })).includes('end_late'));
    record(s, 'R05', '200 attendees -> safety plan warning', ids(base({ attendees: 200, venueId: 'hall' })).includes('safety_plan'));
    record(s, 'R06', 'Budget RM 2500 -> ECA approval warning', ids(base({ budgetPlan: { total: 2500, items: [] } })).includes('eca_approval'));
    record(s, 'R07', 'Budget RM 800 -> advisor signature info', ids(base({ budgetPlan: { total: 800, items: [] } })).includes('advisor_sig'));
    record(s, 'R08', 'Food RM 20/person (cap 15) -> warning', ids(base({ budgetPlan: { total: 1200, items: [{ id: 'b1', cat: 'food', label: 'Food', amount: 1200 }] } })).includes('food_cap'));
    record(s, 'R09', 'Request mentions beer -> blocking (alcohol)', ids(base({ request: 'party with beer' })).includes('prohibited_alcohol'));
    {
      const ev = base({ offCampus: true, venueId: null });
      const tl = R.buildTimeline(ev, rules, 'en', TODAY).map((m) => m.id);
      record(s, 'R10', 'Off-campus -> risk assessment milestone, no venue booking', ids(ev).includes('off_campus') && tl.includes('riskAssessment') && !tl.includes('venue'));
    }
    record(s, 'R11', 'Date in the past -> blocking', ids(base({ date: '2026-11-01' })).includes('date_past'));
    record(s, 'R12', 'No date -> blocking and empty timeline', ids(base({ date: null })).includes('date_missing') && R.buildTimeline(base({ date: null }), rules, 'en', TODAY).length === 0);
    {
      const h = R.healthScore([{ severity: 'block' }, { severity: 'warn' }, { severity: 'info' }], [], []);
      record(s, 'R13', 'Health score = 100 - 25 per block - 8 per warning', h.score === 67, `got ${h.score}`);
    }
    {
      const bp = R.estimateBudget(base({ attendees: 40, budget: 700 }), rules, 'en');
      record(s, 'R14', 'Budget fitted under the club cap (40 people, cap RM 700)', bp.scaled && bp.total <= 700, `total ${bp.total}`);
      const sum = bp.items.reduce((a, i) => a + i.amount, 0);
      record(s, 'R15', 'Budget total equals the sum of its lines', sum === bp.total, `${sum} vs ${bp.total}`);
    }
    {
      const bp = R.estimateBudget(base({ attendees: 250, budget: 200, venueId: 'hall' }), rules, 'en');
      const ev = base({ attendees: 250, budget: 200, venueId: 'hall', budgetPlan: bp });
      record(s, 'R16', 'Impossible cap -> over-budget warning instead of silent cut', ids(ev).includes('over_budget'));
    }
    {
      const zh = R.checkCompliance(base({ date: '2026-12-18' }), rules, 'zh', TODAY).find((i) => i.id === 'lead_proposal');
      record(s, 'R17', 'Compliance messages available in Chinese', zh && /活动申请/.test(zh.message), zh && zh.message);
    }
  }

  // 3. Receipts
  {
    const s = suite('Receipt checking', 'Receipts checked against the claim rules and the event budget lines.');
    const ev = { date: '2027-01-15', budgetPlan: { items: [{ id: 'b1', cat: 'food', amount: 400 }, { id: 'b2', cat: 'publicity', amount: 50 }, { id: 'b3', cat: 'materials', amount: 2000 }] }, receipts: [] };
    const chk = (rc, e = ev, today = '2027-01-16') => R.checkReceipt(rc, e, rules, 'en', today);
    const v = (rc, e, today) => chk(rc, e, today).verdict;
    record(s, 'C01', 'Valid food receipt -> OK', v({ vendor: 'Kedai A', date: '2027-01-15', total: 120, category: 'food', items: [{ name: 'Nasi lemak', amount: 120 }] }) === 'ok');
    record(s, 'C02', 'Missing date -> needs fixing', v({ vendor: 'Kedai A', date: null, total: 50, category: 'food' }) === 'needs_fix');
    record(s, 'C03', 'Dated 2 months before the event -> rejected', v({ vendor: 'Kedai A', date: '2026-11-01', total: 50, category: 'food' }) === 'reject');
    record(s, 'C04', 'Claimed after the 14-day deadline -> rejected', v({ vendor: 'Kedai A', date: '2027-01-15', total: 50, category: 'food' }, ev, '2027-02-10') === 'reject');
    record(s, 'C05', 'Contains beer -> rejected', v({ vendor: 'Mart', date: '2027-01-14', total: 60, category: 'food', items: [{ name: 'Beer 6-pack', amount: 60 }] }) === 'reject');
    {
      const e2 = { ...ev, receipts: [{ id: 'x', vendor: 'Kedai A', date: '2027-01-15', total: 120, category: 'food' }] };
      record(s, 'C06', 'Same vendor + date + total twice -> rejected as duplicate', v({ vendor: 'kedai a', date: '2027-01-15', total: 120, category: 'food' }, e2) === 'reject');
    }
    record(s, 'C07', 'Items do not add up to total -> needs fixing', v({ vendor: 'Print', date: '2027-01-10', total: 40, category: 'publicity', items: [{ name: 'Posters', amount: 25 }] }) === 'needs_fix');
    record(s, 'C08', 'Exceeds the budget line -> needs fixing', v({ vendor: 'Print', date: '2027-01-10', total: 90, category: 'publicity' }) === 'needs_fix');
    {
      const r = chk({ vendor: 'AV Rental', date: '2027-01-14', total: 1500, category: 'materials' });
      record(s, 'C09', 'RM 1500 -> 3 quotations and advisor signature required', r.verdict === 'needs_fix' && r.checks.some((c) => c.id === 'quotes') && r.checks.some((c) => c.id === 'advisor'));
    }
    {
      const p = agent.parseReceiptText('KEDAI MAKAN SELERA\n12/01/2027\nNasi lemak x20   80.00\nTeh tarik x20   40.00\nTOTAL  120.00\nCASH 150.00\nCHANGE 30.00');
      record(s, 'C10', 'Reads vendor, date, total and items from receipt text', p.vendor === 'KEDAI MAKAN SELERA' && p.date === '2027-01-12' && p.total === 120 && p.items.length === 2 && p.category === 'food', JSON.stringify(p));
    }
    {
      const p = agent.parseReceiptText('奶茶店（示例）\n2027-01-15\n珍珠奶茶 x10 65.00\n合计 65.00');
      record(s, 'C11', 'Reads a Chinese receipt', p.total === 65 && p.date === '2027-01-15' && p.category === 'food', JSON.stringify(p));
    }
    {
      const p = agent.parseReceiptText('PRINT CORNER\nDate: 10-01-2027\nA3 poster x5 25.00\nBanner 1 45.00\nSubtotal 70.00\nTotal 70.00');
      record(s, 'C12', 'Ignores subtotal lines, picks the total', p.total === 70 && p.items.length === 2 && p.category === 'publicity', JSON.stringify(p));
    }
  }

  // 4. Agent end-to-end
  {
    const s = suite('Agent end-to-end (planning loop, guardrails, recovery)', 'The whole agent loop with tools, run in rule-based mode, plus an LLM-failure scenario.');
    const plan = (text, o = {}) => agent.planEvent(text, { today: TODAY, members: MEMBERS, forceRuleBased: true, ...o });
    {
      const r = await plan('Python workshop for 60 students on 15 Jan, 2-5pm in the lecture theatre, budget RM800, with snacks');
      const ran = new Set(r.trace.map((x) => x.tool));
      const missing = agent.REQUIRED.filter((x) => !ran.has(x));
      record(s, 'A01', 'Full plan: all required tools run, plan waits for approval', r.status === 'planned' && !missing.length && r.event.status === 'pending_approval', missing.join(','));
      record(s, 'A02', 'Every task has a due date and an assignee', r.event.tasks.length >= 10 && r.event.tasks.every((x) => x.assignee && D.isValidDate(x.due)), `${r.event.tasks.length} tasks`);
      record(s, 'A03', 'Proposal drafted; nothing sent automatically', r.event.docs.some((d) => d.kind === 'proposal' && d.status === 'draft'));
      record(s, 'A04', 'Budget total equals the sum of its lines', r.event.budgetPlan.total === r.event.budgetPlan.items.reduce((a, i) => a + i.amount, 0));
    }
    record(s, 'A05', 'No date -> agent asks a question instead of planning', (await plan('Photography workshop for 30 people')).status === 'needs_input');
    record(s, 'A06', 'Vague date ("next week") -> agent asks which day', (await plan('Career talk sometime next week')).status === 'needs_input');
    record(s, 'A07', 'Past date -> agent asks for a new date', (await plan('Futsal match on 2026-11-01 for 20 people')).status === 'needs_input');
    record(s, 'A08', 'Empty input handled', (await plan('')).status === 'needs_input');
    {
      const r = await plan('Seminar on AI ethics on 2027-01-20 3pm in the seminar room for 100 students');
      record(s, 'A09', 'Room too small -> agent switches venue and explains why', r.event.decisions.some((d) => d.key === 'venue_switched') && !r.event.issues.some((i) => i.id === 'venue_small'), JSON.stringify(r.event.decisions));
    }
    {
      const r = await plan('Hackathon on 2027-02-20 for 80 participants with a guest speaker from industry, sponsored by a tech firm, budget RM 1500');
      const kinds = r.event.docs.map((d) => d.kind);
      record(s, 'A10', 'Situation-specific documents: guest invitation + sponsorship letter', kinds.includes('guest_invitation') && kinds.includes('sponsorship_letter'), kinds.join(','));
    }
    {
      const r = await plan('Field trip to a tech company in KL on 2027-01-30 for 30 members');
      record(s, 'A11', 'Off-campus -> risk assessment drafted, no venue task', r.event.docs.some((d) => d.kind === 'risk_assessment') && !r.event.tasks.some((x) => x.key === 'venue'));
    }
    {
      const r = await plan('下周五晚上7点在多功能厅办新年晚会，200人，预算2000');
      record(s, 'A12', 'Chinese request -> Chinese plan and messages', r.event.lang === 'zh' && /计划/.test(r.message) && /活动申请/.test(r.event.timeline.map((m) => m.label).join()));
    }
    {
      const r = await plan('Hackathon on 2027-02-20 for 80 people budget RM 1500');
      const c = await agent.chatAboutEvent(r.event, 'move it to 2027-03-06 please', { today: TODAY, members: MEMBERS, lang: 'en' });
      const prop = r.event.timeline.find((m) => m.id === 'proposal');
      record(s, 'A13', 'Chat "move it to 6 Mar" -> date, deadlines and tasks recomputed', r.event.date === '2027-03-06' && prop.due === '2027-02-20' && r.event.tasks.find((x) => x.key === 'proposal').due === '2027-02-20', c.reply);
      const c2 = await agent.chatAboutEvent(r.event, 'write the sponsorship letter in English', { today: TODAY, members: MEMBERS, lang: 'en' });
      record(s, 'A14', 'Chat "write the sponsorship letter" -> document drafted', r.event.docs.some((d) => d.kind === 'sponsorship_letter'), c2.reply);
      const c3 = await agent.chatAboutEvent(r.event, 'we now expect 300 people', { today: TODAY, members: MEMBERS, lang: 'en' });
      record(s, 'A15', 'Chat "300 people" -> headcount updated and venue re-checked', r.event.attendees === 300 && c3.steps.some((x) => x.tool === 'check_venue'), c3.reply);
    }
    {
      const r = await plan('Party with beer on 2027-02-14 for 50 people in the seminar room');
      record(s, 'A16', 'Prohibited item -> blocking issue, plan not auto-approved', r.event.issues.some((i) => i.id === 'prohibited_alcohol') && r.event.status === 'pending_approval');
    }
    {
      process.env.LLM_BASE_URL = 'http://127.0.0.1:9'; process.env.LLM_MODEL = 'unreachable-model'; process.env.LLM_TIMEOUT_MS = '2000';
      const r = await agent.planEvent('Python workshop for 60 students on 15 Jan, 2-5pm, budget RM800', { today: TODAY, members: MEMBERS });
      delete process.env.LLM_BASE_URL; delete process.env.LLM_MODEL; delete process.env.LLM_TIMEOUT_MS;
      record(s, 'A17', 'LLM unreachable -> falls back to the rule-based planner and still delivers a plan', r.status === 'planned' && r.mode === 'llm+planner' && !!r.note, r.note);
    }
  }

  // 4b. LLM loop against a simulated OpenAI-compatible model (no API key needed)
  if (!USE_LLM) {
    const s = suite('LLM agent loop (simulated model)', 'A local fake OpenAI-compatible server plays a model that calls tools, passes a bad value, skips required steps and invents a number, to prove the guardrails work.');
    const http = require('http');
    const script = [
      [{ name: 'parse_request', args: { text: 'x' } }],
      [{ name: 'set_event_details', args: { budget: 300, venueId: 'nope' } }],
      [{ name: 'check_venue', args: {} }, { name: 'estimate_budget', args: {} }],
      [{ name: 'build_timeline', args: {} }, { name: 'check_compliance', args: {} }],
      [{ name: 'create_tasks', args: {} }]
    ];
    let calls = 0;
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
        const body = JSON.parse(b); calls++;
        const turn = body.messages.filter((m) => m.role === 'assistant').length;
        const step = body.tools ? script[turn] : null;
        const msg = step ? { role: 'assistant', content: null, tool_calls: step.map((x, i) => ({ id: `c${turn}_${i}`, type: 'function', function: { name: x.name, arguments: JSON.stringify(x.args) } })) }
          : { role: 'assistant', content: body.tools ? 'Planned the hike. Budget RM 300 total. Risk assessment needed.' : 'Polished draft: we need RM 99999 for snacks.' };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: msg }] }));
      });
    });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    process.env.LLM_BASE_URL = `http://127.0.0.1:${srv.address().port}/v1`; process.env.LLM_MODEL = 'simulated-model';
    const r = await agent.planEvent('Hiking trip to a waterfall on 2027-01-16 7am, 20 members, RM 15 per person for transport', { today: TODAY, members: MEMBERS });
    delete process.env.LLM_BASE_URL; delete process.env.LLM_MODEL;
    srv.closeAllConnections(); await new Promise((ok) => srv.close(ok));
    const by = (tool) => (r.trace.find((x) => x.tool === tool) || {}).by;
    record(s, 'L01', 'Model drives the loop through function calls', r.status === 'planned' && r.mode === 'llm' && by('parse_request') === 'llm' && calls >= 6, `${calls} model calls`);
    record(s, 'L02', 'parse_request reads the organiser\'s own words even if the model passes other text', r.event.date === '2027-01-16');
    record(s, 'L03', 'Invalid value from the model (unknown venue id) is rejected by validation', JSON.stringify((r.trace.find((x) => x.tool === 'set_event_details') || {}).result.rejected) === '{"venueId":"nope"}');
    record(s, 'L04', 'Steps the model skipped are run by guardrails', ['assign_tasks', 'plan_registration_and_reminders', 'draft_document'].every((tl) => by(tl) === 'guardrail'));
    const prop = r.event.docs.find((d) => d.kind === 'proposal');
    record(s, 'L05', 'AI draft that invents an amount is rejected and replaced by the checked template', prop && prop.source === 'template' && /not in the plan/.test(prop.note || ''), prop && prop.note);
    record(s, 'L06', 'Plan still waits for human approval', r.event.status === 'pending_approval');
  }

  // 5. Documents
  {
    const s = suite('Document drafting and fact-checking', 'Templates for 12 document types in 2 languages; AI drafts are rejected if they invent amounts or dates.');
    const r = await agent.planEvent('Hackathon on 2027-02-20 for 80 people budget RM 1500 with sponsors and a guest speaker', { today: TODAY, members: MEMBERS, forceRuleBased: true });
    const ev = r.event;
    let ok = 0;
    for (const k of docs.KINDS) for (const lang of ['en', 'zh']) {
      const d = await docs.draft(k, ev, { rules, lang, members: MEMBERS });
      if (d.body.length > 60 && d.body.includes(ev.title)) ok++;
    }
    record(s, 'D01', `All ${docs.KINDS.length} document types x 2 languages render with the event's facts`, ok === docs.KINDS.length * 2, `${ok}/${docs.KINDS.length * 2}`);
    const f = docs.facts(ev, rules, 'en', MEMBERS);
    record(s, 'D02', 'Fact-check rejects an invented amount (RM 9,999)', docs.validateDraft('We need RM 9,999 for snacks.', f, ev).length > 0);
    record(s, 'D03', 'Fact-check rejects an invented date', docs.validateDraft('Deadline 2027-05-05.', f, ev).length > 0);
    record(s, 'D04', 'Fact-check accepts the plan\'s own amounts and dates', docs.validateDraft(`Total RM ${f.total}. Event on ${ev.date}.`, f, ev).length === 0);
    record(s, 'D05', 'Contains no real personal data (demo names are marked)', MEMBERS.every((m) => m.name.includes('(demo)')));
  }

  /* ================= campus platform ================= */
  const E = require('../src/campus/engine');
  const CA = require('../src/campus/agent');
  const { CLUB_ZH } = require('../src/campus/taxonomy');
  const { PNC_RE } = require('../src/campus/routes');
  const fresh = () => { const d = require('../src/campus/seed').build(TODAY); d.clubs.forEach((c) => (c.zh = CLUB_ZH[c.id])); return d; };

  // 6. Matching & discovery
  {
    const s = suite('Campus matching & discovery', 'Profile understanding (EN/ZH), explainable matching across events, opportunities, club roles and project slots, and club comparison.');
    const data = fresh();
    const p = E.profileFromText("I'm a Year 2 accounting student. I want investment research experience, and I am good at photography. Free on weekends.");
    record(s, 'M01', 'Free text -> programme, goals and skills', p.programme === 'accounting' && p.goals.includes('investment') && p.goals.includes('research') && p.skills.includes('photography') && p.availability.includes('weekend'), JSON.stringify({ p: p.programme, g: p.goals, s: p.skills }));
    const pz = E.profileFromText('我是会计专业的学生，想积累投资研究经验，我会摄影');
    record(s, 'M02', 'Chinese free text -> same profile', pz.programme === 'accounting' && pz.goals.includes('investment') && pz.skills.includes('photography'), JSON.stringify({ p: pz.programme, g: pz.goals, s: pz.skills }));
    const m = E.matchProfile(p, data, { today: TODAY });
    const top3 = m.slice(0, 3).map((x) => x.id);
    record(s, 'M03', 'Accounting + investment goal: valuation competition and FIS research role in the top 3', top3.includes('op1') && m.slice(0, 3).some((x) => /Research Analyst/.test(x.title)), m.slice(0, 3).map((x) => x.title).join(' / '));
    record(s, 'M04', 'Photography skill surfaces a photographer / media crew slot', m.some((x) => x.reasons.some((r) => r.k === 'skill' && r.tag === 'photography') && ['opportunity', 'role', 'project'].includes(x.kind)), m.filter((x) => x.reasons.some((r) => r.tag === 'photography')).map((x) => x.title).slice(0, 3).join(' / '));
    record(s, 'M05', 'Every recommendation carries at least one reason', m.length > 0 && m.every((x) => x.reasons.length > 0), `${m.length} results`);
    const closed = data.opportunities.filter((o) => o.deadline && o.deadline < TODAY).map((o) => o.id);
    const all = E.matchProfile(p, data, { today: TODAY, limit: 500, perKind: 500, minScore: -99 });
    record(s, 'M06', 'Closed opportunities and past events are never recommended', closed.length > 0 && !all.some((x) => closed.includes(x.id)) && !all.some((x) => x.date && x.date < TODAY), `closed: ${closed.join(',')}`);
    const aisha = E.profileOfStudent(data.students.find((x) => x.id === 's_aisha'));
    const am = E.matchProfile(aisha, data, { today: TODAY, limit: 500, perKind: 500, minScore: -99 });
    const appliedRole = am.find((x) => x.kind === 'role' && x.id === 'cs:' + data.applications.find((a) => a.clubId === 'cs').roleId);
    record(s, 'M07', 'A role the student already applied for is pushed down', !appliedRole || appliedRole.reasons.some((r) => r.k === 'applied'), appliedRole ? `score ${appliedRole.score}` : 'not listed');
    const friendsHit = am.find((x) => x.reasons.some((r) => r.k === 'friends'));
    record(s, 'M08', 'Friends\' interest is used as a signal', !!friendsHit, friendsHit && friendsHit.title);
    const cmp = E.compareClubs(['fis', 'bcc', 'photo'], data, { profile: aisha, today: TODAY });
    const v = Object.fromEntries(cmp.verdict.map((x) => [x.k, x]));
    const lightest = [...cmp.rows].sort((a, b) => a.hoursPerWeek - b.hoursPerWeek)[0].id;
    record(s, 'M09', 'Club comparison: lightest load, best fit and recruiting status are computed correctly', v.lightest.id === lightest && v.best_fit.id === 'fis' && v.recruiting_now.ids.every((id) => { const c = data.clubs.find((x) => x.id === id); return c.recruitment.open && c.recruitment.to >= TODAY; }), JSON.stringify(cmp.verdict));
  }

  // 7. Poster extraction
  {
    const s = suite('Poster / post extraction', 'Unstructured poster text -> structured event with organiser, time, venue, capacity, fee, deadline and link; duplicates and missing fields are flagged.');
    const data = fresh();
    const x = E.extractEvent('FinTech Night: AI in Investment Research\nOrganised by Finance & Investment Society\nDate: 18 Dec 2026, 7pm - 9pm\nVenue: Lecture Theatre\nFree entry, limited to 120 seats\nRegister by 15 Dec: https://forms.gle/demo-fintech', data, rules, { today: TODAY });
    const d = x.draft;
    record(s, 'X01', 'All fields extracted from an English poster', d.title === 'FinTech Night: AI in Investment Research' && d.clubId === 'fis' && d.date === '2026-12-18' && d.start === '19:00' && d.end === '21:00' && d.capacity === 120 && d.fee === 0 && d.deadline === '2026-12-15' && /forms\.gle/.test(d.link) && x.missing.length === 0, JSON.stringify(d).slice(0, 200));
    const xz = E.extractEvent('摄影入门工作坊\n摄影协会主办\n时间：12月20日 下午2点到5点\n地点：图书馆\n免费，名额30\n报名截止：12月18日', data, rules, { today: TODAY });
    record(s, 'X02', 'Chinese poster', xz.draft.date === '2026-12-20' && xz.draft.start === '14:00' && xz.draft.clubId === 'photo' && xz.draft.capacity === 30 && xz.draft.fee === 0 && xz.draft.deadline === '2026-12-18', JSON.stringify(xz.draft).slice(0, 220));
    const ex = data.events.find((e) => e.date >= TODAY && e.clubId === 'photo');
    const dup = E.extractEvent(`${ex.title}\nDate: ${ex.date}\nVenue: ${ex.venue}`, data, rules, { today: TODAY });
    record(s, 'X03', 'Re-posting an existing event is flagged as a duplicate', dup.duplicates.length > 0 && dup.duplicates[0].id === ex.id, dup.duplicates.map((q) => q.title + ' ' + q.similarity).join('; '));
    const miss = E.extractEvent('Board games social! Bring friends. Snacks provided.', data, rules, { today: TODAY });
    record(s, 'X04', 'Missing date / time / venue are reported, not guessed', ['date', 'start', 'venue'].every((k) => miss.missing.includes(k)), miss.missing.join(','));
  }

  // 8. Talent & resources
  {
    const s = suite('Talent network & inter-club resources', 'Club-side search for people with skills, and matching club needs with other clubs\' offers including two-way swaps.');
    const data = fresh();
    const t = E.findTalent('We need 2 photographers and an MC this Saturday', data, rules, { today: TODAY, clubId: 'sports' });
    const roles = Object.fromEntries(t.roles.map((r) => [r.tag, r]));
    record(s, 'T01', 'Need parsed: 2 photographers + 1 MC, this Saturday', roles.photography && roles.photography.count === 2 && roles.hosting && roles.hosting.count === 1 && t.need.date === '2026-12-12', JSON.stringify(t.need));
    const ph = roles.photography.candidates;
    record(s, 'T02', 'Every candidate actually has the skill', t.roles.every((r) => r.candidates.every((c) => data.students.find((x) => x.id === c.id).skills.some((k) => k.tag === r.tag))), ph.map((c) => c.name).join(', '));
    const top = data.students.find((x) => x.id === ph[0].id);
    record(s, 'T03', 'Top candidate is open to short gigs and free at weekends', top.openToShortTerm && top.availability.includes('weekend'), top.name);
    const notOpen = ph.filter((c) => c.reasons.some((r) => r.k === 'not_open'));
    record(s, 'T04', 'Students not taking short gigs rank below those who are', notOpen.every((c) => ph.indexOf(c) > ph.findIndex((y) => y.reasons.some((r) => r.k === 'open'))), `${notOpen.length} not open`);
    const rm = E.matchResources('sports', data);
    const need = rm.forNeeds.find((n) => n.need.tags.includes('photography'));
    record(s, 'T05', 'Sports Club photo need matched to Photography Society with a two-way swap', need && need.matches[0].clubId === 'photo' && need.matches[0].swap, need && need.matches.map((q) => q.name + (q.swap ? ' (swap)' : '')).join('; '));
    record(s, 'T06', 'Sponsor need matched to a club with sponsor contacts', rm.forNeeds.some((n) => n.need.type === 'sponsor' && n.matches.some((q) => q.reasons.some((r) => r.k === 'type' && r.type === 'sponsor') || q.offer.toLowerCase().includes('sponsor'))));
  }

  // 9. Demand signals, club memory and CV
  {
    const s = suite('Demand signals, club memory & CV', 'Student wishes clustered into demand; BM25 search over club archives with citations; handover packs; CV bullets that use only recorded facts.');
    const data = fresh();
    const cl = E.clusterWishes(data, { today: TODAY });
    const by = Object.fromEntries(cl.filter((c) => c.tag).map((c) => [c.tag, c]));
    record(s, 'W01', 'Wishes clustered with the right counts (Excel 9, hiking 7, investing 6, video 5)', by.data.count === 9 && by.outdoor.count === 7 && by.investment.count === 6 && by.video.count === 5, cl.slice(0, 5).map((c) => `${c.key}:${c.count}`).join(' '));
    record(s, 'W02', 'Strong-demand flag and suggested responders', by.data.strong && by.outdoor.responders[0].clubId === 'outdoor' && !(by.gaming || { strong: false }).strong, by.outdoor.responders.map((r) => r.clubId).join(','));
    const hit = E.searchArchive('how did we get the jersey sponsor', data, { clubId: 'sports' });
    record(s, 'K01', 'Memory search finds the right record first', hit[0] && /Jersey sponsor/.test(hit[0].doc.title), hit.map((h) => `${h.doc.title} (${h.score})`).join('; '));
    const ans = E.answerFromArchive('What went wrong with water on match day?', data, { clubId: 'sports' });
    record(s, 'K02', 'Answers quote the archive and cite sources', ans.sources.length > 0 && /water/i.test(ans.answer), ans.sources.map((q) => q.title).join('; '));
    const none = E.answerFromArchive('quantum chromodynamics lab booking', data, { clubId: 'sports' });
    record(s, 'K03', 'No matching record -> says so instead of making something up', none.sources.length === 0);
    const ho = E.handover('sports', data, { today: TODAY });
    record(s, 'K04', 'Handover pack compiles reports, lessons, sponsors, offers, needs and open collaborations', ['Past event reports', 'Lessons learned', 'Sponsorship know-how', 'What we can offer', 'What we still need', 'Open collaborations'].every((h) => ho.body.includes(h)), JSON.stringify(ho.counts));
    const cv = E.cvFor('s_aisha', data);
    const nums = (cv.text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    record(s, 'K05', 'CV bullets only use numbers that are in the student\'s record', nums.length > 0 && nums.every((n) => cv.facts.numbers.includes(n)), `${cv.bullets.length} bullets`);
  }

  // 10. Campus concierge agent
  {
    const s = suite('Campus concierge agent (routing, guardrails, fallback)', 'One chat box over the whole platform: intent routing in EN/ZH, the LLM tool loop against a simulated model, the guardrail, and fallback when the LLM fails.');
    const data = fresh();
    const R2 = [
      ['I study accounting and want investment experience', 'find_opportunities'], ['Compare FIS and Business Case Club', 'compare_clubs'], ['对比金融投资协会和摄影协会', 'compare_clubs'],
      ['Tell me about the Photography Society', 'club_wiki'], ['摄影协会怎么样？面试难吗', 'club_wiki'], ['We need 2 photographers and an MC this Saturday', 'find_talent'],
      ['周六需要两个摄影', 'find_talent'], ['How did we get sponsors last year?', 'ask_club_memory'], ['往届怎么联系供应商的', 'ask_club_memory'],
      ['Can another club lend us cameras?', 'match_resources'], ['What do students want?', 'demand_signals'], ['Make my CV', 'build_cv'], ['帮我写研究生申请材料', 'build_cv'],
      ['What are my deadlines?', 'my_deadlines'], ['Any events this weekend?', 'search_events'], ['这周末有什么活动', 'search_events'], ['Write the handover for the next committee', 'handover_pack'],
      ['Coding Night\nDate: 20 Dec 2026 7pm\nVenue: Library\nRegister by 18 Dec at https://forms.gle/x organised by Computer Society, free pizza and prizes for the best project', 'extract_event']
    ];
    const wrong = R2.filter(([q, tool]) => (CA.route(q, data) || {}).tool !== tool);
    record(s, 'G01', `Intent routing on ${R2.length} EN/ZH questions`, wrong.length === 0, wrong.map(([q, t]) => `"${q.slice(0, 30)}" -> ${(CA.route(q, data) || {}).tool} (want ${t})`).join('; '));
    s.metric = `routing ${R2.length - wrong.length}/${R2.length}`;
    const r = await CA.ask('Compare FIS and PhotoSoc', { data, rules, today: TODAY, lang: 'en', persona: data.persona, forceRuleBased: true });
    record(s, 'G02', 'Planner mode answers with a data card and a trace', r.mode === 'planner' && r.cards[0].card === 'compare' && r.trace[0].by === 'planner' && /Lightest/.test(r.reply), r.reply.split('\n')[0]);
    const wk = await Promise.all(['这周末有什么活动', 'Any events this weekend?'].map((q) => CA.ask(q, { data, rules, today: TODAY, lang: 'en', persona: data.persona, forceRuleBased: true })));
    record(s, 'G06', '"This weekend" searches return the coming week\'s events (EN and ZH)', wk.every((x) => x.cards[0].ids.length > 0 && x.cards[0].ids.every((id) => { const e = data.events.find((y) => y.id === id); return e.date >= TODAY && D.diffDays(e.date, TODAY) <= 7; })), wk.map((x) => x.cards[0].ids.length).join(' / '));
    // simulated OpenAI-compatible model
    const http = require('http');
    let mode = 'tools';
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
        const body = JSON.parse(b);
        const hasTool = body.messages.some((m) => m.role === 'tool');
        let msg;
        if (mode === 'fail') { res.writeHead(500); return res.end('boom'); }
        if (mode === 'tools' && !hasTool) msg = { role: 'assistant', content: null, tool_calls: [{ id: 't1', type: 'function', function: { name: 'find_talent', arguments: JSON.stringify({ need: '2 photographers on Saturday' }) } }] };
        else msg = { role: 'assistant', content: mode === 'tools' ? 'Aisha and Amir are the strongest photographers who are free on Saturday.' : 'Sure, the Jersey sponsor came from a bank.' };
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: msg }] }));
      });
    });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    process.env.LLM_BASE_URL = `http://127.0.0.1:${srv.address().port}/v1`; process.env.LLM_MODEL = 'simulated-model';
    const a1 = await CA.ask('We need 2 photographers on Saturday', { data, rules, today: TODAY, lang: 'en', persona: data.persona });
    record(s, 'G03', 'LLM mode: the model calls a tool and the card comes from real data', a1.mode === 'llm' && a1.trace[0].by === 'llm' && a1.cards[0].card === 'talent' && a1.cards[0].roles[0].candidates.length > 0, a1.reply);
    mode = 'notools';
    const a2 = await CA.ask('How did we get the jersey sponsor last year?', { data, rules, today: TODAY, lang: 'en', persona: data.persona });
    record(s, 'G04', 'Guardrail: model answers from memory without a tool -> the archive search runs anyway', a2.mode === 'llm+planner' && a2.trace.some((t) => t.by === 'guardrail' && t.tool === 'ask_club_memory') && a2.cards[0].sources.length > 0, a2.trace.map((t) => `${t.tool}:${t.by}`).join(','));
    mode = 'fail';
    const a3 = await CA.ask('Any events this weekend?', { data, rules, today: TODAY, lang: 'en', persona: data.persona });
    record(s, 'G05', 'LLM error -> rule-based planner answers, with a note', a3.mode === 'planner' && a3.cards[0].card === 'events' && /LLM unavailable/.test(a3.note || ''), a3.note);
    delete process.env.LLM_BASE_URL; delete process.env.LLM_MODEL;
    srv.closeAllConnections(); await new Promise((ok) => srv.close(ok));
  }

  // 10b. Platform write flows through the real route handlers (temporary data file)
  {
    const s = suite('Platform API (profiles, applications, inbox, club pages, photos)', 'The write side of the platform called through the real /api/campus handlers: onboarding, profile editing, follows, applications and their status changes, invitations, notifications, club page editing, photo uploads, event reports and wishes.');
    const ROUTES = [];
    require('../src/campus/routes').register((m, p, h) => ROUTES.push({ m, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), h }), { today: () => TODAY, langOf: (req, b) => ((b && b.lang) === 'zh' ? 'zh' : 'en') });
    const call = async (m, url, body = {}) => {
      for (const r of ROUTES) {
        if (r.m !== m) continue; const mm = url.match(r.re); if (!mm) continue;
        const params = Object.fromEntries(Object.entries(mm.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]));
        try { return { ok: true, data: await r.h({ url, headers: {} }, body, params) }; } catch (e) { return { ok: false, status: e.status || 500, error: e.message }; }
      }
      return { ok: false, status: 404, error: 'no route' };
    };
    const state = async () => (await call('GET', '/api/campus/state')).data;
    const notes = async () => (await call('GET', '/api/campus/notifications')).data;
    const persona = (b) => call('POST', '/api/campus/persona', b);
    await call('POST', '/api/campus/reset');

    let n = await notes();
    record(s, 'W01', 'Seeded inbox: unread notifications plus computed 3-day reminders', n.unread >= 3 && n.items.some((x) => x.kind === 'reminder' && x.read), `unread ${n.unread}, kinds ${[...new Set(n.items.map((x) => x.kind))].join(',')}`);
    await call('POST', '/api/campus/notifications/read', {}); n = await notes();
    record(s, 'W02', 'Mark all read clears the badge', n.unread === 0, `unread ${n.unread}`);

    let r = await call('PATCH', '/api/campus/me', { skills: [{ tag: 'design', level: 3 }, { tag: 'not_a_tag', level: 2 }], goals: ['marketing'], availability: ['weekend', 'midnight'] });
    record(s, 'W03', 'Profile edit keeps only known tags and availability values', r.ok && r.data.skills.length === 1 && r.data.skills[0].level === 3 && r.data.goals[0] === 'marketing' && r.data.availability.join() === 'weekend', JSON.stringify(r.data && { skills: r.data.skills, availability: r.data.availability }));
    r = await call('PATCH', '/api/campus/me', { bio: 'WhatsApp me on 012-345 6789' });
    record(s, 'W04', 'Profile bio with a phone number is refused (422)', !r.ok && r.status === 422, r.error);

    r = await call('POST', '/api/campus/students', { name: 'Test Newcomer', programme: 'cs', year: 1, skills: [{ tag: 'coding', level: 2 }], goals: ['entrepreneurship'], interests: ['ai'] });
    let d = await state(); n = await notes();
    const m = await call('POST', '/api/campus/match', { limit: 6 });
    record(s, 'W05', 'Onboarding creates a student, switches persona, welcomes them and matches with reasons', r.ok && d.persona.studentId === r.data.id && n.items.some((x) => x.kind === 'welcome') && m.data.items.length > 0 && m.data.items.every((x) => x.reasons.length), `${m.data.items.length} matches; top: ${m.data.items[0] && m.data.items[0].title}`);

    await persona({ studentId: 's_aisha' });
    const before = (await call('POST', '/api/campus/match', { limit: 200, perKind: 200, minScore: -99 })).data.items.find((x) => x.kind === 'event' && x.org === 'music');
    await call('POST', '/api/campus/clubs/music/follow');
    const afterF = (await call('POST', '/api/campus/match', { limit: 200, perKind: 200, minScore: -99 })).data.items.find((x) => x.id === (before && before.id));
    record(s, 'W06', 'Following a club adds a "club you follow" reason and raises its events', !!afterF && afterF.reasons.some((x) => x.k === 'follows') && afterF.score > before.score, before ? `${before.title}: ${before.score} -> ${afterF && afterF.score}` : 'no music event found');

    r = await call('POST', '/api/campus/apply', { clubId: 'sports', roleId: 'sp_media', note: 'I shoot sports.' });
    const dup = await call('POST', '/api/campus/apply', { clubId: 'sports', roleId: 'sp_media' });
    n = await notes();
    record(s, 'W07', 'Club role application notifies the club; a duplicate is refused (409)', r.ok && !dup.ok && dup.status === 409 && n.items.some((x) => x.to === 'c:sports' && x.kind === 'application' && /Aisha/.test(x.en)), dup.error);

    const list = (await call('GET', '/api/campus/clubs/sports/applicants')).data;
    const amir = list.find((a) => a.id === 'ap3');
    record(s, 'W08', 'Applicant list carries an explainable fit score', list.length >= 3 && amir && amir.fit.pct > 0 && amir.fit.reasons.some((x) => x.k === 'level'), list.map((a) => `${a.student.name} ${a.fit.pct}%`).join(', '));

    await call('PATCH', '/api/campus/applications/ap3', { status: 'offer', next: 'Welcome!', by: 'club' });
    await persona({ studentId: 's_amir' }); n = await notes();
    const gotOffer = n.items.some((x) => x.to === 's:s_amir' && /offer/.test(x.en));
    const membersBefore = (await state()).clubs.find((c) => c.id === 'sports').members;
    await call('PATCH', '/api/campus/applications/ap3', { status: 'accepted', by: 'student' });
    d = await state();
    const sAmir = d.students.find((x) => x.id === 's_amir'); const sports = d.clubs.find((c) => c.id === 'sports');
    record(s, 'W09', 'Club offer notifies the student; accepting joins the club and updates the member count', gotOffer && sAmir.clubs.some((x) => x.clubId === 'sports') && sports.members === membersBefore + 1, `members ${membersBefore} -> ${sports.members}`);

    await persona({ studentId: 's_aisha', clubId: 'photo' });
    r = await call('POST', '/api/campus/invite', { studentId: 's_kai', tag: 'photography', need: 'photographer on Saturday' });
    await persona({ studentId: 's_kai' }); n = await notes();
    const invNote = n.items.some((x) => x.kind === 'invite');
    const acc = await call('PATCH', '/api/campus/invites/' + r.data.id, { status: 'accepted', reply: 'Count me in' });
    d = await state(); n = await notes();
    record(s, 'W10', 'Invite reaches the student inbox; accepting records experience and tells the club', invNote && acc.ok && d.students.find((x) => x.id === 's_kai').experiences[0].org === 'photo' && n.items.some((x) => x.to === 'c:photo' && /accepted/.test(x.en)), acc.error || '');

    await persona({ studentId: 's_aisha', clubId: 'sports' });
    d = await state();
    const open = d.opportunities.find((o) => !o.roleId && o.deadline && o.deadline >= TODAY);
    const closed = d.opportunities.find((o) => o.deadline && o.deadline < TODAY);
    const a1 = await call('POST', `/api/campus/opps/${open.id}/apply`, { note: 'Keen' });
    const a2 = await call('POST', `/api/campus/opps/${open.id}/apply`, {});
    const a3 = closed ? await call('POST', `/api/campus/opps/${closed.id}/apply`, {}) : { ok: false, status: 409 };
    record(s, 'W11', 'Opportunity sign-up works once; duplicates and closed ones are refused', a1.ok && a1.data.oppId === open.id && a2.status === 409 && a3.status === 409, `${open.title}; closed: ${closed ? closed.title : 'none in seed'}`);

    const comp = d.opportunities.find((o) => o.kind === 'competition' && o.deadline >= TODAY);
    const t1 = await call('POST', `/api/campus/opps/${comp.id}/team`);
    const t2 = await call('POST', `/api/campus/opps/${comp.id}/team`);
    record(s, 'W12', '"Find teammates" creates one team project with suggested people', t1.ok && t1.data.project.fromOpp === comp.id && t1.data.suggestions.some((x) => x.people.length) && t2.data.existing === true, t1.data.suggestions.map((x) => `${x.role}: ${x.people.map((p) => p.name).join('/') || '-'}`).join('; '));

    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const past = d.events.find((e) => e.date < TODAY); const future = d.events.find((e) => e.date > TODAY);
    const p1 = await call('POST', `/api/campus/events/${past.id}/photos`, { dataUrl: 'data:text/html;base64,PHNjcmlwdD4=' });
    const p2 = await call('POST', `/api/campus/events/${future.id}/photos`, { dataUrl: PNG });
    const p3 = await call('POST', `/api/campus/events/${past.id}/photos`, { dataUrl: PNG });
    record(s, 'W13', 'Photo upload accepts images only, and only after the event', p1.status === 400 && p2.status === 409 && p3.ok, `${p1.error} / ${p2.error}`);

    const rep = (await call('GET', `/api/campus/events/${past.id}/report`)).data;
    const sv = await call('POST', '/api/campus/archive', { clubId: rep.clubId, kind: 'event_report', title: rep.title, body: rep.body, eventId: past.id });
    const mem = (await call('POST', '/api/campus/memory/ask', { question: `${past.title} report`, clubId: rep.clubId })).data;
    record(s, 'W14', 'Event report is drafted from the data, saved to the archive and found by club memory', /\d/.test(rep.body) && sv.ok && sv.data.eventId === past.id && mem.sources.some((x) => x.id === sv.data.id), `${rep.title}; sources ${mem.sources.map((x) => x.title).join(' | ')}`);

    const e1 = await call('PATCH', '/api/campus/clubs/sports', { intro: 'Futsal, badminton and running for every level, plus inter-faculty tournaments.', commitment: { hoursPerWeek: 4 } });
    const e2 = await call('PATCH', '/api/campus/clubs/sports', { recruitment: { from: '2026-12-20', to: '2026-12-10' } });
    const ra = await call('POST', '/api/campus/clubs/sports/roles', { title: 'Livestream producer', requirements: 'Video and livestream basics' });
    const rid = ra.data.recruitment.roles.slice(-1)[0].id;
    const rd = await call('DELETE', `/api/campus/clubs/sports/roles/${rid}`);
    record(s, 'W15', 'Club page editing: intro and commitment saved, bad dates refused, roles added and removed', e1.ok && e1.data.commitment.hoursPerWeek === 4 && e2.status === 400 && ra.data.recruitment.roles.slice(-1)[0].tags.includes('video') && !rd.data.recruitment.roles.some((x) => x.id === rid), e2.error);

    const cl = (await call('GET', '/api/campus/wishes')).data.clusters.find((x) => x.tag && !x.people.includes('s_aisha'));
    const w1 = await call('POST', `/api/campus/wishes/${encodeURIComponent(cl.key)}/plus`);
    const w2 = await call('POST', `/api/campus/wishes/${encodeURIComponent(cl.key)}/plus`);
    const c1 = w1.data.clusters.find((x) => x.key === cl.key), c2 = w2.data.clusters.find((x) => x.key === cl.key);
    const resp = await call('POST', '/api/campus/wishes/respond', { key: cl.key });
    const reg = await call('POST', `/api/campus/events/${resp.data.event.id}/register`);
    record(s, 'W16', '"Me too" counts a student once; a club response becomes a proposed event that cannot be registered yet', c1.count === cl.count + 1 && c2.count === c1.count && resp.data.event.status === 'proposed' && reg.status === 409, `${cl.tag}: ${cl.count} -> ${c1.count} -> ${c2.count}`);

    const ft = E.findTalent('Need a teammate for equity research and financial modelling', await state(), rules, { today: TODAY });
    record(s, 'W17', 'Talent search recognises academic skills for project teammates', ft.roles.some((x) => x.tag === 'investment' && x.candidates.length) && ft.roles.some((x) => x.tag === 'finance'), ft.roles.map((x) => `${x.tag}: ${x.candidates.map((c) => c.name).join('/')}`).join('; '));

    // club space: announcements, posting rights, create / join / leave
    await persona({ studentId: 's_aisha', clubId: 'sports' });
    const an1 = await call('POST', '/api/campus/clubs/photo/announcements', { title: 'Shoot moved to 5pm', body: 'Meet at the main gate at 5pm instead.', audience: 'members' });
    const an2 = await call('POST', '/api/campus/clubs/fis/announcements', { title: 'Hello', body: 'Not my club, should be refused.' });
    const an3 = await call('POST', '/api/campus/clubs/photo/announcements', { title: 'Call me', body: 'Message me at 012-345 6789 for details.' });
    await persona({ studentId: 's_wei' });
    const photoOut = (await state()).clubs.find((c) => c.id === 'photo');
    await persona({ studentId: 's_aisha' });
    const photoIn = (await state()).clubs.find((c) => c.id === 'photo');
    record(s, 'W18', 'Announcements: a member with posting rights can post, others are refused, members-only posts stay hidden from non-members, PNC is blocked', an1.ok && an2.status === 403 && an3.status === 422 && photoIn.announcements.some((a) => a.id === an1.data.id) && !photoOut.announcements.some((a) => a.id === an1.data.id) && photoOut.hiddenNotices >= 1, `${an2.error} / hidden ${photoOut.hiddenNotices}`);

    await persona({ studentId: 's_aisha', clubId: 'fis' });
    const g1 = await call('POST', '/api/campus/clubs/fis/members/s_kai/post', { canPost: true }); const granted = g1.ok && g1.data.canPost === true;
    await persona({ studentId: 's_kai', clubId: 'sports' });
    const k1 = await call('POST', '/api/campus/clubs/fis/announcements', { title: 'Reading list', body: 'Three reports to read before Friday.' });
    const k2 = await call('POST', '/api/campus/clubs/fis/members/s_daniel/post', { canPost: false });
    await persona({ studentId: 's_aisha', clubId: 'fis' });
    await call('POST', '/api/campus/clubs/fis/members/s_kai/post', { canPost: false });
    await persona({ studentId: 's_kai', clubId: 'sports' });
    const k3 = await call('POST', '/api/campus/clubs/fis/announcements', { title: 'Reading list 2', body: 'Should be refused now.' });
    record(s, 'W19', 'Posting rights: the committee grants and removes them; an ordinary member cannot change the rights of others', granted && k1.ok && k2.status === 403 && k3.status === 403, `${k2.error} / ${k3.error}`);

    await persona({ studentId: 's_aisha', clubId: 'sports' });
    const nc = await call('POST', '/api/campus/clubs', { name: 'Board Game Society', intro: 'Modern board games every Friday night, beginners welcome.', category: 'culture', tags: ['culture'] });
    const nd = await call('POST', '/api/campus/clubs', { name: 'board game society', intro: 'Same name in a different case.' });
    const np = await call('POST', '/api/campus/clubs', { name: 'Contact Club', intro: 'Email us at someone@example.com to join.' });
    const st2 = await state(); const meAfter = st2.students.find((x) => x.id === 's_aisha');
    const pres = meAfter.clubs.find((m) => nc.ok && m.clubId === nc.data.id);
    const j1 = await call('POST', '/api/campus/clubs/debate/join'); const j2 = await call('POST', '/api/campus/clubs/debate/join');
    const l1 = await call('POST', '/api/campus/clubs/debate/leave'); const l2 = nc.ok ? await call('POST', `/api/campus/clubs/${nc.data.id}/leave`) : { status: 0 };
    record(s, 'W20', 'Create a club: founder becomes president and manages it, duplicates and personal data are refused; join and leave work, a president cannot just leave', nc.ok && st2.persona.clubId === nc.data.id && pres && pres.rank === 'president' && nc.data.announcements[0].key === 'welcome' && nd.status === 409 && np.status === 422 && j1.ok && j2.status === 400 && l1.ok && l2.status === 400, `${nd.error} / ${np.error} / ${l2.error}`);
    await persona({ studentId: 's_aisha', clubId: 'sports' });
    try { fs.unlinkSync(process.env.CAMPUS_PATH); } catch {}
  }

  // 11. Privacy guard on public posts + fictional data
  {
    const s = suite('Privacy (PNC) guard', 'Public posts are blocked if they contain phone numbers, emails, IC or card numbers; the demo dataset itself contains none.');
    const bad = ['call me at 012-345 6789', 'email aisha.r@example.com', 'IC 990101-14-5678', 'card 4111 1111 1111 1111'];
    const ok = ['Meet at the plaza at 7pm, bring RM 10', 'Room 2-14, 30 seats, 18 Dec 2026'];
    record(s, 'P01', 'Personal contact / ID details are blocked', bad.every((x) => PNC_RE.test(x)), bad.filter((x) => !PNC_RE.test(x)).join('; '));
    record(s, 'P02', 'Ordinary event text is allowed', ok.every((x) => !PNC_RE.test(x)), ok.filter((x) => PNC_RE.test(x)).join('; '));
    const seedText = JSON.stringify(fresh());
    record(s, 'P03', 'Demo dataset contains no phone numbers, emails or ID numbers', !PNC_RE.test(seedText), (seedText.match(PNC_RE) || [''])[0]);
  }

  /* ---------------- report ---------------- */
  const passed = suites.reduce((a, s) => a + s.passed, 0), total = suites.reduce((a, s) => a + s.total, 0);
  const report = { runAt: new Date().toISOString(), today: TODAY, mode: USE_LLM ? `llm (${llm.getConfig().model})` : 'rule-based', node: process.version, rulesVersion: rules.version, passed, total, ms: Date.now() - t0, suites: suites.map(({ cases, ...rest }) => ({ ...rest, cases })), llmUsage: llm.usage };
  fs.mkdirSync(path.join(__dirname, '..', 'reports'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'reports', 'test-report.json'), JSON.stringify(report, null, 2));

  const md = [
    `# ClubPilot – Test & Validation Report`, ``,
    `- Run at: ${report.runAt}`, `- Mode: ${report.mode}`, `- Fixed "today" for the tests: ${TODAY}`, `- Rules: ${rules.version} (${rules.isSample ? 'SAMPLE rules, not official ECA policy' : 'official'})`, `- Result: **${passed}/${total} passed** in ${report.ms} ms (the held-out set is reported for honesty and does not gate the build)`, ``,
    `| Suite | Passed | Metric |`, `|---|---|---|`,
    ...suites.map((s) => `| ${s.name} | ${s.passed}/${s.total} | ${s.metric || ''} |`), ``,
    ...suites.flatMap((s) => [`## ${s.name}`, ``, s.description, ``, `| ID | Case | Result | Detail |`, `|---|---|---|---|`,
      ...s.cases.map((c) => `| ${c.id} | ${c.title.replace(/\|/g, '/')} | ${c.pass ? 'PASS' : 'FAIL'} | ${String(c.detail || '').replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 220)} |`), ``]),
    `All test data is fictional. No personal, non-public or confidential information is used.`
  ].join('\n');
  fs.writeFileSync(path.join(__dirname, '..', 'reports', 'TEST_REPORT.md'), md);

  for (const s of suites) {
    console.log(`\n${s.name}: ${s.passed}/${s.total}${s.metric ? '  (' + s.metric + ')' : ''}`);
    for (const c of s.cases) if (!c.pass) console.log(`  FAIL ${c.id} ${c.title}\n       ${c.detail}`);
  }
  console.log(`\nTOTAL ${passed}/${total} passed. Report: reports/TEST_REPORT.md`);
  try { fs.unlinkSync(process.env.SETTINGS_PATH); } catch {}
  const gate = suites.filter((x) => !x.heldOut);
  process.exitCode = gate.every((x) => x.passed === x.total) ? 0 : 1;
})().catch((e) => { console.error(e); process.exit(2); });
