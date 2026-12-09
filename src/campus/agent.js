'use strict';
const ZHT = require('../../public/content-zh.js');
const zt = (s) => ZHT[s] || s; // Chinese display text for the demo dataset
// Campus Concierge: one chat box over the whole campus graph.
//  - LLM mode: the model chooses tools (OpenAI-style function calling) and writes the reply.
//  - Planner mode: a deterministic intent router picks the same tools (no API key needed, or the LLM failed).
//  - Guardrail: if the model answers without calling the tool the router expects, the tool runs anyway,
//    so the UI cards always come from real data, never from model memory.

const llm = require('../llm');
const D = require('../dates');
const E = require('./engine');
const { LABEL, tokens, hasWord } = require('./taxonomy');

const MAX_STEPS = 6;
const byId = (a, id) => a.find((x) => x.id === id);

function resolveClub(text, data) {
  if (!text) return null;
  const s = String(text).toLowerCase();
  const exact = data.clubs.find((c) => c.id === s || c.short.toLowerCase() === s || c.name.toLowerCase() === s || c.zh === text);
  if (exact) return exact;
  return data.clubs.find((c) => (c.zh && text.includes(c.zh)) || hasWord(s, c.name.toLowerCase()) || (c.short.length > 2 && hasWord(s, c.short.toLowerCase())))
    || data.clubs.find((c) => { const k = c.name.toLowerCase().replace(/&|society|club/g, ' ').trim().split(/\s+/)[0]; return k.length > 3 && hasWord(s, k); })
    || data.clubs.find((c) => c.zh && c.zh.length >= 3 && text.includes(c.zh.slice(0, 2)));
}
const resolveClubs = (text, data) => {
  const out = [];
  for (const c of data.clubs) if ((c.zh && String(text).includes(c.zh.slice(0, 2))) || hasWord(String(text).toLowerCase(), c.short.toLowerCase()) || hasWord(String(text).toLowerCase(), c.name.toLowerCase().split(' ')[0])) out.push(c);
  return out;
};

/* ------------------------------------------------------------------ */
/* Tools                                                               */
/* ------------------------------------------------------------------ */

const TOOLS = {
  find_opportunities: {
    description: 'Match the current student to events, opportunities, club roles and project slots. Combines their saved profile with anything they just said about themselves.',
    parameters: { about_me: { type: 'string', description: 'What the student said about their major, skills, goals or availability, verbatim' } },
    run(a, ctx) {
      const me = byId(ctx.data.students, ctx.persona.studentId);
      const said = E.profileFromText(a.about_me || '');
      const prof = E.mergeProfiles(me ? E.profileOfStudent(me) : null, said.empty ? null : said) || said;
      const items = E.matchProfile(prof, ctx.data, { today: ctx.today });
      return { card: 'matches', profile: prof, items };
    }
  },
  search_events: {
    description: 'Search upcoming campus events by keyword, category and time window.',
    parameters: { query: { type: 'string' }, category: { type: 'string', enum: ['workshop', 'talk', 'competition', 'sports', 'performance', 'social', 'career', 'volunteer', 'culture'] }, days: { type: 'number', description: 'How many days ahead, default 30' } },
    run(a, ctx) {
      const q = tokens(a.query || '');
      const until = D.addDays(ctx.today, a.days || 30);
      const evs = ctx.data.events.filter((e) => e.date >= ctx.today && e.date <= until && (!a.category || e.category === a.category))
        .map((e) => ({ e, s: q.length ? q.filter((t) => tokens(`${e.title} ${e.description} ${e.tags.join(' ')} ${(LABEL.zh && e.tags.map((t) => LABEL.zh[t]).join(''))}`).includes(t)).length : 1 }))
        .filter((x) => x.s > 0).sort((x, y) => y.s - x.s || x.e.date.localeCompare(y.e.date)).slice(0, 8).map((x) => x.e.id);
      return { card: 'events', ids: evs };
    }
  },
  club_wiki: {
    description: 'Everything about one club: intro, structure, recruitment window and roles, time commitment, reviews by past members, Q&A and interview tips.',
    parameters: { club: { type: 'string', description: 'Club name or short name' } }, required: ['club'],
    run(a, ctx) { const c = resolveClub(a.club, ctx.data); return c ? { card: 'club', id: c.id } : { error: 'club_not_found' }; }
  },
  compare_clubs: {
    description: 'Compare 2-4 clubs side by side: weekly hours, fee, peak season, rating, workload, recruitment status, fit with the student.',
    parameters: { clubs: { type: 'array', items: { type: 'string' } } }, required: ['clubs'],
    run(a, ctx) {
      const ids = [...new Set((a.clubs || []).map((n) => (resolveClub(n, ctx.data) || {}).id).filter(Boolean))];
      if (ids.length < 2) return { error: 'need_two_clubs' };
      const me = byId(ctx.data.students, ctx.persona.studentId);
      return { card: 'compare', ...E.compareClubs(ids, ctx.data, { profile: me ? E.profileOfStudent(me) : null, today: ctx.today }) };
    }
  },
  ask_club_memory: {
    description: "Search the club archive (past reports, sponsor notes, vendors, lessons learned, handover notes) and answer from it with citations.",
    parameters: { question: { type: 'string' }, club: { type: 'string', description: 'Optional: limit to one club' } }, required: ['question'],
    run(a, ctx) {
      let c = a.club ? resolveClub(a.club, ctx.data) : null;
      if (!c && /\b(we|our|us)\b|我们/i.test(a.question)) c = byId(ctx.data.clubs, ctx.persona.clubId);
      const r = E.answerFromArchive(a.question, ctx.data, { clubId: c ? c.id : null, lang: ctx.lang });
      return { card: 'memory', ...r };
    }
  },
  find_talent: {
    description: 'For a club organiser: find students with the skills needed (photographers, MCs, designers, coders...) and other clubs that offer that help.',
    parameters: { need: { type: 'string', description: 'The need, verbatim, e.g. "2 photographers and an MC this Saturday"' } }, required: ['need'],
    run(a, ctx) { return { card: 'talent', ...E.findTalent(a.need, ctx.data, ctx.rules, { today: ctx.today, clubId: ctx.persona.clubId }) }; }
  },
  match_resources: {
    description: "For a club organiser: match the club's needs (sponsors, equipment, venues, people) with what other clubs offer, including two-way swaps.",
    parameters: { club: { type: 'string', description: "Optional, defaults to the organiser's club" } },
    run(a, ctx) { const c = (a.club && resolveClub(a.club, ctx.data)) || byId(ctx.data.clubs, ctx.persona.clubId); return { card: 'resources', clubId: c.id, ...E.matchResources(c.id, ctx.data) }; }
  },
  demand_signals: {
    description: 'Group what students have asked for ("I wish there was...") into demand clusters, with clubs that could respond.',
    parameters: {},
    run(a, ctx) { return { card: 'wishes', clusters: E.clusterWishes(ctx.data, { today: ctx.today }) }; }
  },
  build_cv: {
    description: "Turn the student's recorded campus experience into CV / application bullets. Uses only recorded facts.",
    parameters: {},
    run(a, ctx) { return { card: 'cv', ...E.cvFor(ctx.persona.studentId, ctx.data, { lang: ctx.lang }) }; }
  },
  my_deadlines: {
    description: "The student's upcoming deadlines: event registrations, application stages, saved opportunities.",
    parameters: {},
    run(a, ctx) { return { card: 'deadlines', items: E.deadlinesFor(ctx.persona.studentId, ctx.data, { today: ctx.today }) }; }
  },
  extract_event: {
    description: 'Turn pasted poster or promo text into a structured event draft and check for duplicates.',
    parameters: { text: { type: 'string' } }, required: ['text'],
    run(a, ctx) { return { card: 'extract', ...E.extractEvent(a.text, ctx.data, ctx.rules, { today: ctx.today }) }; }
  },
  handover_pack: {
    description: "Compile a club's handover pack for the next committee from its archive, offers, needs and open collaborations.",
    parameters: { club: { type: 'string' } },
    run(a, ctx) { const c = (a.club && resolveClub(a.club, ctx.data)) || byId(ctx.data.clubs, ctx.persona.clubId); return { card: 'handover', ...E.handover(c.id, ctx.data, { today: ctx.today, lang: ctx.lang }) }; }
  }
};

const schemas = Object.entries(TOOLS).map(([name, t]) => ({ type: 'function', function: { name, description: t.description, parameters: { type: 'object', properties: t.parameters, required: t.required || [] } } }));

/* ------------------------------------------------------------------ */
/* Rule-based intent router                                            */
/* ------------------------------------------------------------------ */

const INTENTS = [
  ['extract_event', (m) => m.length > 120 && /(date|venue|register|日期|地点|报名)/i.test(m) && /\n/.test(m), (m) => ({ text: m })],
  ['find_talent', /(need|looking for|find|recruit|缺|需要|找).{0,30}(photograph|camera|mc\b|emcee|host|designer|coder|developer|video|editor|writer|volunteers?|摄影|主持|设计|剪辑|程序|写手)/i, (m) => ({ need: m })],
  ['compare_clubs', /(compare|vs\.?|versus|difference between|which is better|对比|比较|区别|哪个好)/i, (m, d) => ({ clubs: resolveClubs(m, d).map((c) => c.id) })],
  ['handover_pack', /(handover|hand over|next committee|交接|传承|换届)/i, (m, d) => ({ club: (resolveClub(m, d) || {}).id })],
  ['ask_club_memory', /(last year|past|previous|before|history|archive|lesson|how did we|how do we|vendor|supplier|sponsor|往届|去年|以前|经验|教训|供应商|赞助)/i, (m, d) => ({ question: m, club: (resolveClub(m, d) || {}).id })],
  ['match_resources', /(resource|equipment|borrow|lend|swap|partner|collaborat|venue|资源|设备|借|合作|场地)/i, (m, d) => ({ club: (resolveClub(m, d) || {}).id })],
  ['demand_signals', /(wish|demand|what do students want|students want|request|需求|愿望|学生想要)/i, () => ({})],
  ['build_cv', /(\bcv\b|resume|résumé|personal statement|master|application material|简历|个人陈述|申请材料|研究生)/i, () => ({})],
  ['my_deadlines', /(deadline|\bdue\b|remind|my schedule|截止|提醒|我的日程)/i, () => ({})],
  ['club_wiki', (m, d) => !!resolveClub(m, d) && /(tell me|about|what is|join|recruit|interview|review|how much time|介绍|怎么样|招新|面试|评价|加入)/i.test(m), (m, d) => ({ club: resolveClub(m, d).id })],
  ['search_events', /(event|events|happening|this weekend|workshop|talk|activity|activities|活动|讲座|周末)/i, (m) => ({ query: m.replace(/\b(any|what|what's|events?|happening|are|is|there|on|this|next|weekend|week|month|activities|coming up)\b|有什么|有哪些|活动|推荐|这个|这|本|下|周末|周|月|吗|呢|[?？]/gi, ' ').trim(), days: /weekend|周末|this week|这周|本周/i.test(m) ? 7 : 30 })],
  ['find_opportunities', () => true, (m) => ({ about_me: m })]
];

function route(message, data) {
  for (const [tool, test, args] of INTENTS) {
    const ok = typeof test === 'function' ? test(message, data) : test.test(message);
    if (ok) {
      const a = args(message, data);
      if (tool === 'compare_clubs' && (!a.clubs || a.clubs.length < 2)) continue;
      return { tool, args: a };
    }
  }
}

/* ------------------------------------------------------------------ */
/* Replies                                                             */
/* ------------------------------------------------------------------ */

function reasonText(r, lang, data) {
  const L = LABEL[lang];
  const zh = lang === 'zh';
  switch (r.k) {
    case 'goal': return zh ? `符合你的目标：${L[r.tag]}` : `fits your goal: ${L[r.tag].toLowerCase()}`;
    case 'skill': return zh ? `用得上你的技能：${L[r.tag]}` : `uses your skill: ${L[r.tag].toLowerCase()}`;
    case 'interest': return zh ? `你感兴趣：${L[r.tag]}` : `you like ${L[r.tag].toLowerCase()}`;
    case 'programme': return zh ? '和你的专业相关' : 'relevant to your programme';
    case 'friends': return zh ? `${r.ids.length} 位朋友感兴趣` : `${r.ids.length} friend${r.ids.length > 1 ? 's' : ''} interested`;
    case 'closing': return zh ? `${r.days} 天内截止` : `closes in ${r.days} day${r.days === 1 ? '' : 's'}`;
    case 'fits_time': return zh ? '时间适合你' : 'fits your free time';
    case 'clash': return zh ? '可能和你的时间冲突' : 'may clash with your schedule';
    case 'kind': return zh ? '是你在找的类型' : 'the kind you asked for';
    case 'full': return zh ? '已满' : 'full';
    default: return '';
  }
}

function plannerReply(tool, result, ctx) {
  const zh = ctx.lang === 'zh';
  const d = ctx.data;
  if (result.error === 'club_not_found') return zh ? '没有找到这个社团。可以换个名字试试，或在「社团」页浏览。' : "I couldn't find that club. Try another name, or browse the Clubs page.";
  if (result.error === 'need_two_clubs') return zh ? '请告诉我至少两个社团的名字来对比。' : 'Name at least two clubs to compare.';
  switch (tool) {
    case 'find_opportunities': {
      const it = result.items;
      if (!it.length) return zh ? '暂时没有很匹配的机会。多告诉我一些你的专业、技能或目标？' : 'Nothing strong yet. Tell me more about your major, skills or goals?';
      const p = result.profile;
      const head = zh
        ? `根据你的${p.programme ? '专业、' : ''}技能和目标，我找到 ${it.length} 个机会：`
        : `Based on your ${p.programme ? 'programme, ' : ''}skills and goals, here are ${it.length} matches:`;
      const lines = it.slice(0, 5).map((x) => `• ${zh ? zt(x.title) : x.title} — ${x.reasons.filter((r) => !['clash', 'full'].includes(r.k)).slice(0, 2).map((r) => reasonText(r, ctx.lang, d)).join(zh ? '，' : ', ')}`);
      return [head, ...lines].join('\n');
    }
    case 'search_events': {
      const evs = result.ids.map((id) => byId(d.events, id));
      if (!evs.length) return zh ? '这段时间没有找到相关活动。' : 'No matching events in that window.';
      return [zh ? `找到 ${evs.length} 个活动：` : `${evs.length} event${evs.length > 1 ? 's' : ''} coming up:`, ...evs.slice(0, 5).map((e) => `• ${e.date} ${e.start} · ${zh ? zt(e.title) : e.title}`)].join('\n');
    }
    case 'club_wiki': {
      const c = byId(d.clubs, result.id);
      const r = c.recruitment;
      const rec = r.open && r.to >= ctx.today ? (zh ? `正在招新，截止 ${r.to}` : `recruiting until ${r.to}`) : (zh ? `下次招新 ${r.from}` : `next intake ${r.from}`);
      return zh ? `${c.zh}（${c.name}）：${c.intro}\n每周约 ${c.commitment.hoursPerWeek} 小时，${rec}。下面是往届成员评价和面试经验。` : `${c.name}: ${c.intro}\nAbout ${c.commitment.hoursPerWeek} h/week, ${rec}. Reviews from past members and interview tips below.`;
    }
    case 'compare_clubs': {
      const name = (id) => { const c = byId(d.clubs, id); return zh ? c.zh : c.name; };
      const v = Object.fromEntries(result.verdict.map((x) => [x.k, x]));
      const parts = [];
      if (v.best_fit) parts.push(zh ? `最适合你：${name(v.best_fit.id)}` : `Best fit for you: ${name(v.best_fit.id)}`);
      if (v.lightest) parts.push(zh ? `时间投入最少：${name(v.lightest.id)}（${v.lightest.v} 小时/周）` : `Lightest load: ${name(v.lightest.id)} (${v.lightest.v} h/week)`);
      if (v.best_rated) parts.push(zh ? `评价最高：${name(v.best_rated.id)}（${v.best_rated.v}/5）` : `Best rated: ${name(v.best_rated.id)} (${v.best_rated.v}/5)`);
      if (v.recruiting_now) parts.push(zh ? `正在招新：${v.recruiting_now.ids.map(name).join('、')}` : `Recruiting now: ${v.recruiting_now.ids.map(name).join(', ')}`);
      return parts.join('\n');
    }
    case 'ask_club_memory': return result.answer;
    case 'find_talent': {
      if (!result.roles.length) return zh ? '没看出你需要哪类人。比如：「周六需要 2 个摄影和 1 个主持」。' : 'Which skills do you need? e.g. "2 photographers and an MC on Saturday".';
      return [zh ? '找到这些人选（已考虑技能、经验、评分和时间）：' : 'Candidates, ranked by skill, past work, rating and availability:',
        ...result.roles.map((r) => `• ${LABEL[ctx.lang][r.tag]} ×${r.count}: ${r.candidates.slice(0, r.count + 1).map((c) => c.name).join(', ')}${r.clubs.length ? (zh ? `；也可找 ${r.clubs[0].name}` : `; or ask ${r.clubs[0].name}`) : ''}`)].join('\n');
    }
    case 'match_resources': {
      const n = result.forNeeds.filter((x) => x.matches.length);
      if (!n.length) return zh ? '暂时没有其他社团能提供你需要的资源。' : 'No other club offers what you need right now.';
      return [zh ? '其他社团可以提供：' : 'Other clubs can help with:', ...n.map((x) => `• ${zh ? zt(x.need.title) : x.need.title} → ${x.matches[0].name}: ${zh ? zt(x.matches[0].offer) : x.matches[0].offer}${x.matches[0].swap ? (zh ? '（可互换）' : ' (two-way swap possible)') : ''}`)].join('\n');
    }
    case 'demand_signals': {
      const top = result.clusters.filter((c) => c.tag).slice(0, 4);
      return [zh ? '学生最想要的：' : 'What students are asking for:', ...top.map((c) => `• ${LABEL[ctx.lang][c.tag]} — ${c.count} ${zh ? '人' : 'students'}${c.responders[0] ? (zh ? `，可由 ${c.responders[0].name} 回应` : `, ${c.responders[0].name} could respond`) : ''}`)].join('\n');
    }
    case 'build_cv': return zh ? `根据你记录的 ${result.bullets.length} 条经历生成了简历要点，只使用平台上已记录的事实：` : `Drafted ${result.bullets.length} CV bullets using only facts recorded on the platform:`;
    case 'my_deadlines': {
      if (!result.items.length) return zh ? '接下来三周没有截止事项。' : 'Nothing due in the next three weeks.';
      return [zh ? '接下来要注意：' : 'Coming up for you:', ...result.items.slice(0, 6).map((x) => `• ${x.date} · ${zh ? zt(x.title) : x.title}${x.next ? ' – ' + (zh ? zt(x.next) : x.next) : ''}`)].join('\n');
    }
    case 'extract_event': {
      const dr = result.draft;
      const miss = result.missing.length ? (zh ? `\n缺少：${result.missing.join(', ')}` : `\nMissing: ${result.missing.join(', ')}`) : '';
      const dup = result.duplicates.length ? (zh ? `\n可能重复：${result.duplicates[0].title}` : `\nPossible duplicate: ${result.duplicates[0].title}`) : '';
      return (zh ? `已从海报提取：${dr.title}，${dr.date || '?'} ${dr.start || ''}，${dr.venue || '?'}` : `Extracted: ${dr.title}, ${dr.date || '?'} ${dr.start || ''}, ${dr.venue || '?'}`) + miss + dup;
    }
    case 'handover_pack': return zh ? `已整理交接手册：${result.counts.reports} 份活动报告、${result.counts.lessons} 条教训、${result.counts.sponsors} 条赞助经验。` : `Handover pack ready: ${result.counts.reports} event reports, ${result.counts.lessons} lessons, ${result.counts.sponsors} sponsor notes.`;
    default: return '';
  }
}

/* ------------------------------------------------------------------ */
/* Main entry                                                          */
/* ------------------------------------------------------------------ */

function compact(result) {
  const s = JSON.stringify(result, (k, v) => (k === 'body' && typeof v === 'string' ? v.slice(0, 1200) : v));
  return s.length > 3500 ? s.slice(0, 3500) + '…' : s;
}

function runTool(name, args, ctx, by, trace) {
  const t0 = Date.now();
  let result;
  try { result = TOOLS[name] ? TOOLS[name].run(args || {}, ctx) : { error: 'unknown_tool' }; } catch (e) { result = { error: e.message }; }
  trace.push({ tool: name, args, by, ms: Date.now() - t0, ok: !result.error });
  return result;
}

async function ask(message, { data, rules, today, lang = 'en', persona, history = [], forceRuleBased = false, uiLang = lang } = {}) {
  const t0 = Date.now();
  const ctx = { data, rules, today, lang, persona };
  const trace = [];
  const cards = [];
  const expected = route(message, data);
  const useLLM = !forceRuleBased && llm.isConfigured();
  let reply = null, mode = 'planner', note = null;

  if (useLLM) {
    try {
      const me = byId(data.students, persona.studentId);
      const club = byId(data.clubs, persona.clubId);
      const sys = [
        'You are Campus Concierge, an assistant on a university campus platform that connects students with clubs, events, opportunities, people and club knowledge.',
        `Today is ${today}. Reply in ${{ zh: 'Simplified Chinese', ms: 'Bahasa Melayu', ru: 'Russian' }[uiLang] || (lang === 'zh' ? 'Simplified Chinese' : 'English')}, in at most 6 short lines.`,
        `Current student: ${me ? `${me.name}, ${me.programme} year ${me.year}` : 'unknown'}. Current club (when they act as an organiser): ${club ? club.name : 'none'}.`,
        'Always call a tool to get facts; never invent events, people, dates or numbers. The UI shows the tool results as cards, so summarise and explain WHY things match rather than listing every field.',
        'All data on this demo platform is fictional.'
      ].join('\n');
      const messages = [{ role: 'system', content: sys }, ...history.slice(-6).map((h) => ({ role: h.role, content: String(h.content).slice(0, 800) })), { role: 'user', content: message }];
      for (let step = 0; step < MAX_STEPS; step++) {
        const msg = await llm.chat({ messages, tools: schemas, temperature: 0.3, maxTokens: 900 });
        messages.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls });
        if (!msg.tool_calls || !msg.tool_calls.length) { reply = msg.content; break; }
        for (const call of msg.tool_calls) {
          let args = {};
          try { args = JSON.parse(call.function.arguments || '{}'); } catch {}
          const result = runTool(call.function.name, args, ctx, 'llm', trace);
          if (result.card) cards.push({ tool: call.function.name, ...result });
          messages.push({ role: 'tool', tool_call_id: call.id, content: compact(result) });
        }
      }
      mode = 'llm';
      // guardrail: the router expected a data tool the model skipped -> run it so the answer is grounded
      if (expected && !trace.some((t) => t.ok)) {
        const result = runTool(expected.tool, expected.args, ctx, 'guardrail', trace);
        if (result.card) cards.push({ tool: expected.tool, ...result });
        mode = 'llm+planner';
        if (!reply) reply = plannerReply(expected.tool, result, ctx);
      }
      if (!reply && cards.length) reply = plannerReply(cards[cards.length - 1].tool, cards[cards.length - 1], ctx);
    } catch (e) {
      note = `LLM unavailable (${e.message.slice(0, 80)}), used the rule-based planner.`;
      trace.length = 0; cards.length = 0; reply = null; mode = 'planner';
    }
  }

  if (mode === 'planner') {
    const r = expected || { tool: 'find_opportunities', args: { about_me: message } };
    const result = runTool(r.tool, r.args, ctx, 'planner', trace);
    if (result.card) cards.push({ tool: r.tool, ...result });
    reply = plannerReply(r.tool, result, ctx);
  }
  return { reply: reply || '', cards, trace, mode, note, ms: Date.now() - t0 };
}

module.exports = { ask, route, TOOLS, schemas, resolveClub, reasonText, plannerReply, MAX_STEPS };
