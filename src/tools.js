'use strict';
// The 13 tools the ClubPilot agent can call. Each tool reads/updates the working event in ctx and
// returns a compact JSON result that is shown in the trace and fed back to the LLM.

const D = require('./dates');
const R = require('./rules');
const { parseRequest, TYPE_LABEL } = require('./parser');
const { t } = require('./i18n');
const docs = require('./docs');

const ROLES = ['lead', 'secretary', 'treasurer', 'publicity', 'logistics', 'programme'];

// Task templates: [key, milestone it belongs to (or null), offset days from event, role, en, zh, condition]
const TASKS = [
  ['proposal', 'proposal', null, 'secretary', 'Write and submit the event proposal', '撰写并提交活动申请'],
  ['venue', 'venue', null, 'logistics', 'Book the venue: {venue}', '预订场地：{venue}'],
  ['budget', 'budgetApproval', null, 'treasurer', 'Prepare the budget form and get it approved', '准备预算表并获批'],
  ['sponsor_letters', 'sponsorship', -21, 'treasurer', 'Send sponsorship letters to 5 potential sponsors', '向 5 家潜在赞助商发送赞助信'],
  ['sponsor_sign', 'sponsorship', null, 'treasurer', 'Sign the sponsorship agreement', '签署赞助协议'],
  ['guest', 'externalGuest', null, 'programme', 'Confirm the speaker / guests and register them', '确认讲者 / 嘉宾并完成登记'],
  ['risk', 'riskAssessment', null, 'lead', 'Complete the risk assessment and arrange insurance', '完成风险评估并安排保险'],
  ['consent', 'riskAssessment', -10, 'secretary', 'Collect participant consent forms', '收集参与者同意书'],
  ['transport', 'riskAssessment', -14, 'logistics', 'Book transport', '预订交通'],
  ['poster', 'publicity', null, 'publicity', 'Design the poster and get publicity approval', '设计海报并通过宣传审批'],
  ['promo', null, -6, 'publicity', 'Post on social media and class group chats', '在社媒和班级群发布宣传'],
  ['reg_open', 'registrationOpen', null, 'secretary', 'Open the registration form', '开放报名表'],
  ['food', 'foodVendor', null, 'logistics', 'Confirm the food order and dietary needs (halal / vegetarian)', '确认餐饮订单和饮食需求（清真 / 素食）'],
  ['materials', null, -4, 'logistics', 'Buy materials and keep every receipt', '采购物资并保留所有收据'],
  ['runsheet', null, -3, 'programme', 'Write the run-sheet and assign MCs', '编写流程表并确定主持人'],
  ['reminder', null, -1, 'secretary', 'Send a reminder to registered participants', '给已报名者发送提醒'],
  ['brief', null, -1, 'lead', 'Brief the committee and volunteers', '给干部和志愿者开会说明分工'],
  ['setup', 'event', 0, 'logistics', 'Event day: set up, check-in and clean-up', '活动当天：布置、签到与清场'],
  ['feedback', null, 1, 'secretary', 'Send the feedback survey', '发送反馈问卷'],
  ['report', 'report', null, 'secretary', 'Write and submit the post-event report', '撰写并提交活动总结报告'],
  ['claim', 'claim', null, 'treasurer', 'Submit receipts and the reimbursement claim', '提交收据和报销申请']
];

const DOC_KINDS = ['proposal', 'venue_booking', 'budget_form', 'publicity_post', 'sponsorship_letter', 'guest_invitation', 'participant_email', 'risk_assessment', 'volunteer_brief', 'reimbursement_claim', 'post_report', 'thank_you'];

function summarizeEvent(ev, rules, lang) {
  return {
    title: ev.title, type: ev.type, date: ev.date, startTime: ev.startTime, endTime: ev.endTime,
    venue: ev.offCampus ? (lang === 'zh' ? '校外' : 'off-campus') : R.venueName(rules, ev.venueId, lang),
    attendees: ev.attendees, budget: ev.budget, offCampus: ev.offCampus, externalGuests: ev.externalGuests, food: ev.food, sponsorship: ev.sponsorship
  };
}

function refresh(ctx) {
  const ev = ctx.event;
  ev.timeline = R.buildTimeline(ev, ctx.rules, ctx.lang, ctx.today);
  ev.issues = R.checkCompliance(ev, ctx.rules, ctx.lang, ctx.today);
  ev.health = R.healthScore(ev.issues, ev.timeline, ev.tasks || []);
}

const tools = {
  parse_request: {
    description: 'Parse the organiser\'s original request (English or Chinese) into structured event fields. Always call this first; it reads the request itself, no arguments needed.',
    parameters: { type: 'object', properties: {} },
    run(args, ctx) {
      // Always parse the organiser's own words, never text supplied by the model.
      const p = parseRequest(ctx.event.request || args.text || '', { rules: ctx.rules, today: ctx.today });
      const ev = ctx.event;
      for (const k of ['title', 'type', 'date', 'startTime', 'endTime', 'venueId', 'attendees', 'budget', 'offCampus', 'externalGuests', 'food', 'sponsorship']) {
        if (p[k] !== null && p[k] !== undefined && (ev[k] === null || ev[k] === undefined || ev[k] === false || ev[k] === '')) ev[k] = p[k];
      }
      ev.assumptions = p.assumptions;
      ev.ambiguities = p.ambiguities;
      const missing = ['date', 'attendees', 'budget'].filter((k) => !ev[k]);
      if (!ev.offCampus && !ev.venueId) missing.push('venue');
      return { parsed: summarizeEvent(ev, ctx.rules, ctx.lang), missing, ambiguities: p.ambiguities, assumptions: p.assumptions };
    }
  },

  set_event_details: {
    description: 'Correct or fill event fields you understood from the request that the parser missed or got wrong. Only pass fields that need changing. Values are validated by the rule engine.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' }, type: { type: 'string', enum: ['workshop', 'talk', 'competition', 'sports', 'performance', 'trip', 'recruitment', 'charity', 'cultural', 'social', 'other'] },
        date: { type: 'string', description: 'YYYY-MM-DD' }, startTime: { type: 'string', description: 'HH:MM 24h' }, endTime: { type: 'string', description: 'HH:MM 24h' },
        venueId: { type: 'string', description: 'one of the venue ids from lookup_rules' }, attendees: { type: 'integer' }, budget: { type: 'number' },
        offCampus: { type: 'boolean' }, externalGuests: { type: 'boolean' }, food: { type: 'boolean' }, sponsorship: { type: 'boolean' }, description: { type: 'string' }
      }
    },
    run(args, ctx) {
      const ev = ctx.event;
      const applied = {}, rejected = {};
      for (const [k, v] of Object.entries(args || {})) {
        let ok = true;
        if (k === 'date') ok = v === null || D.isValidDate(v);
        else if (k === 'startTime' || k === 'endTime') ok = v === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
        else if (k === 'venueId') ok = v === null || !!R.venueById(ctx.rules, v);
        else if (k === 'attendees') ok = Number.isInteger(v) && v > 0 && v < 20000;
        else if (k === 'budget') ok = typeof v === 'number' && v >= 0 && v < 1e6;
        else if (['offCampus', 'externalGuests', 'food', 'sponsorship'].includes(k)) ok = typeof v === 'boolean';
        else if (['title', 'description'].includes(k)) ok = typeof v === 'string' && v.length <= (k === 'title' ? 80 : 1000);
        else if (k === 'type') ok = Object.keys(TYPE_LABEL.en).includes(v);
        else ok = false;
        if (ok) { ev[k] = v; applied[k] = v; } else rejected[k] = v;
      }
      if (applied.date) ev.ambiguities = (ev.ambiguities || []).filter((a) => !a.startsWith('date'));
      if (ev.timeline) refresh(ctx);
      return { applied, rejected, event: summarizeEvent(ev, ctx.rules, ctx.lang) };
    }
  },

  lookup_rules: {
    description: 'Look up the club-activity rules (deadlines, budget limits, venues, prohibited items).',
    parameters: { type: 'object', properties: { topic: { type: 'string', enum: ['deadlines', 'budget', 'venues', 'prohibited', 'receipts', 'all'] } } },
    run(args, ctx) {
      const r = ctx.rules, lang = ctx.lang, topic = args.topic || 'all';
      const out = { isSample: r.isSample, currency: r.currency };
      if (topic === 'deadlines' || topic === 'all') out.deadlines = Object.fromEntries(Object.entries(r.leadTimes).map(([k, v]) => [k, `${v[lang] || v.en}: ${v.daysBefore}d before`]));
      if (topic === 'budget' || topic === 'all') out.budget = r.budget;
      if (topic === 'venues' || topic === 'all') out.venues = r.venues.map((v) => ({ id: v.id, name: v[lang] || v.en, capacity: v.capacity }));
      if (topic === 'prohibited' || topic === 'all') out.prohibited = r.prohibited.map((p) => p[lang] || p.en);
      if (topic === 'receipts' || topic === 'all') out.receipts = { ...r.receipt, claimDaysAfter: r.postEvent.claim.daysAfter };
      return out;
    }
  },

  check_venue: {
    description: 'Check that the chosen venue fits the headcount; if not (or none chosen), pick the smallest venue that fits.',
    parameters: { type: 'object', properties: { venueId: { type: 'string' }, autoSwitch: { type: 'boolean', description: 'switch to a fitting venue automatically (default true)' } } },
    run(args, ctx) {
      const ev = ctx.event, rules = ctx.rules, lang = ctx.lang;
      if (ev.offCampus) return { offCampus: true, note: 'off-campus: venue booking skipped, risk assessment required' };
      if (args.venueId && R.venueById(rules, args.venueId)) ev.venueId = args.venueId;
      const n = ev.attendees || 50;
      const suits = (v) => !v.suits || v.suits.includes(ev.type || 'other');
      const bySize = rules.venues.filter((v) => v.capacity >= n).sort((a, b) => a.capacity - b.capacity);
      const fits = [...bySize.filter(suits), ...bySize.filter((v) => !suits(v))];
      const cur = R.venueById(rules, ev.venueId);
      const auto = args.autoSwitch !== false;
      if (cur && cur.capacity >= n) return { venue: cur[lang] || cur.en, capacity: cur.capacity, fits: true, suitable: suits(cur) };
      const best = fits[0];
      if (!best) return { fits: false, note: `no venue holds ${n}; consider two sessions` };
      const from = cur ? cur[lang] || cur.en : null;
      if (auto) { ev.venueId = best.id; ctx.decisions.push({ key: cur ? 'venue_switched' : 'venue_chosen', from, to: best[lang] || best.en }); }
      return { fits: !!auto, previous: from, chosen: best[lang] || best.en, capacity: best.capacity, reason: cur ? `${from} holds ${cur.capacity} < ${n}` : `smallest venue for ${n}` };
    }
  },

  build_timeline: {
    description: 'Back-schedule every required milestone from the event date using the rules. Returns due dates and which are already overdue.',
    parameters: { type: 'object', properties: {} },
    run(args, ctx) {
      refresh(ctx);
      const tl = ctx.event.timeline;
      return { milestones: tl.map((m) => ({ id: m.id, label: m.label, due: m.due, status: m.status })), overdue: tl.filter((m) => m.status === 'overdue').map((m) => m.id) };
    }
  },

  estimate_budget: {
    description: 'Estimate a line-item budget from the event type, headcount and flags, fitted to the club\'s budget cap. All amounts are computed, not guessed.',
    parameters: { type: 'object', properties: {} },
    run(args, ctx) {
      const bp = R.estimateBudget(ctx.event, ctx.rules, ctx.lang);
      ctx.event.budgetPlan = bp;
      if (bp.scaled) ctx.decisions.push({ key: 'budget_scaled', from: bp.originalEstimate, to: bp.total });
      refresh(ctx);
      return { currency: ctx.rules.currency, total: bp.total, cap: bp.cap, scaledToFitCap: bp.scaled, items: bp.items.map((i) => `${i.label}: ${i.amount}`) };
    }
  },

  check_compliance: {
    description: 'Check the plan against every rule (deadlines, venue capacity, time of day, budget approvals, food cap, prohibited items, off-campus). Returns issues with severity block / warn / info and a health score.',
    parameters: { type: 'object', properties: {} },
    run(args, ctx) {
      refresh(ctx);
      const ev = ctx.event;
      return { health: ev.health.score, issues: ev.issues.filter((i) => i.id !== 'sample_rules').map((i) => ({ severity: i.severity, message: i.message, fix: i.fix })) };
    }
  },

  create_tasks: {
    description: 'Turn the timeline into a concrete task list with due dates and owner roles.',
    parameters: { type: 'object', properties: {} },
    run(args, ctx) {
      const ev = ctx.event, lang = ctx.lang;
      if (!ev.date) return { error: 'no date' };
      if (!ev.timeline) refresh(ctx);
      const ms = new Map(ev.timeline.map((m) => [m.id, m]));
      const venue = R.venueName(ctx.rules, ev.venueId, lang) || '-';
      const tasks = [];
      for (const [key, mid, offset, role, en, zh] of TASKS) {
        if (mid && !ms.has(mid)) continue;
        if (key === 'materials' && !ev.budgetPlan) continue;
        const due = offset !== null ? D.addDays(ev.date, offset) : ms.get(mid).due;
        const title = (lang === 'zh' ? zh : en).replace('{venue}', venue);
        tasks.push({ id: `t_${key}`, key, title, due, role, status: 'todo', milestoneId: mid, priority: mid && ms.get(mid) && ms.get(mid).critical ? 'high' : 'normal' });
      }
      tasks.sort((a, b) => a.due.localeCompare(b.due));
      for (const tk of tasks) tk.overdue = D.diffDays(tk.due, ctx.today) < 0;
      ev.tasks = tasks;
      refresh(ctx);
      return { count: tasks.length, overdue: tasks.filter((x) => x.overdue).length, tasks: tasks.slice(0, 25).map((x) => `${x.due} [${x.role}] ${x.title}`) };
    }
  },

  assign_tasks: {
    description: 'Assign each task to a committee member: match the role first, then balance workload. Flags anyone overloaded.',
    parameters: { type: 'object', properties: { memberIds: { type: 'array', items: { type: 'string' }, description: 'limit to these members (optional)' } } },
    run(args, ctx) {
      const ev = ctx.event;
      let members = ctx.members || [];
      if (args.memberIds && args.memberIds.length) members = members.filter((m) => args.memberIds.includes(m.id));
      if (!members.length) return { error: 'no members' };
      const load = Object.fromEntries(members.map((m) => [m.id, m.load || 0]));
      for (const tk of ev.tasks || []) {
        if (tk.assignee && members.find((m) => m.id === tk.assignee)) { load[tk.assignee]++; continue; }
        const byRole = members.filter((m) => m.role === tk.role || (m.alsoRoles || []).includes(tk.role));
        const pool = byRole.length ? byRole : members;
        pool.sort((a, b) => load[a.id] - load[b.id] || a.name.localeCompare(b.name));
        tk.assignee = pool[0].id;
        load[pool[0].id]++;
      }
      ev.team = [...new Set((ev.tasks || []).map((x) => x.assignee))];
      const overloaded = members.filter((m) => load[m.id] > 6).map((m) => m.name);
      return { assignments: members.map((m) => `${m.name} (${m.role}): ${(ev.tasks || []).filter((x) => x.assignee === m.id).length}`), overloaded };
    }
  },

  draft_document: {
    description: `Draft a document for this event. kind is one of: ${DOC_KINDS.join(', ')}. The facts (dates, amounts, venue) are filled from the plan; drafts are never sent automatically.`,
    parameters: { type: 'object', properties: { kind: { type: 'string', enum: DOC_KINDS }, language: { type: 'string', enum: ['en', 'zh'] }, instructions: { type: 'string', description: 'extra wishes, e.g. tone' } }, required: ['kind'] },
    async run(args, ctx) {
      const kind = DOC_KINDS.includes(args.kind) ? args.kind : 'proposal';
      const lang = args.language === 'zh' || args.language === 'en' ? args.language : ctx.lang;
      const doc = await docs.draft(kind, ctx.event, { rules: ctx.rules, lang, members: ctx.members, instructions: args.instructions, useLLM: ctx.useLLM });
      ctx.event.docs = ctx.event.docs || [];
      const existing = ctx.event.docs.find((d) => d.kind === kind && d.lang === lang);
      if (existing) { existing.history = [...(existing.history || []), { body: existing.body, at: existing.updatedAt }].slice(-10); Object.assign(existing, doc, { status: 'draft' }); }
      else ctx.event.docs.push({ id: `d_${kind}_${lang}`, status: 'draft', history: [], ...doc });
      return { kind, language: lang, title: doc.title, words: doc.body.split(/\s+/).length, source: doc.source };
    }
  },

  plan_registration_and_reminders: {
    description: 'Set up the registration form (fields, capacity, waitlist, privacy notice) and the reminder schedule for committee and participants.',
    parameters: { type: 'object', properties: { capacity: { type: 'integer' } } },
    run(args, ctx) {
      const ev = ctx.event, lang = ctx.lang;
      const v = R.venueById(ctx.rules, ev.venueId);
      const cap = args.capacity || Math.min(ev.attendees || 50, v ? v.capacity : 9999);
      const fields = ['name', 'studentId', 'programme', 'phone'];
      if (ev.food) fields.push('dietary');
      if (ev.offCampus) fields.push('emergencyContact', 'consent');
      ev.registration = {
        open: false, capacity: cap, waitlist: true, fields,
        opensOn: ev.date ? D.addDays(ev.date, -ctx.rules.leadTimes.registrationOpen.daysBefore) : null,
        closesOn: ev.date ? D.addDays(ev.date, -1) : null,
        privacy: lang === 'zh' ? '报名信息只用于本次活动的组织与签到，活动结束 30 天后删除。' : 'Your details are used only to run and check in to this event, and are deleted 30 days after it.'
      };
      const rem = [];
      for (const tk of ev.tasks || []) if (tk.status !== 'done') rem.push({ to: 'assignee', taskId: tk.id, on: D.addDays(tk.due, -2) });
      if (ev.date) rem.push({ to: 'participants', on: D.addDays(ev.date, -1), what: 'event_reminder' }, { to: 'participants', on: D.addDays(ev.date, 1), what: 'feedback_survey' });
      ev.reminders = rem.filter((r) => r.on >= ctx.today);
      return { capacity: cap, fields, opensOn: ev.registration.opensOn, reminders: ev.reminders.length };
    }
  },

  check_receipt: {
    description: 'Check one receipt against the reimbursement rules and this event\'s budget lines.',
    parameters: {
      type: 'object',
      properties: { vendor: { type: 'string' }, date: { type: 'string' }, total: { type: 'number' }, category: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, amount: { type: 'number' } } } } },
      required: ['total']
    },
    run(args, ctx) {
      const res = R.checkReceipt(args, ctx.event, ctx.rules, ctx.lang, ctx.today);
      return { verdict: res.verdict, checks: res.checks.map((c) => `${c.level.toUpperCase()}: ${c.message}`) };
    }
  },

  summarize_event: {
    description: 'Write the post-event summary from attendance, feedback and spending.',
    parameters: { type: 'object', properties: { language: { type: 'string', enum: ['en', 'zh'] } } },
    async run(args, ctx) {
      const lang = args.language || ctx.lang;
      const doc = await docs.draft('post_report', ctx.event, { rules: ctx.rules, lang, members: ctx.members, useLLM: ctx.useLLM });
      ctx.event.summary = { lang, body: doc.body, at: new Date().toISOString(), source: doc.source };
      return { words: doc.body.split(/\s+/).length, source: doc.source };
    }
  }
};

/** Re-render every rule-derived text in the requested UI language (timeline, issues, task titles, budget labels). */
function localize(ev, rules, lang, today) {
  const venue = R.venueName(rules, ev.venueId, lang) || '-';
  const byKey = Object.fromEntries(TASKS.map((x) => [x[0], x]));
  for (const tk of ev.tasks || []) {
    if (!tk.custom && byKey[tk.key]) tk.title = (lang === 'zh' ? byKey[tk.key][5] : byKey[tk.key][4]).replace('{venue}', venue);
    tk.overdue = tk.status !== 'done' && D.diffDays(tk.due, today) < 0;
  }
  if (ev.budgetPlan) for (const i of ev.budgetPlan.items) if (!i.custom) i.label = t(lang, `cat_${i.cat}`);
  refresh({ event: ev, rules, lang, today });
  return ev;
}

function toolSchemas(names) {
  return Object.entries(tools)
    .filter(([n]) => !names || names.includes(n))
    .map(([name, tl]) => ({ type: 'function', function: { name, description: tl.description, parameters: tl.parameters } }));
}

module.exports = { tools, toolSchemas, refresh, localize, summarizeEvent, DOC_KINDS, ROLES, TASKS };
