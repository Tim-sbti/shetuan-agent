'use strict';
// Document drafting: deterministic bilingual templates, optionally rewritten by the LLM.
// The LLM draft is checked: every money amount and date it mentions must come from the plan,
// otherwise the agent falls back to the template and says why.

const R = require('./rules');
const llm = require('./llm');

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WD_ZH = ['日', '一', '二', '三', '四', '五', '六'];

function fmtDate(s, lang) {
  if (!s) return lang === 'zh' ? '（日期待定）' : '(date TBC)';
  const [y, m, d] = s.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return lang === 'zh' ? `${y}年${m}月${d}日（周${WD_ZH[wd]}）` : `${WD_EN[wd]}, ${d} ${MONTHS_EN[m - 1]} ${y}`;
}

function facts(ev, rules, lang, members = []) {
  const cur = rules.currency;
  const lead = members.find((m) => m.role === 'lead') || members[0] || { name: lang === 'zh' ? '负责人' : 'Event Lead' };
  const treasurer = members.find((m) => m.role === 'treasurer') || lead;
  const venue = ev.offCampus ? (lang === 'zh' ? '校外地点（待定）' : 'Off-campus location (TBC)') : R.venueName(rules, ev.venueId, lang) || (lang === 'zh' ? '场地待定' : 'Venue TBC');
  const bp = ev.budgetPlan || { items: [], total: 0 };
  const ms = Object.fromEntries((ev.timeline || []).map((m) => [m.id, m.due]));
  const time = ev.startTime ? `${ev.startTime}${ev.endTime ? '–' + ev.endTime : ''}` : (lang === 'zh' ? '时间待定' : 'time TBC');
  const fb = ev.feedback || [];
  const avg = fb.length ? Math.round((fb.reduce((s, f) => s + (f.rating || 0), 0) / fb.length) * 10) / 10 : null;
  const checkedIn = (ev.registrations || []).filter((r) => r.checkedIn).length;
  const registered = (ev.registrations || []).filter((r) => r.status !== 'waitlist').length;
  const spent = (ev.receipts || []).filter((r) => r.verdict !== 'reject').reduce((s, r) => s + (Number(r.total) || 0), 0);
  return {
    club: ev.clubName || (lang === 'zh' ? '本社团' : 'our club'), title: ev.title, date: fmtDate(ev.date, lang), rawDate: ev.date, time, venue,
    attendees: ev.attendees || 50, cur, total: R.money(bp.total), items: bp.items, lead: lead.name, treasurer: treasurer.name, ms,
    capacity: (ev.registration && ev.registration.capacity) || ev.attendees || 50, description: ev.description || '',
    registered, checkedIn, avg, fbCount: fb.length, comments: fb.map((f) => f.comment).filter(Boolean).slice(0, 5), spent: R.money(spent),
    tasksDone: (ev.tasks || []).filter((x) => x.status === 'done').length, tasksAll: (ev.tasks || []).length
  };
}

const lines = (arr) => arr.filter((x) => x !== null && x !== undefined && x !== false).join('\n');
const budgetLines = (f) => f.items.map((i) => `- ${i.label}: ${f.cur} ${R.money(i.amount)}`).join('\n');

const T = {
  proposal: {
    en: (f) => ({ title: `Event Proposal – ${f.title}`, body: lines([
      `EVENT PROPOSAL`, ``, `Organiser: ${f.club}`, `Event: ${f.title}`, `Date & time: ${f.date}, ${f.time}`, `Venue: ${f.venue}`, `Expected participants: ${f.attendees}`, ``,
      `1. Objectives`, f.description || `To give members a hands-on, well-organised ${f.title} that builds skills and community.`, ``,
      `2. Programme`, `- Registration and welcome`, `- Main activity`, `- Q&A / sharing`, `- Closing and photo`, ``,
      `3. Budget (total ${f.cur} ${f.total})`, budgetLines(f), ``,
      `4. Key dates`, ...Object.entries(f.ms).map(([k, v]) => `- ${k}: ${v}`), ``,
      `5. Safety`, `First-aid kit on site, emergency contacts listed in the run-sheet, venue left clean after the event.`, ``,
      `Person in charge: ${f.lead}`
    ]) }),
    zh: (f) => ({ title: `活动申请书 – ${f.title}`, body: lines([
      `活动申请书`, ``, `主办：${f.club}`, `活动名称：${f.title}`, `日期时间：${f.date} ${f.time}`, `地点：${f.venue}`, `预计人数：${f.attendees} 人`, ``,
      `一、活动目的`, f.description || `为成员举办一场组织有序、有收获的${f.title}，提升技能、增进交流。`, ``,
      `二、活动流程`, `- 签到与开场`, `- 主体环节`, `- 问答 / 分享`, `- 总结合影`, ``,
      `三、预算（合计 ${f.cur} ${f.total}）`, budgetLines(f), ``,
      `四、关键时间节点`, ...Object.entries(f.ms).map(([k, v]) => `- ${k}：${v}`), ``,
      `五、安全保障`, `现场配备急救包，流程表列明紧急联系人，活动结束后恢复场地整洁。`, ``,
      `负责人：${f.lead}`
    ]) })
  },
  venue_booking: {
    en: (f) => ({ title: `Venue Booking Request – ${f.venue}`, body: lines([`Dear Facilities Office,`, ``, `${f.club} would like to book ${f.venue} for "${f.title}" on ${f.date}, ${f.time}, for about ${f.attendees} participants.`, `We will need a projector, microphone and tables for registration, and set-up access 1 hour before.`, ``, `Thank you,`, f.lead]) }),
    zh: (f) => ({ title: `场地预订申请 – ${f.venue}`, body: lines([`尊敬的场地管理处：`, ``, `${f.club}希望于 ${f.date} ${f.time} 预订 ${f.venue}，举办“${f.title}”，预计 ${f.attendees} 人参加。`, `需要投影仪、麦克风和签到桌，并希望提前 1 小时进场布置。`, ``, `谢谢！`, f.lead]) })
  },
  budget_form: {
    en: (f) => ({ title: `Budget Form – ${f.title}`, body: lines([`BUDGET FORM`, `Event: ${f.title} (${f.date})`, ``, budgetLines(f), ``, `TOTAL: ${f.cur} ${f.total}`, ``, `Prepared by: ${f.treasurer}`, `Advisor signature: __________`]) }),
    zh: (f) => ({ title: `预算表 – ${f.title}`, body: lines([`活动预算表`, `活动：${f.title}（${f.date}）`, ``, budgetLines(f), ``, `合计：${f.cur} ${f.total}`, ``, `编制人：${f.treasurer}`, `指导老师签字：__________`]) })
  },
  publicity_post: {
    en: (f) => ({ title: `Social Post – ${f.title}`, body: lines([`✨ ${f.title} ✨`, ``, `📅 ${f.date}`, `⏰ ${f.time}`, `📍 ${f.venue}`, ``, f.description || `Join us for an afternoon of learning, fun and new friends!`, `Only ${f.capacity} spots – register now via the link in bio.`, ``, `#XMUM #StudentLife`]) }),
    zh: (f) => ({ title: `宣传推文 – ${f.title}`, body: lines([`✨ ${f.title} ✨`, ``, `📅 ${f.date}`, `⏰ ${f.time}`, `📍 ${f.venue}`, ``, f.description || `一起来学习、玩耍、认识新朋友！`, `名额仅 ${f.capacity} 个，赶快通过链接报名～`, ``, `#XMUM #校园生活`]) })
  },
  sponsorship_letter: {
    en: (f) => ({ title: `Sponsorship Proposal – ${f.title}`, body: lines([`Dear Sir/Madam,`, ``, `${f.club} is organising "${f.title}" on ${f.date} at ${f.venue}, expecting ${f.attendees} students.`, `We would be grateful for your sponsorship in cash or in kind. In return we offer logo placement on posters and social posts, a booth or a short slot during the event, and a thank-you mention in our post-event report.`, ``, `Our total budget is ${f.cur} ${f.total}. We are happy to discuss any package that suits you.`, ``, `Kind regards,`, `${f.treasurer}, Treasurer`]) }),
    zh: (f) => ({ title: `赞助邀请函 – ${f.title}`, body: lines([`尊敬的负责人：`, ``, `${f.club}将于 ${f.date} 在 ${f.venue} 举办“${f.title}”，预计 ${f.attendees} 名学生参加。`, `诚邀贵方以现金或物资形式赞助。我们将提供：海报及推文 logo 展示、活动现场展位或宣讲时段、活动总结中的致谢。`, ``, `本次活动总预算为 ${f.cur} ${f.total}，赞助方案可灵活商议。`, ``, `此致`, `${f.treasurer}（财务）`]) })
  },
  guest_invitation: {
    en: (f) => ({ title: `Invitation – ${f.title}`, body: lines([`Dear Guest,`, ``, `On behalf of ${f.club}, I would like to invite you to speak at "${f.title}" on ${f.date}, ${f.time}, at ${f.venue}.`, `The audience is about ${f.attendees} students. A 30–45 minute session with Q&A would be ideal. We will arrange campus access and a small token of appreciation.`, ``, `Could you let us know by ${f.ms.externalGuest || 'next week'} whether you are available?`, ``, `Best regards,`, f.lead]) }),
    zh: (f) => ({ title: `嘉宾邀请函 – ${f.title}`, body: lines([`尊敬的嘉宾：`, ``, `我谨代表${f.club}，诚邀您于 ${f.date} ${f.time} 在 ${f.venue} 参加“${f.title}”并进行分享。`, `听众约 ${f.attendees} 名学生，分享 30–45 分钟并留出问答时间为宜。我们会安排入校手续并准备一份小小心意。`, ``, `烦请于 ${f.ms.externalGuest || '下周'} 前回复是否方便出席。`, ``, `此致敬礼`, f.lead]) })
  },
  participant_email: {
    en: (f) => ({ title: `Reminder – ${f.title}`, body: lines([`Hi there,`, ``, `Thanks for registering for "${f.title}"!`, `📅 ${f.date}  ⏰ ${f.time}  📍 ${f.venue}`, `Please arrive 10 minutes early and show your check-in code at the door.`, ``, `See you there!`, f.club]) }),
    zh: (f) => ({ title: `活动提醒 – ${f.title}`, body: lines([`你好！`, ``, `感谢报名“${f.title}”！`, `📅 ${f.date}  ⏰ ${f.time}  📍 ${f.venue}`, `请提前 10 分钟到场，在门口出示签到码。`, ``, `不见不散！`, f.club]) })
  },
  risk_assessment: {
    en: (f) => ({ title: `Risk Assessment – ${f.title}`, body: lines([`RISK ASSESSMENT`, `Event: ${f.title} | ${f.date} | ${f.venue} | ${f.attendees} people`, ``, `| Risk | Likelihood | Control |`, `|---|---|---|`, `| Crowding at entrance | Medium | Staggered check-in, 2 ushers |`, `| Injury / illness | Low | First-aid kit, trained first-aider, nearest clinic listed |`, `| Electrical equipment | Low | Only venue sockets, cables taped down |`, `| Bad weather (outdoor/off-campus) | Medium | Indoor backup, check forecast 24h before |`, `| Lost participant (off-campus) | Low | Buddy system, headcount at every stop |`, ``, `Emergency contact: ${f.lead}`]) }),
    zh: (f) => ({ title: `风险评估表 – ${f.title}`, body: lines([`风险评估表`, `活动：${f.title} | ${f.date} | ${f.venue} | ${f.attendees} 人`, ``, `| 风险 | 可能性 | 控制措施 |`, `|---|---|---|`, `| 入口拥挤 | 中 | 分批签到，2 名引导员 |`, `| 受伤 / 不适 | 低 | 急救包、急救员，列明最近诊所 |`, `| 用电设备 | 低 | 只用场地插座，线缆贴地固定 |`, `| 恶劣天气（户外/校外） | 中 | 准备室内备选，提前 24 小时看天气 |`, `| 人员走失（校外） | 低 | 结伴制度，每站清点人数 |`, ``, `紧急联系人：${f.lead}`]) })
  },
  volunteer_brief: {
    en: (f) => ({ title: `Volunteer Brief – ${f.title}`, body: lines([`VOLUNTEER BRIEF – ${f.title}`, `${f.date}, ${f.time} at ${f.venue}`, ``, `- Arrive 1 hour early for set-up`, `- Check-in desk: scan or type codes, direct walk-ins to the waitlist`, `- Ushers: keep exits clear`, `- Photographer: group photo at the end`, `- Clean-up: everyone, 20 minutes`, ``, `Questions? Ask ${f.lead}.`]) }),
    zh: (f) => ({ title: `志愿者须知 – ${f.title}`, body: lines([`志愿者须知 – ${f.title}`, `${f.date} ${f.time} @ ${f.venue}`, ``, `- 提前 1 小时到场布置`, `- 签到台：输入签到码，现场报名者转入候补`, `- 引导员：保持出口畅通`, `- 摄影：结束时拍合照`, `- 清场：全员 20 分钟`, ``, `有问题找 ${f.lead}。`]) })
  },
  reimbursement_claim: {
    en: (f) => ({ title: `Reimbursement Claim – ${f.title}`, body: lines([`REIMBURSEMENT CLAIM`, `Event: ${f.title} (${f.date})`, `Claimant: ${f.treasurer}`, ``, `Approved budget: ${f.cur} ${f.total}`, `Claimed (valid receipts): ${f.cur} ${f.spent}`, `Submit by: ${f.ms.claim || '-'}`, ``, `Attached: original receipts, payment proof, approved budget form.`]) }),
    zh: (f) => ({ title: `报销申请 – ${f.title}`, body: lines([`报销申请表`, `活动：${f.title}（${f.date}）`, `申请人：${f.treasurer}`, ``, `获批预算：${f.cur} ${f.total}`, `申请报销（有效收据）：${f.cur} ${f.spent}`, `提交截止：${f.ms.claim || '-'}`, ``, `附件：收据原件、付款凭证、已批预算表。`]) })
  },
  post_report: {
    en: (f) => ({ title: `Post-Event Report – ${f.title}`, body: lines([`POST-EVENT REPORT`, `${f.title} | ${f.date} | ${f.venue}`, ``, `Attendance: ${f.checkedIn} checked in of ${f.registered} registered (planned ${f.attendees}).`, f.avg !== null ? `Feedback: ${f.fbCount} responses, average rating ${f.avg}/5.` : `Feedback: no responses yet.`, `Spending: ${f.cur} ${f.spent} of ${f.cur} ${f.total} budget.`, `Tasks completed: ${f.tasksDone}/${f.tasksAll}.`, ``, `What went well`, ...(f.comments.length ? f.comments.map((c) => `- "${c}"`) : ['- (add highlights)']), ``, `To improve next time`, `- Start publicity earlier`, `- Collect receipts on the day`, ``, `Prepared by ${f.lead}`]) }),
    zh: (f) => ({ title: `活动总结报告 – ${f.title}`, body: lines([`活动总结报告`, `${f.title} | ${f.date} | ${f.venue}`, ``, `出席：报名 ${f.registered} 人，签到 ${f.checkedIn} 人（计划 ${f.attendees} 人）。`, f.avg !== null ? `反馈：共 ${f.fbCount} 份，平均 ${f.avg}/5 分。` : `反馈：暂无。`, `花费：${f.cur} ${f.spent} / 预算 ${f.cur} ${f.total}。`, `任务完成：${f.tasksDone}/${f.tasksAll}。`, ``, `亮点`, ...(f.comments.length ? f.comments.map((c) => `- “${c}”`) : ['- （补充亮点）']), ``, `改进`, `- 更早开始宣传`, `- 当天及时收集收据`, ``, `撰写：${f.lead}`]) })
  },
  thank_you: {
    en: (f) => ({ title: `Thank-you Note – ${f.title}`, body: lines([`Dear friends,`, ``, `Thank you for being part of "${f.title}" on ${f.date}! ${f.checkedIn ? `${f.checkedIn} of you joined us.` : ''}`, `Please take 1 minute to fill in the feedback form – it helps us plan the next one.`, ``, `With thanks,`, f.club]) }),
    zh: (f) => ({ title: `感谢信 – ${f.title}`, body: lines([`亲爱的朋友们：`, ``, `感谢大家参加 ${f.date} 的“${f.title}”！${f.checkedIn ? `共有 ${f.checkedIn} 位同学到场。` : ''}`, `请花 1 分钟填写反馈问卷，帮助我们办得更好。`, ``, `谢谢！`, f.club]) })
  }
};

function allowedNumbers(f, ev) {
  const set = new Set();
  const add = (n) => { if (n !== null && n !== undefined && !Number.isNaN(Number(n))) set.add(Number(String(n).replace(/,/g, ''))); };
  add(f.total.replace(/,/g, '')); add(f.spent.replace(/,/g, '')); add(f.attendees); add(f.capacity); add(ev.budget);
  for (const i of f.items) add(i.amount);
  return set;
}

function validateDraft(text, f, ev) {
  const problems = [];
  const allowed = allowedNumbers(f, ev);
  const re = /(?:RM|MYR)\s?(\d[\d,]*(?:\.\d+)?)/gi;
  let m;
  while ((m = re.exec(text))) {
    const n = Number(m[1].replace(/,/g, ''));
    if (!allowed.has(n)) problems.push(`amount RM ${m[1]} is not in the plan`);
  }
  if (ev.date) {
    const isoRe = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
    const okDates = new Set([ev.date, ...Object.values(f.ms)]);
    while ((m = isoRe.exec(text))) if (!okDates.has(m[0])) problems.push(`date ${m[0]} is not in the plan`);
  }
  return problems;
}

async function draft(kind, ev, { rules, lang = 'en', members = [], instructions = '', useLLM = false } = {}) {
  const f = facts(ev, rules, lang, members);
  const tpl = (T[kind] || T.proposal)[lang] || (T[kind] || T.proposal).en;
  const base = tpl(f);
  const now = new Date().toISOString();
  if (!useLLM || !llm.isConfigured()) return { kind, lang, ...base, source: 'template', updatedAt: now };
  try {
    const sys = lang === 'zh'
      ? '你是学生社团的文书助手。根据给定事实改写并润色文书，语气真诚专业、适合大学生社团。只能使用给定事实里的日期、金额、人数、地点，不得编造新的数字。只输出文书正文。'
      : 'You write documents for a university student club. Rewrite and polish the draft so it is warm, clear and professional. Use ONLY the dates, amounts, headcounts and venue in the facts; never invent new numbers. Output only the document text.';
    const user = `FACTS (JSON):\n${JSON.stringify({ ...f, items: f.items.map((i) => ({ label: i.label, amount: i.amount })) })}\n\nDOCUMENT KIND: ${kind}\nEXTRA WISHES: ${instructions || '-'}\n\nTEMPLATE DRAFT:\n${base.body}`;
    const msg = await llm.chat({ messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], temperature: 0.5, maxTokens: 1500 });
    const body = String(msg.content || '').trim();
    if (body.length < 40) throw new Error('empty draft');
    const problems = validateDraft(body, f, ev);
    if (problems.length) return { kind, lang, ...base, source: 'template', note: `LLM draft rejected: ${problems.slice(0, 3).join('; ')}`, updatedAt: now };
    return { kind, lang, title: base.title, body, source: 'llm', updatedAt: now };
  } catch (e) {
    return { kind, lang, ...base, source: 'template', note: `LLM unavailable: ${e.message.slice(0, 120)}`, updatedAt: now };
  }
}

module.exports = { draft, facts, fmtDate, validateDraft, KINDS: Object.keys(T) };
