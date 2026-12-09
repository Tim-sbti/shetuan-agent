'use strict';
// The ClubPilot agent loop.
//  - LLM mode: the model plans and calls tools itself (OpenAI-style function calling), up to MAX_STEPS.
//  - Rule-based mode: when no LLM is configured or the LLM fails, a deterministic planner runs the same tools.
// In both modes guardrails make sure the required checks ran, and nothing is sent or submitted
// without the organiser approving the plan.

const D = require('./dates');
const R = require('./rules');
const llm = require('./llm');
const { tools, toolSchemas, refresh, summarizeEvent } = require('./tools');
const { parseRequest } = require('./parser');

const MAX_STEPS = 16;
const REQUIRED = ['parse_request', 'check_venue', 'estimate_budget', 'build_timeline', 'check_compliance', 'create_tasks', 'assign_tasks', 'plan_registration_and_reminders', 'draft_document'];

const COVERS = [['#7c5cff', '🎉'], ['#ff6b6b', '🎤'], ['#1fb6a6', '🧠'], ['#ffb020', '🏆'], ['#3d8bff', '🏸'], ['#ff7ac6', '🎭'], ['#22c55e', '🌱'], ['#f97316', '🏮']];
const TYPE_COVER = { workshop: ['#1fb6a6', '🛠️'], talk: ['#3d8bff', '🎤'], competition: ['#ffb020', '🏆'], sports: ['#22c55e', '🏸'], performance: ['#ff7ac6', '🎭'], trip: ['#0ea5e9', '🚌'], recruitment: ['#7c5cff', '📣'], charity: ['#f43f5e', '💝'], cultural: ['#f97316', '🏮'], social: ['#a855f7', '🎉'], other: ['#7c5cff', '✨'] };

const L = (lang, en, zh) => (lang === 'zh' ? zh : en);

function newEvent(text, lang) {
  return {
    id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    request: text, title: null, type: null, date: null, startTime: null, endTime: null, venueId: null,
    attendees: null, budget: null, offCampus: false, externalGuests: false, food: false, sponsorship: false,
    description: '', status: 'draft', lang, docs: [], tasks: [], receipts: [], registrations: [], feedback: [], trace: [], chat: [],
    createdAt: new Date().toISOString()
  };
}

function shortJSON(obj, max = 1800) {
  const s = JSON.stringify(obj);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

async function runTool(name, args, ctx, by, thought) {
  const tool = tools[name];
  const step = { i: ctx.trace.length + 1, tool: name, args: args || {}, by, thought: thought || null, ok: true };
  const t0 = Date.now();
  try {
    if (!tool) throw new Error(`unknown tool ${name}`);
    step.result = await tool.run(args || {}, ctx);
    if (step.result && step.result.error) step.ok = false;
  } catch (e) {
    step.ok = false;
    step.result = { error: e.message };
  }
  step.ms = Date.now() - t0;
  ctx.trace.push(step);
  ctx.ran.add(name);
  return step.result;
}

function clarifyQuestion(ev, lang, todayStr) {
  if (ev.date && D.diffDays(ev.date, todayStr) < 0) return L(lang, `${ev.date} is in the past. Which date should the event be on?`, `${ev.date} 已经过去了，活动改到哪天？`);
  if ((ev.ambiguities || []).includes('date_vague')) return L(lang, 'Which exact date? For example "Friday 18 Dec".', '具体哪一天？比如“12月18日周五”。');
  if (!ev.date) return L(lang, 'When is the event? Give me a date (e.g. "20 Dec, 7pm") and I will plan everything back from it.', '活动在哪天？告诉我日期（比如“12月20日晚上7点”），我会据此倒排所有安排。');
  return null;
}

function decorate(ev) {
  const c = TYPE_COVER[ev.type] || COVERS[Math.floor(Math.random() * COVERS.length)];
  ev.cover = ev.cover || { color: c[0], emoji: c[1], pattern: 'dots' };
}

function finalMessage(ev, ctx) {
  const lang = ctx.lang;
  const blocks = (ev.issues || []).filter((i) => i.severity === 'block');
  const warns = (ev.issues || []).filter((i) => i.severity === 'warn');
  const cur = ctx.rules.currency;
  const parts = [];
  parts.push(L(lang,
    `Plan ready for "${ev.title}" on ${ev.date}: ${(ev.tasks || []).length} tasks, budget ${cur} ${R.money(ev.budgetPlan ? ev.budgetPlan.total : 0)}, health ${ev.health ? ev.health.score : '-'}/100.`,
    `“${ev.title}”（${ev.date}）的计划已生成：${(ev.tasks || []).length} 项任务，预算 ${cur} ${R.money(ev.budgetPlan ? ev.budgetPlan.total : 0)}，健康度 ${ev.health ? ev.health.score : '-'}/100。`));
  for (const d of ctx.decisions) {
    if (d.key === 'venue_switched') parts.push(L(lang, `I moved the venue from ${d.from} to ${d.to} because of the headcount.`, `因人数原因，我把场地从 ${d.from} 换成了 ${d.to}。`));
    if (d.key === 'venue_chosen') parts.push(L(lang, `I picked ${d.to} as the venue.`, `我选了 ${d.to} 作为场地。`));
    if (d.key === 'budget_scaled') parts.push(L(lang, `I scaled the budget from ${cur} ${R.money(d.from)} down to ${cur} ${R.money(d.to)} to fit your cap.`, `为符合预算上限，我把预算从 ${cur} ${R.money(d.from)} 压到 ${cur} ${R.money(d.to)}。`));
  }
  if (blocks.length) parts.push(L(lang, `⛔ ${blocks.length} blocking issue(s): `, `⛔ ${blocks.length} 个阻断问题：`) + blocks.map((b) => b.message).join(' '));
  if (warns.length) parts.push(L(lang, `⚠️ ${warns.length} warning(s) to review.`, `⚠️ 还有 ${warns.length} 条提醒需要确认。`));
  parts.push(L(lang, 'Nothing has been sent. Review the plan and press Approve when you are happy.', '目前没有发送任何东西。检查无误后点“批准计划”。'));
  return parts.join('\n');
}

/* ------------------------------------------------------------------ */
/* Rule-based planner                                                  */
/* ------------------------------------------------------------------ */

async function runRuleBased(ctx, fromStep = 0) {
  const ev = ctx.event, lang = ctx.lang;
  const by = 'planner';
  const steps = [
    ['parse_request', { text: ev.request }, L(lang, 'Read the request and pull out date, time, place, headcount and budget.', '读取需求，提取日期、时间、地点、人数和预算。')],
    ['check_venue', {}, L(lang, 'Make sure the venue fits the headcount.', '确认场地能容纳预计人数。')],
    ['estimate_budget', {}, L(lang, 'Estimate a budget from the event type and headcount.', '根据活动类型和人数估算预算。')],
    ['build_timeline', {}, L(lang, 'Back-schedule every deadline from the event date.', '从活动日期倒推每个截止日。')],
    ['check_compliance', {}, L(lang, 'Check the plan against every rule.', '逐条对照规则检查计划。')],
    ['create_tasks', {}, L(lang, 'Turn milestones into tasks with owners and due dates.', '把节点拆成有负责人和截止日的任务。')],
    ['assign_tasks', {}, L(lang, 'Share the tasks out by role and current workload.', '按角色和当前工作量分配任务。')],
    ['plan_registration_and_reminders', {}, L(lang, 'Set up registration and reminders.', '设置报名表和提醒。')],
    ['draft_document', { kind: 'proposal' }, L(lang, 'Draft the proposal ECA needs first.', '先起草 ECA 需要的活动申请。')]
  ];
  for (let i = fromStep; i < steps.length; i++) {
    const [name, args, thought] = steps[i];
    if (ctx.ran.has(name) && name !== 'draft_document') continue;
    if (name === 'check_venue' && ev.offCampus) {
      await runTool(name, args, ctx, by, L(lang, 'Off-campus event: skip venue booking, risk assessment is needed instead.', '校外活动：跳过场地预订，改为需要风险评估。'));
      continue;
    }
    await runTool(name, args, ctx, by, thought);
    if (name === 'parse_request') {
      const q = clarifyQuestion(ev, lang, ctx.today);
      if (q) return { status: 'needs_input', question: q };
    }
  }
  // Extra documents the situation calls for
  if (ev.externalGuests) await runTool('draft_document', { kind: 'guest_invitation' }, ctx, by, L(lang, 'External speaker involved: draft the invitation.', '涉及校外嘉宾：起草邀请函。'));
  if (ev.sponsorship) await runTool('draft_document', { kind: 'sponsorship_letter' }, ctx, by, L(lang, 'Sponsorship mentioned: draft the sponsorship letter.', '提到赞助：起草赞助信。'));
  if (ev.offCampus) await runTool('draft_document', { kind: 'risk_assessment' }, ctx, by, L(lang, 'Off-campus: draft the risk assessment.', '校外活动：起草风险评估。'));
  await runTool('draft_document', { kind: 'publicity_post' }, ctx, by, L(lang, 'Draft the publicity post.', '起草宣传推文。'));
  return { status: 'planned' };
}

/* ------------------------------------------------------------------ */
/* LLM planner                                                         */
/* ------------------------------------------------------------------ */

function systemPrompt(ctx) {
  const r = ctx.rules;
  return [
    `You are ClubPilot, an AI agent that plans events for student clubs at Xiamen University Malaysia (XMUM).`,
    `Today is ${ctx.today} (${r.timezone}). Reply to the organiser in ${ctx.lang === 'zh' ? 'Simplified Chinese' : 'English'}.`,
    `Work step by step with the tools. A good order is: parse_request -> set_event_details (only if the parser missed or misread something) -> check_venue -> estimate_budget -> build_timeline -> check_compliance -> create_tasks -> assign_tasks -> plan_registration_and_reminders -> draft_document(proposal) and any other documents the situation needs (guest_invitation if there is an outside speaker, sponsorship_letter if sponsors are mentioned, risk_assessment if off-campus).`,
    `Rules: never invent dates, deadlines or money amounts yourself; they come from the tools. If the date is missing, vague or in the past, stop and ask ONE short question instead of planning.`,
    `Venue ids: ${r.venues.map((v) => `${v.id}=${v.en} (cap ${v.capacity})`).join('; ')}.`,
    `When finished, give a short summary (max 6 lines): what you planned, decisions you made and why, blocking issues and what the organiser must do next. Nothing is sent until the organiser approves.`
  ].join('\n');
}

async function runLLM(ctx) {
  const ev = ctx.event;
  const messages = [{ role: 'system', content: systemPrompt(ctx) }, { role: 'user', content: ev.request }];
  const schemas = toolSchemas();
  let finalText = null;
  for (let step = 0; step < MAX_STEPS; step++) {
    const msg = await llm.chat({ messages, tools: schemas });
    messages.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls });
    if (!msg.tool_calls || !msg.tool_calls.length) { finalText = msg.content; break; }
    for (const call of msg.tool_calls) {
      let args = {};
      try { args = call.function.arguments ? JSON.parse(call.function.arguments) : {}; } catch { args = {}; }
      const thought = step === 0 && msg.content ? String(msg.content).slice(0, 300) : null;
      const result = await runTool(call.function.name, args, ctx, 'llm', thought);
      messages.push({ role: 'tool', tool_call_id: call.id, content: shortJSON(result) });
    }
  }
  return finalText;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

async function planEvent(text, { rules = R.loadRules(), lang, today = D.today(), members = [], clubName, forceRuleBased = false } = {}) {
  text = String(text || '').trim().slice(0, 2000);
  const ctxLang = lang || require('./parser').detectLanguage(text);
  const ev = newEvent(text, ctxLang);
  ev.clubName = clubName;
  const ctx = { event: ev, rules, lang: ctxLang, today, members, trace: [], ran: new Set(), decisions: [], useLLM: false };
  const t0 = Date.now();

  if (text.length < 4) {
    return { status: 'needs_input', question: L(ctxLang, 'Tell me about the event in one sentence: what, when, where, how many people and the budget.', '用一句话告诉我活动内容：做什么、什么时候、在哪、多少人、预算多少。'), event: ev, trace: [], mode: 'planner' };
  }

  let mode = 'planner', note = null, result = null, llmText = null;
  if (!forceRuleBased && llm.isConfigured()) {
    mode = 'llm';
    ctx.useLLM = true;
    try {
      llmText = await runLLM(ctx);
    } catch (e) {
      note = `LLM error, switched to the rule-based planner: ${e.message.slice(0, 160)}`;
      mode = 'llm+planner';
      ctx.useLLM = false;
    }
  }

  // Guardrail 1: clarify before planning when the date is unusable.
  if (!ctx.ran.has('parse_request')) {
    if (mode === 'llm') await runTool('parse_request', { text }, ctx, 'guardrail', L(ctxLang, 'Guardrail: the request must be parsed first.', '护栏：必须先解析需求。'));
    else await runTool('parse_request', { text }, ctx, 'planner', L(ctxLang, 'Read the request and pull out date, time, place, headcount and budget.', '读取需求，提取日期、时间、地点、人数和预算。'));
  }
  const q = clarifyQuestion(ev, ctxLang, today);
  if (q) {
    decorate(ev);
    ev.trace = ctx.trace;
    return { status: 'needs_input', question: (mode === 'llm' && llmText && llmText.includes('?')) ? llmText : q, event: ev, trace: ctx.trace, mode, note };
  }

  // Guardrail 2: run every required tool the LLM skipped (or everything in rule-based mode).
  if (mode === 'planner' || mode === 'llm+planner') result = await runRuleBased(ctx);
  else {
    for (const name of REQUIRED) {
      if (!ctx.ran.has(name)) await runTool(name, name === 'draft_document' ? { kind: 'proposal' } : {}, ctx, 'guardrail', L(ctxLang, `Guardrail: "${name}" is required and the model skipped it.`, `护栏：“${name}” 是必需步骤，模型跳过了，已补上。`));
    }
    result = { status: 'planned' };
  }
  if (result.status === 'needs_input') { decorate(ev); ev.trace = ctx.trace; return { ...result, event: ev, trace: ctx.trace, mode, note }; }

  // Guardrail 3: always recompute dates/money/compliance from the rule engine at the end.
  refresh(ctx);
  decorate(ev);
  ev.status = 'pending_approval';
  ev.trace = ctx.trace;
  ev.decisions = ctx.decisions;
  ev.agentMode = mode;
  const message = (mode === 'llm' && llmText) ? llmText : finalMessage(ev, ctx);
  ev.chat = [{ role: 'user', content: text, at: new Date().toISOString() }, { role: 'assistant', content: message, at: new Date().toISOString(), steps: ctx.trace.length }];
  return { status: 'planned', event: ev, trace: ctx.trace, message, mode, note, ms: Date.now() - t0 };
}

/* ---------------- event chat (assistant drawer) ---------------- */

const KIND_WORDS = [
  ['sponsorship_letter', ['sponsor', '赞助']], ['guest_invitation', ['invit', 'speaker', 'guest', '邀请', '嘉宾']], ['venue_booking', ['venue', 'booking', '场地']],
  ['budget_form', ['budget form', '预算表']], ['publicity_post', ['poster', 'post', 'caption', 'publicity', 'instagram', '宣传', '推文', '海报']],
  ['participant_email', ['reminder email', 'participants', 'email', '提醒', '邮件']], ['risk_assessment', ['risk', '风险']], ['volunteer_brief', ['volunteer', '志愿']],
  ['reimbursement_claim', ['claim', 'reimburse', '报销']], ['thank_you', ['thank', '感谢']], ['post_report', ['report', 'summary', '总结', '报告']], ['proposal', ['proposal', '申请']]
];

async function chatRuleBased(ev, message, ctx) {
  const lang = ctx.lang;
  const low = message.toLowerCase();
  const has = (...w) => w.some((x) => low.includes(x));
  const cur = ctx.rules.currency;

  // change date / headcount / budget / venue
  const p = parseRequest(message, { rules: ctx.rules, today: ctx.today });
  const changes = {};
  if (has('move', 'change', 'reschedule', 'postpone', 'instead', '改', '换', '推迟', '调整', '提前') || /^(on|date)\b/.test(low)) {
    if (p.date) changes.date = p.date;
    if (p.startTime) { changes.startTime = p.startTime; changes.endTime = p.endTime; }
    if (p.venueId) changes.venueId = p.venueId;
  }
  if (p.attendees && has('people', 'pax', 'attendee', 'students', 'headcount', '人')) changes.attendees = p.attendees;
  if (p.budget && has('budget', 'rm', '预算')) changes.budget = p.budget;
  if (Object.keys(changes).length) {
    await runTool('set_event_details', changes, ctx, 'planner', L(lang, 'Apply the change you asked for.', '应用你要求的修改。'));
    if (changes.attendees || changes.venueId) await runTool('check_venue', { autoSwitch: !changes.venueId }, ctx, 'planner', L(lang, 'Re-check the venue.', '重新检查场地。'));
    if (changes.attendees || changes.budget) await runTool('estimate_budget', {}, ctx, 'planner', L(lang, 'Re-estimate the budget.', '重新估算预算。'));
    await runTool('build_timeline', {}, ctx, 'planner', L(lang, 'Recompute every deadline.', '重新计算所有截止日。'));
    if (changes.date) await runTool('create_tasks', {}, ctx, 'planner', L(lang, 'Move task due dates.', '同步任务截止日。'));
    if (changes.date) await runTool('assign_tasks', {}, ctx, 'planner', L(lang, 'Keep the assignments balanced.', '保持分工均衡。'));
    const res = await runTool('check_compliance', {}, ctx, 'planner', L(lang, 'Re-check the rules.', '重新检查规则。'));
    const blocks = res.issues.filter((i) => i.severity === 'block');
    return L(lang, `Done: updated ${Object.keys(changes).join(', ')}. Health is now ${res.health}/100.`, `已更新：${Object.keys(changes).join('、')}。健康度现在是 ${res.health}/100。`) + (blocks.length ? '\n⛔ ' + blocks.map((b) => b.message + (b.fix ? ' → ' + b.fix : '')).join('\n⛔ ') : '');
  }

  if (has('draft', 'write', 'letter', 'email', 'poster', 'caption', 'invitation', 'report', 'proposal', '起草', '写', '生成', '文书', '信', '推文', '报告')) {
    const kind = (KIND_WORDS.find(([, ws]) => ws.some((w) => low.includes(w))) || ['proposal'])[0];
    const wantLang = /英文|english/.test(low) ? 'en' : /中文|chinese/.test(low) ? 'zh' : lang;
    const r = await runTool('draft_document', { kind, language: wantLang }, ctx, 'planner', L(lang, `Draft the ${kind.replace(/_/g, ' ')}.`, `起草${kind}。`));
    return L(lang, `Drafted "${r.title}" (${r.words} words). Open the Docs tab to edit it.`, `已起草“${r.title}”（${r.words} 词），到“文书”页查看和修改。`);
  }
  if (has('receipt', 'reimburs', 'claim', '收据', '报销')) {
    const r = tools.lookup_rules.run({ topic: 'receipts' }, ctx);
    return L(lang, `Receipts must show vendor, date and total, be dated between ${r.receipts.earliestDaysBeforeEvent} days before and ${r.receipts.claimWindowDaysAfterEvent} days after the event, and be claimed within ${r.receipts.claimDaysAfter} days. Upload one in the Budget tab and I will check it.`,
      `收据需有商家、日期和金额，日期在活动前 ${r.receipts.earliestDaysBeforeEvent} 天到活动后 ${r.receipts.claimWindowDaysAfterEvent} 天内，并在 ${r.receipts.claimDaysAfter} 天内报销。到“财务”页上传收据，我来核对。`);
  }
  if (has('who', 'assign', 'workload', 'busy', 'overload', '分工', '谁', '负责', '忙')) {
    const r = await runTool('assign_tasks', {}, ctx, 'planner', L(lang, 'Review who does what.', '查看分工。'));
    return r.assignments.join('\n') + (r.overloaded.length ? '\n' + L(lang, `Overloaded: ${r.overloaded.join(', ')}`, `负担过重：${r.overloaded.join('、')}`) : '');
  }
  if (has('budget', 'cost', 'money', 'spend', '预算', '钱', '花')) {
    const bp = ev.budgetPlan || R.estimateBudget(ev, ctx.rules, lang);
    return L(lang, `Budget ${cur} ${R.money(bp.total)}:`, `预算 ${cur} ${R.money(bp.total)}：`) + '\n' + bp.items.map((i) => `• ${i.label}: ${cur} ${R.money(i.amount)}`).join('\n');
  }
  if (has('deadline', 'timeline', 'when', 'due', 'next', 'todo', 'to do', '截止', '时间', '下一步', '待办', '什么时候')) {
    const tl = (ev.timeline || []).filter((m) => m.status !== 'done');
    const next = tl.slice(0, 6).map((m) => `${m.status === 'overdue' ? '🔴' : m.status === 'due_soon' ? '🟠' : '⚪'} ${m.due} ${m.label}`);
    return L(lang, 'Upcoming deadlines:', '接下来的截止日：') + '\n' + next.join('\n');
  }
  if (has('check', 'rule', 'problem', 'issue', 'risk', 'compliance', 'ok?', '合规', '规则', '问题', '检查', '风险')) {
    const r = await runTool('check_compliance', {}, ctx, 'planner', L(lang, 'Run the full rule check.', '运行完整规则检查。'));
    if (!r.issues.length) return L(lang, `All clear, health ${r.health}/100.`, `全部通过，健康度 ${r.health}/100。`);
    return L(lang, `Health ${r.health}/100.`, `健康度 ${r.health}/100。`) + '\n' + r.issues.map((i) => `${i.severity === 'block' ? '⛔' : i.severity === 'warn' ? '⚠️' : 'ℹ️'} ${i.message}${i.fix ? ' → ' + i.fix : ''}`).join('\n');
  }
  if (has('summar', 'wrap', '复盘', '总结')) {
    await runTool('summarize_event', {}, ctx, 'planner', L(lang, 'Write the post-event summary.', '撰写活动总结。'));
    return L(lang, 'Summary written. See the Review tab.', '总结已生成，见“复盘”页。');
  }
  return L(lang,
    'I can: change the date / headcount / budget ("move it to 20 Dec"), draft any document ("write the sponsorship letter in English"), check the rules, explain the budget, show deadlines, rebalance who does what, or write the summary.',
    '我可以：改日期 / 人数 / 预算（“改到12月20日”）、起草文书（“写一封英文赞助信”）、检查规则、说明预算、列出截止日、调整分工、写活动总结。');
}

async function chatAboutEvent(ev, message, { rules = R.loadRules(), lang = 'en', today = D.today(), members = [] } = {}) {
  message = String(message || '').trim().slice(0, 1500);
  const ctx = { event: ev, rules, lang, today, members, trace: [], ran: new Set(), decisions: [], useLLM: llm.isConfigured() };
  let reply, mode = 'planner', note = null;
  if (llm.isConfigured()) {
    mode = 'llm';
    try {
      const history = (ev.chat || []).slice(-8).map((m) => ({ role: m.role, content: m.content }));
      const sys = systemPrompt(ctx) + `\n\nYou are now helping with an existing event. Current plan: ${shortJSON({ ...summarizeEvent(ev, rules, lang), status: ev.status, health: ev.health && ev.health.score, budgetTotal: ev.budgetPlan && ev.budgetPlan.total, openTasks: (ev.tasks || []).filter((x) => x.status !== 'done').length }, 1200)}\nUse tools to change or check anything; after changing date, headcount, venue or budget always run build_timeline and check_compliance. Keep answers short.`;
      const messages = [{ role: 'system', content: sys }, ...history, { role: 'user', content: message }];
      const schemas = toolSchemas(Object.keys(tools).filter((n) => n !== 'parse_request'));
      for (let step = 0; step < 8; step++) {
        const msg = await llm.chat({ messages, tools: schemas });
        messages.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls });
        if (!msg.tool_calls || !msg.tool_calls.length) { reply = msg.content; break; }
        for (const call of msg.tool_calls) {
          let args = {};
          try { args = JSON.parse(call.function.arguments || '{}'); } catch {}
          const result = await runTool(call.function.name, args, ctx, 'llm');
          messages.push({ role: 'tool', tool_call_id: call.id, content: shortJSON(result) });
        }
      }
      if (!reply) reply = L(lang, 'Done.', '已完成。');
    } catch (e) {
      mode = 'llm+planner';
      note = `LLM error, used the rule-based assistant: ${e.message.slice(0, 120)}`;
      ctx.useLLM = false;
      reply = await chatRuleBased(ev, message, ctx);
    }
  } else {
    reply = await chatRuleBased(ev, message, ctx);
  }
  refresh(ctx);
  ev.trace = [...(ev.trace || []), ...ctx.trace.map((s, k) => ({ ...s, i: (ev.trace || []).length + k + 1, chat: true }))];
  ev.chat = [...(ev.chat || []), { role: 'user', content: message, at: new Date().toISOString() }, { role: 'assistant', content: reply, at: new Date().toISOString(), steps: ctx.trace.length }];
  return { reply, steps: ctx.trace, mode, note };
}

/* ---------------- receipt reading ---------------- */

const CAT_WORDS = [
  ['food', ['food', 'restaurant', 'cafe', 'kopi', 'nasi', 'mee', 'pizza', 'chicken', 'snack', 'drink', 'tea', 'coffee', 'bakery', 'catering', 'mooncake', 'water', '餐', '饭', '面', '茶', '咖啡', '月饼', '饮料', '零食']],
  ['publicity', ['print', 'poster', 'banner', 'bunting', 'flyer', 'sticker', '印', '海报', '横幅']],
  ['transport', ['grab', 'taxi', 'bus', 'van', 'transport', 'petrol', 'toll', '车', '交通', '油']],
  ['prizes', ['prize', 'trophy', 'medal', 'hamper', 'voucher', 'gift', '奖', '礼品']],
  ['equipment', ['rental', 'sound', 'speaker', 'projector', 'mic', 'light', '租', '音响', '设备']],
  ['venue', ['venue', 'hall rental', 'court booking', '场地']]
];

function guessCategory(text) {
  const low = String(text || '').toLowerCase();
  for (const [cat, ws] of CAT_WORDS) if (ws.some((w) => low.includes(w))) return cat;
  return 'materials';
}

function parseReceiptText(text, todayStr = D.today()) {
  const linesArr = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = { vendor: null, date: null, total: null, items: [], category: null };
  if (!linesArr.length) return out;
  out.vendor = linesArr.find((l) => /[A-Za-z一-鿿]{3,}/.test(l) && !/receipt|invoice|tax|收据|发票/i.test(l)) || linesArr[0];
  const joined = linesArr.join('\n');
  let m;
  if ((m = joined.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) out.date = D.makeDate(+m[1], +m[2], +m[3]);
  else if ((m = joined.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/))) out.date = D.makeDate(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  else if ((m = joined.toLowerCase().match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(20\d{2})/))) {
    const mm = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }[m[2]];
    out.date = D.makeDate(+m[3], mm, +m[1]);
  }
  const amt = (l) => { const x = l.match(/(?:rm\s*)?(\d{1,6}(?:,\d{3})*\.\d{2}|\d{1,6})\s*$/i); return x ? Number(x[1].replace(/,/g, '')) : null; };
  const skip = /total|subtotal|sub-total|tax|sst|gst|service|rounding|cash|change|tender|balance|paid|card|visa|合计|总计|小计|找零|现金|税/i;
  for (const l of linesArr) {
    if (/^(grand\s+)?total|^nett?\s+total|^amount\s+due|^合计|^总计|^应付/i.test(l) || /\btotal\b/i.test(l) && !/sub/i.test(l)) {
      const a = amt(l); if (a !== null) out.total = a;
    }
  }
  for (const l of linesArr) {
    if (skip.test(l) || l === out.vendor) continue;
    if (/\d{1,2}[/:.-]\d{1,2}/.test(l) && !/[a-z一-鿿]{3,}.*\d+\.\d{2}\s*$/i.test(l)) continue;
    const a = amt(l);
    const name = l.replace(/(?:rm\s*)?(\d{1,6}(?:,\d{3})*\.\d{2}|\d{1,6})\s*$/i, '').replace(/\s+x?\d+\s*$/i, '').trim();
    if (a !== null && name.length >= 2 && /[a-z一-鿿]/i.test(name) && /\.\d{2}\s*$/.test(l)) out.items.push({ name, amount: a });
  }
  if (out.total === null && out.items.length) out.total = Math.round(out.items.reduce((s, i) => s + i.amount, 0) * 100) / 100;
  out.category = guessCategory(joined);
  return out;
}

async function readReceipt({ imageDataUrl, text } = {}, { today = D.today() } = {}) {
  if (imageDataUrl && llm.isConfigured()) {
    try {
      const obj = await llm.chatJSON({
        vision: true,
        messages: [
          { role: 'system', content: 'You read shop receipts. Return JSON only: {"vendor": string|null, "date": "YYYY-MM-DD"|null, "total": number|null, "items": [{"name": string, "amount": number}], "category": one of venue|food|publicity|materials|prizes|transport|speaker|equipment|insurance|other}. Use null for anything you cannot read. Do not guess.' },
          { role: 'user', content: [{ type: 'text', text: 'Read this receipt.' }, { type: 'image_url', image_url: { url: imageDataUrl } }] }
        ],
        maxTokens: 800
      });
      const out = {
        vendor: typeof obj.vendor === 'string' ? obj.vendor.slice(0, 80) : null,
        date: D.isValidDate(obj.date) ? obj.date : null,
        total: typeof obj.total === 'number' && obj.total >= 0 ? Math.round(obj.total * 100) / 100 : null,
        items: Array.isArray(obj.items) ? obj.items.filter((i) => i && typeof i.name === 'string' && typeof i.amount === 'number').slice(0, 40) : [],
        category: typeof obj.category === 'string' ? obj.category : guessCategory(obj.vendor)
      };
      return { fields: out, source: 'llm-vision' };
    } catch (e) {
      return { fields: { vendor: null, date: null, total: null, items: [], category: 'materials' }, source: 'manual', note: `Could not read the image: ${e.message.slice(0, 120)}. Please type the fields.` };
    }
  }
  if (text) return { fields: parseReceiptText(text, today), source: 'text-parser' };
  return { fields: { vendor: null, date: null, total: null, items: [], category: 'materials' }, source: 'manual', note: imageDataUrl ? 'No vision model configured: please type the receipt fields (or paste the receipt text).' : null };
}

module.exports = { planEvent, chatAboutEvent, readReceipt, parseReceiptText, guessCategory, MAX_STEPS, REQUIRED };
