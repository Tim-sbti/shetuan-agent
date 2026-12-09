/* ClubPilot front end – no framework, no build step. */
(() => {
  'use strict';

  const autoLang = () => { const saved = localStorage.getItem('cp_lang'); if (['en', 'zh', 'ms', 'ru'].includes(saved)) return saved;
    // no saved choice: take the first supported language in the browser's preference list
    for (const l of navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']) { const p = String(l).toLowerCase().slice(0, 2); if (p === 'zh' || p === 'ms' || p === 'ru' || p === 'en') return p; }
    return 'en'; };
  const S = { lang: autoLang(), state: null, event: null, tab: 'overview', chatOpen: false, docSel: 'proposal', docLang: null, receipt: null, timer: null, lastRun: null, rating: 0 };
  const $ = (sel, root = document) => root.querySelector(sel);
  const app = $('#app');

  /* ---------------- helpers ---------------- */
  const t = (k, v = {}) => {
    let s = (I18N[S.lang] && I18N[S.lang][k]) ?? I18N.en[k] ?? k;
    for (const [a, b] of Object.entries(v)) s = s.split(`{${a}}`).join(b);
    return s;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'RM ' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  async function api(method, url, body) {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(url + sep + 'lang=' + S.lang, { method, headers: { 'Content-Type': 'application/json', 'X-Lang': S.lang }, body: body ? JSON.stringify({ ...body, lang: S.lang }) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  }
  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }
  const fail = (e) => { console.error(e); toast(t('error', { e: e.message })); };

  const WD = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], ms: ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'], ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] };
  const MONS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ms: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'], ru: ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'] };
  function fmtDate(iso, withYear = false) {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (S.lang === 'zh') return `${withYear ? y + '年' : ''}${m}月${d}日 ${WD.zh[wd]}`;
    const L = MONS[S.lang] ? S.lang : 'en';
    return `${WD[L][wd]}, ${d} ${MONS[L][m - 1]}${withYear ? ' ' + y : ''}`;
  }
  const dayDiff = (a, b) => Math.round((Date.UTC(...a.split('-').map((x, i) => (i === 1 ? x - 1 : +x))) - Date.UTC(...b.split('-').map((x, i) => (i === 1 ? x - 1 : +x)))) / 864e5);
  function rel(iso) {
    const n = dayDiff(iso, S.state.today);
    if (n === 0) return t('today');
    return n > 0 ? t('due_in', { n }) : t('ago', { n: -n });
  }
  const member = (id) => (S.state.members || []).find((m) => m.id === id);
  const venueName = (ev) => (ev.offCampus ? t('off_campus') : ((S.state.rules.venues.find((v) => v.id === ev.venueId) || {}).name || t('venue_tbc')));
  const timeStr = (ev) => (ev.startTime ? `${ev.startTime}${ev.endTime ? '–' + ev.endTime : ''}` : t('time_tbc'));
  const statusPill = (st) => `<span class="pill ${st === 'approved' ? 'ok' : st === 'pending_approval' ? 'warn' : st === 'done' ? 'violet' : ''}"><span class="dot"></span>${t('st_' + st)}</span>`;
  const healthPill = (h) => (h === null || h === undefined ? '' : `<span class="pill ${h >= 80 ? 'ok' : h >= 55 ? 'warn' : 'bad'}">${t('health')} ${h}</span>`);
  function tint(color) {
    const c = color || '#4f46e5';
    document.documentElement.style.setProperty('--tint', c);
    document.documentElement.style.setProperty('--tint2', shade(c, 40));
  }
  // same-hue darken: amt 0..100 mixes the colour towards black by amt/2 %
  function shade(hex, amt = 40) {
    const n = parseInt(String(hex || '#4f46e5').slice(1, 7), 16); const k = 1 - Math.min(100, Math.max(0, amt)) / 200;
    return `rgb(${Math.round((n >> 16) * k)},${Math.round(((n >> 8) & 255) * k)},${Math.round((n & 255) * k)})`;
  }
  const coverBg = (c) => `background: linear-gradient(135deg, ${c.color}, ${shade(c.color, 60)});`;

  /* ---------------- confetti ---------------- */
  function confetti() {
    const cv = $('#confetti'); const ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    const colors = ['#4f46e5', '#818cf8', '#f59e0b', '#10b981', '#0ea5e9'];
    const ps = Array.from({ length: 140 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4, s: 4 + Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)], r: Math.random() * 6, vr: (Math.random() - .5) * .3 }));
    const t0 = performance.now();
    (function loop(now) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      if ((now || t0) - t0 > 2500) return;
      for (const p of ps) { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); ctx.restore(); }
      requestAnimationFrame(loop);
    })();
    setTimeout(() => ctx.clearRect(0, 0, cv.width, cv.height), 2700);
  }

  /* ---------------- shell ---------------- */
  function renderShell() {
    document.documentElement.lang = { zh: 'zh-CN', ms: 'ms', ru: 'ru' }[S.lang] || 'en';
    document.title = { zh: 'ClubPilot 校园 – 校园机会与社团 AI 助手', ms: 'ClubPilot Kampus – ejen AI untuk peluang dan kelab kampus', ru: 'ClubPilot Кампус – ИИ-агент для возможностей и клубов кампуса' }[S.lang] || 'ClubPilot Campus – AI agent for campus opportunities and clubs';
    document.querySelectorAll('[data-i]').forEach((el) => (el.textContent = t(el.dataset.i)));
    document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === S.lang));
    const llm = S.state && S.state.llm;
    const mode = $('#mode');
    if (llm) {
      mode.className = 'pill ' + (llm.configured ? 'violet' : 'info');
      mode.innerHTML = `<span class="dot"></span>${esc(llm.configured ? t('mode_llm', { model: llm.model }) : t('mode_planner'))}`;
    }
  }

  async function loadState() { S.state = await api('GET', '/api/state'); renderShell(); }

  async function route() {
    clearInterval(S.timer);
    const h = location.hash.replace(/^#/, '') || '/';
    const navKey = window.Campus ? window.Campus.navKey(h) : 'home';
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === navKey));
    if (window.Campus && window.Campus.chrome) window.Campus.chrome(h);
    try {
      if (!S.state) await loadState();
      if (h.startsWith('/e/')) { const id = h.split('/')[2]; await openEvent(id); }
      else if (h.startsWith('/settings')) { closeChat(); await renderSettings(); }
      else if (h.startsWith('/planner')) { closeChat(); S.event = null; tint('#4f46e5'); renderHome(); }
      else if (window.Campus) { closeChat(); S.event = null; await window.Campus.render(h); }
      else { closeChat(); S.event = null; tint('#4f46e5'); renderHome(); }
    } catch (e) { fail(e); }
    window.scrollTo(0, 0);
  }

  /* ================================================================ */
  /* HOME                                                              */
  /* ================================================================ */
  function renderHome() {
    const evs = S.state.events;
    const up = evs.filter((e) => !e.date || e.date >= S.state.today);
    const past = evs.filter((e) => e.date && e.date < S.state.today).reverse();
    app.innerHTML = `
      <section class="hero">
        <div class="kicker">✨ ${esc(t('kicker'))}</div>
        <h1>${esc(t('hero_1'))}<br><span class="grad">${esc(t('hero_2'))}</span></h1>
        <p class="muted" style="max-width:640px;font-size:16px;line-height:1.55;margin:14px 0 0">${esc(t('hero_sub'))}</p>
        <div class="card composer">
          <textarea id="req" placeholder="${esc(t('placeholder'))}" maxlength="2000"></textarea>
          <div class="bar">
            <span class="small soft">${esc(t('examples'))}</span>
            ${['ex1', 'ex2', 'ex3', 'ex4', 'ex5'].map((k) => `<button class="chip" data-act="example" data-text="${esc(t(k))}">${esc(t(k).length > 38 ? t(k).slice(0, 36) + '…' : t(k))}</button>`).join('')}
            <div class="spacer"></div>
            <button class="btn accent" id="planBtn" data-act="plan">🧭 ${esc(t('plan_btn'))}</button>
          </div>
        </div>
        <div id="run"></div>
      </section>
      <section style="margin-top:34px">
        <h2>${esc(t('upcoming'))}</h2>
        ${up.length ? groupByDay(up) : `<div class="card empty"><div class="big">🗓️</div>${esc(t('no_events'))}</div>`}
        ${past.length ? `<h2 style="margin-top:34px">${esc(t('past'))}</h2>${groupByDay(past)}` : ''}
        <p class="tiny soft" style="margin-top:24px">${esc(t('demo_note'))}</p>
      </section>`;
    $('#req').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) plan(); });
    if (S.lastRun) renderRun(S.lastRun, false);
  }

  function groupByDay(list) {
    const groups = {};
    for (const e of list) (groups[e.date || 'tbc'] = groups[e.date || 'tbc'] || []).push(e);
    return Object.entries(groups).map(([d, evs]) => `
      <div class="daygroup">
        <div class="daylabel"><div class="d">${d === 'tbc' ? '—' : esc(fmtDate(d))}</div><div class="w">${d === 'tbc' ? '' : esc(rel(d))}</div></div>
        <div>${evs.map(eventCard).join('')}</div>
      </div>`).join('');
  }

  function eventCard(e) {
    const c = e.cover || { color: '#4f46e5', emoji: '✨', pattern: 'dots' };
    const pct = e.tasks ? Math.round(((e.tasks - e.openTasks) / e.tasks) * 100) : 0;
    return `<a class="card evcard" href="#/e/${e.id}">
      <div class="thumb pat-${esc(c.pattern)}" style="${coverBg(c)}">${esc(c.emoji)}</div>
      <div class="meta">
        <div class="small muted">${esc(timeStr(e))}</div>
        <div class="t">${esc(e.title)}</div>
        <div class="small muted" style="margin:2px 0 8px">📍 ${esc(venueName(e))}${e.attendees ? ' · 👥 ' + esc(t('people', { n: e.attendees })) : ''}</div>
        <div class="row wrap">${statusPill(e.status)} ${healthPill(e.health)} ${e.blocking ? `<span class="pill bad">⛔ ${esc(t('blocking', { n: e.blocking }))}</span>` : ''}
          <span class="row small muted" style="gap:8px"><span class="bar-mini"><span style="width:${pct}%"></span></span>${esc(t('tasks_left', { n: e.openTasks }))}</span></div>
      </div></a>`;
  }

  const TOOL_ICON = { parse_request: '🔎', set_event_details: '✏️', lookup_rules: '📖', check_venue: '🏛️', build_timeline: '🗓️', estimate_budget: '💰', check_compliance: '🛡️', create_tasks: '✅', assign_tasks: '👥', draft_document: '📝', plan_registration_and_reminders: '🔔', check_receipt: '🧾', summarize_event: '📊' };

  function stepSummary(s) {
    const r = s.result || {};
    if (r.error) return '❌ ' + r.error;
    switch (s.tool) {
      case 'parse_request': { const p = r.parsed || {}; return [p.title, p.date, p.startTime, p.venue, p.attendees && t('people', { n: p.attendees }), p.budget && money(p.budget)].filter(Boolean).join(' · ') + (r.missing && r.missing.length ? `  (missing: ${r.missing.join(', ')})` : ''); }
      case 'check_venue': return r.offCampus ? t('off_campus') : r.chosen ? `${r.previous ? r.previous + ' → ' : ''}${r.chosen} (${r.capacity})` : `${r.venue || ''} ✓`;
      case 'estimate_budget': return `${money(r.total)}${r.scaledToFitCap ? ' (scaled)' : ''}`;
      case 'build_timeline': return `${(r.milestones || []).length} milestones${r.overdue && r.overdue.length ? ', overdue: ' + r.overdue.join(', ') : ''}`;
      case 'check_compliance': return `${t('health')} ${r.health} · ${(r.issues || []).filter((i) => i.severity === 'block').length} block / ${(r.issues || []).filter((i) => i.severity === 'warn').length} warn`;
      case 'create_tasks': return `${r.count} tasks${r.overdue ? ', ' + r.overdue + ' overdue' : ''}`;
      case 'assign_tasks': return (r.assignments || []).slice(0, 3).join(' · ') + ((r.assignments || []).length > 3 ? ' …' : '');
      case 'draft_document': return `${t('k_' + r.kind)} (${r.language}, ${r.source})`;
      case 'plan_registration_and_reminders': return `cap ${r.capacity}, ${r.reminders} reminders`;
      case 'set_event_details': return Object.entries(r.applied || {}).map(([k, v]) => `${k}=${v}`).join(', ') || '—';
      case 'check_receipt': return r.verdict;
      default: return JSON.stringify(r).slice(0, 120);
    }
  }

  async function plan(textOverride) {
    const ta = $('#req');
    const text = (textOverride || (ta && ta.value) || '').trim();
    if (!text) { ta && ta.focus(); return; }
    const btn = $('#planBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = `<span class="thinking"><i></i><i></i><i></i></span> ${esc(t('planning'))}`; }
    $('#run').innerHTML = `<div class="card run"><div class="row"><span class="thinking"><i></i><i></i><i></i></span><b>${esc(t('planning'))}</b></div></div>`;
    try {
      const r = await api('POST', '/api/agent/plan', { text });
      r.text = text;
      S.lastRun = r;
      await renderRun(r, true);
      if (r.status === 'planned') { await loadState(); confetti(); }
    } catch (e) { fail(e); $('#run').innerHTML = ''; }
    if (btn) { btn.disabled = false; btn.innerHTML = `🧭 ${esc(t('plan_btn'))}`; }
  }

  async function renderRun(r, animate) {
    const box = $('#run'); if (!box) return;
    box.innerHTML = `<div class="card run">
      <div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t('agent_steps'))} · ${r.trace.length}</h3><span class="pill ${r.mode === 'llm' ? 'violet' : 'info'}">${esc(r.mode)}${r.ms ? ' · ' + r.ms + ' ms' : ''}</span></div>
      ${r.note ? `<div class="notice" style="margin-top:8px">${esc(r.note)}</div>` : ''}
      <div id="steps" style="margin-top:8px"></div><div id="runEnd"></div></div>`;
    const stepsEl = $('#steps');
    for (const s of r.trace) {
      const div = document.createElement('div');
      div.className = 'step' + (s.ok ? '' : ' fail');
      div.innerHTML = `<div class="ic">${TOOL_ICON[s.tool] || '⚙️'}</div><div><div class="row" style="gap:8px"><span class="nm">${esc(s.tool)}</span><span class="by ${esc(s.by)}">${esc(t('by_' + s.by))}</span></div>${s.thought ? `<div class="th">${esc(s.thought)}</div>` : ''}<div class="small">${esc(stepSummary(s))}</div></div>`;
      stepsEl.appendChild(div);
      if (animate) await new Promise((res) => setTimeout(res, 170));
    }
    const end = $('#runEnd');
    if (r.status === 'needs_input') {
      end.innerHTML = `<div class="bubble q" style="margin-top:12px"><b>🤔 ${esc(t('ask_title'))}</b><br>${esc(r.question)}</div>
        <div class="row" style="margin-top:10px"><input class="input" id="answer" placeholder="${esc(t('answer_ph'))}"><button class="btn primary" data-act="answer">${esc(t('answer_btn'))}</button></div>`;
      const a = $('#answer'); a.focus();
      a.addEventListener('keydown', (e) => { if (e.key === 'Enter') answer(); });
    } else if (r.status === 'planned') {
      end.innerHTML = `<div class="bubble" style="margin-top:12px">${esc(r.message)}</div>
        <div class="row" style="margin-top:12px"><a class="btn accent" href="#/e/${r.eventId}">${esc(t('open_plan'))} →</a></div>`;
    }
  }

  function answer() {
    const a = $('#answer'); if (!a || !a.value.trim()) return;
    const text = `${S.lastRun.text}. ${a.value.trim()}`;
    $('#req').value = text;
    plan(text);
  }

  /* ================================================================ */
  /* EVENT                                                             */
  /* ================================================================ */
  async function openEvent(id) {
    S.event = await api('GET', '/api/events/' + id);
    if (!S.event.docs) S.event.docs = [];
    renderEvent();
  }

  function renderEvent() {
    const ev = S.event; const c = ev.cover || { color: '#4f46e5', emoji: '✨', pattern: 'dots' };
    tint(c.color);
    const counts = { tasks: (ev.tasks || []).filter((x) => x.status !== 'done').length, docs: (ev.docs || []).length, budget: (ev.receipts || []).length, log: (ev.trace || []).length };
    const tabs = ['overview', 'timeline', 'tasks', 'budget', 'docs', 'team', 'review', 'log'];
    app.innerHTML = `
      <a class="small muted" href="#/planner">${esc(t('back'))}</a>
      <div class="cover pat-${esc(c.pattern)}" style="${coverBg(c)};margin-top:10px">
        <button class="btn sm edit" data-act="edit">🎨 ${esc(t('edit'))}</button>
        <div class="emo">${esc(c.emoji)}</div>
        <div class="row wrap">${statusPill(ev.status)} ${healthPill(ev.health && ev.health.score)} ${ev.agentMode ? `<span class="pill" style="background:rgba(255,255,255,.25);color:#fff">${esc(ev.agentMode)}</span>` : ''}</div>
      </div>
      <div class="ev-head">
        <div>
          <h1 class="ev-title">${esc(ev.title)}</h1>
          <div class="facts">
            <div class="fact"><div class="ico">📅</div><div><b>${esc(fmtDate(ev.date, true))}</b><div class="small muted">${esc(timeStr(ev))}</div></div></div>
            <div class="fact"><div class="ico">📍</div><div><b>${esc(venueName(ev))}</b><div class="small muted">${ev.attendees ? esc(t('people', { n: ev.attendees })) : ''}${ev.budget ? ' · ' + esc(t('cap')) + ' ' + money(ev.budget) : ''}</div></div></div>
          </div>
        </div>
        <div class="card pad">
          <div class="countdown" id="cd"></div>
          <div class="row" style="margin-top:14px;flex-wrap:wrap">
            ${ev.status === 'pending_approval' || ev.status === 'draft' ? `<button class="btn accent" data-act="approve">✅ ${esc(t('approve'))}</button>` : ''}
            <button class="btn" data-act="chat">💬 ${esc(t('assistant'))}</button>
            <button class="btn ghost sm" data-act="edit">✏️ ${esc(t('edit'))}</button>
            <button class="btn ghost sm" data-act="delete">🗑️</button>
          </div>
        </div>
      </div>
      <div class="tabs">${tabs.map((k) => `<button class="${S.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${esc(t('tab_' + k))}${counts[k] ? `<span class="n">${counts[k]}</span>` : ''}</button>`).join('')}</div>
      <div id="tab"></div>
      <button class="fab" data-act="chat">💬 ${esc(t('assistant'))}</button>`;
    renderTab();
    tick(); S.timer = setInterval(tick, 1000);
    if (S.chatOpen) renderChat();
  }

  function tick() {
    const el = $('#cd'); if (!el || !S.event) return;
    if (!S.event.date) { el.innerHTML = ''; return; }
    const start = new Date(`${S.event.date}T${S.event.startTime || '09:00'}:00+08:00`).getTime();
    let s = Math.floor((start - Date.now()) / 1000);
    if (s <= 0) { el.innerHTML = `<div><b>🎬</b><span>${esc(t('started'))}</span></div>`; return; }
    const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60); s %= 60;
    el.innerHTML = [[d, 'days'], [h, 'hours'], [m, 'mins'], [s, 'secs']].map(([v, k]) => `<div><b>${String(v).padStart(2, '0')}</b><span>${esc(t(k))}</span></div>`).join('');
  }

  function renderTab() {
    const el = $('#tab'); if (!el) return;
    const fn = { overview: tabOverview, timeline: tabTimeline, tasks: tabTasks, budget: tabBudget, docs: tabDocs, team: tabTeam, review: tabReview, log: tabLog }[S.tab] || tabOverview;
    el.innerHTML = fn();
    if (S.tab === 'tasks') bindKanban();
    if (S.tab === 'budget') bindReceipt();
  }

  function ring(score) {
    const r = 52, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    const col = score >= 80 ? '#16a34a' : score >= 55 ? '#d97706' : '#dc2626';
    return `<div class="ring"><svg width="120" height="120"><circle cx="60" cy="60" r="${r}" stroke="rgba(20,16,40,.07)" stroke-width="12" fill="none"/><circle cx="60" cy="60" r="${r}" stroke="${col}" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" style="transition:stroke-dashoffset 1s ease" data-off="${off}"/></svg><b>${score}</b></div>`;
  }

  function issueList(issues) {
    if (!issues.length) return `<div class="empty"><div class="big">🎉</div>${esc(t('no_issues'))}</div>`;
    const order = { block: 0, warn: 1, info: 2 };
    return issues.slice().sort((a, b) => order[a.severity] - order[b.severity]).map((i) => `<div class="issue ${i.severity}"><div class="sev">${i.severity === 'block' ? '⛔' : i.severity === 'warn' ? '⚠️' : 'ℹ️'}</div><div><div class="small"><b>${esc(i.message)}</b></div>${i.fix ? `<div class="fix">→ ${esc(i.fix)}</div>` : ''}</div></div>`).join('');
  }

  function tabOverview() {
    const ev = S.event; const h = ev.health || { score: 0, breakdown: [] };
    const next = (ev.timeline || []).filter((m) => m.status !== 'done' && m.id !== 'event').slice(0, 5);
    setTimeout(() => document.querySelectorAll('.ring circle[data-off]').forEach((c) => (c.style.strokeDashoffset = c.dataset.off)), 50);
    return `<div class="grid g2">
      <div class="card pad">
        <h3>${esc(t('health_title'))}</h3>
        <div class="row" style="gap:20px">${ring(h.score)}
          <div><div class="small muted" style="margin-bottom:6px">${esc(t('breakdown'))}</div>
          ${h.breakdown.length ? h.breakdown.map((b) => `<div class="small">${esc(t('b_' + b.key, { n: b.count }))} <b style="color:var(--bad)">${b.points}</b></div>`).join('') : `<div class="small">${esc(t('all_good'))}</div>`}</div></div>
        <hr class="sep"><h3>${esc(t('next_up'))}</h3>
        ${next.map((m) => `<div class="row small" style="justify-content:space-between;padding:5px 0"><span>${m.status === 'overdue' ? '🔴' : m.status === 'due_soon' ? '🟠' : '⚪'} ${esc(m.label)}</span><span class="muted">${esc(fmtDate(m.due))} · ${esc(m.status === 'overdue' ? t('overdue') : rel(m.due))}</span></div>`).join('') || '<div class="small muted">—</div>'}
        ${(ev.decisions || []).length ? `<hr class="sep"><h3>${esc(t('decisions'))}</h3>${ev.decisions.map((d) => `<div class="small" style="padding:3px 0">🤖 ${esc(t('d_' + d.key, { from: typeof d.from === 'number' ? money(d.from) : d.from || '', to: typeof d.to === 'number' ? money(d.to) : d.to }))}</div>`).join('')}` : ''}
        <hr class="sep"><h3>${esc(t('quick'))}</h3>
        <div class="row wrap">${['q1', 'q2', 'q3', 'q4'].map((k) => `<button class="chip" data-act="ask" data-text="${esc(t(k))}">${esc(t(k))}</button>`).join('')}</div>
      </div>
      <div class="card pad"><h3>${esc(t('checks'))}</h3>${issueList(ev.issues || [])}</div>
    </div>`;
  }

  function tabTimeline() {
    const ev = S.event;
    return `<div class="card pad">
      <div class="row" style="justify-content:space-between;margin-bottom:10px"><h3 style="margin:0">${esc(t('tab_timeline'))}</h3><a class="btn sm" href="/api/events/${ev.id}/ics?lang=${S.lang}">📆 ${esc(t('export_ics'))}</a></div>
      <div class="tl">${(ev.timeline || []).map((m) => `
        <div class="tl-item ${m.status} ${m.id === 'event' ? 'event' : ''}">
          <div class="date">${esc(fmtDate(m.due))}</div>
          <div style="flex:1"><b class="small">${esc(m.label)}</b>${m.critical ? ' <span class="pill tiny">!</span>' : ''}</div>
          <span class="pill ${m.status === 'overdue' ? 'bad' : m.status === 'done' ? 'ok' : m.status === 'due_soon' ? 'warn' : ''}">${esc(m.status === 'overdue' ? t('overdue') : m.status === 'done' ? t('done') : rel(m.due))}</span>
          ${m.id !== 'event' ? `<button class="btn sm ghost" data-act="msdone" data-ms="${m.id}">${m.status === 'done' ? '↺' : '✓'}</button>` : ''}
        </div>`).join('')}</div></div>`;
  }

  function tabTasks() {
    const ev = S.event;
    const col = (st) => {
      const list = (ev.tasks || []).filter((x) => x.status === st);
      return `<div class="card col" data-col="${st}"><h3><span>${esc(t(st))}</span><span class="soft">${list.length}</span></h3>${list.map(taskCard).join('')}</div>`;
    };
    return `<div class="kanban">${col('todo')}${col('doing')}${col('done')}</div>
      <div class="card pad row" style="margin-top:14px"><input class="input" id="newTask" placeholder="${esc(t('add_task'))}"><input class="input" type="date" id="newDue" style="max-width:170px" value="${esc(ev.date || '')}"><button class="btn primary" data-act="addtask">${esc(t('add'))}</button></div>`;
  }
  function taskCard(tk) {
    const m = member(tk.assignee);
    return `<div class="task ${tk.status}" draggable="true" data-task="${tk.id}">
      <div class="tt">${tk.priority === 'high' ? '🔥 ' : ''}${esc(tk.title)}</div>
      <div class="tm"><span style="color:${tk.overdue ? 'var(--bad)' : 'inherit'}">${esc(fmtDate(tk.due))}${tk.overdue ? ' · ' + esc(t('overdue')) : ''}</span>
      <span class="row" style="gap:6px"><span class="av">${esc(m ? m.avatar : '❔')}</span><select data-assign="${tk.id}">${(S.state.members || []).map((mm) => `<option value="${mm.id}" ${mm.id === tk.assignee ? 'selected' : ''}>${esc(mm.name.replace(' (demo)', ''))}</option>`).join('')}</select></span></div></div>`;
  }
  function bindKanban() {
    document.querySelectorAll('.task').forEach((el) => {
      el.addEventListener('dragstart', (e) => { el.classList.add('dragging'); e.dataTransfer.setData('text/plain', el.dataset.task); });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
    });
    document.querySelectorAll('.col').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', async (e) => {
        e.preventDefault(); col.classList.remove('over');
        const id = e.dataTransfer.getData('text/plain');
        await updateTask(id, { status: col.dataset.col });
        if (col.dataset.col === 'done') confetti();
      });
    });
    document.querySelectorAll('[data-assign]').forEach((sel) => sel.addEventListener('change', () => updateTask(sel.dataset.assign, { assignee: sel.value })));
  }
  async function updateTask(id, patch) {
    try { const r = await api('POST', `/api/events/${S.event.id}/tasks/${id}`, patch); S.event = r.event; renderEvent(); } catch (e) { fail(e); }
  }

  /* ---------------- budget & receipts ---------------- */
  function tabBudget() {
    const ev = S.event; const bp = ev.budgetPlan || { items: [], total: 0 };
    const max = Math.max(1, ...bp.items.map((i) => i.amount));
    const spent = (ev.receipts || []).filter((r) => r.verdict !== 'reject').reduce((s, r) => s + (Number(r.total) || 0), 0);
    const rc = S.receipt;
    return `<div class="grid g2">
      <div class="card pad">
        <h3>${esc(t('budget_plan'))}</h3>
        <div class="grid g3" style="margin-bottom:10px">
          <div class="stat"><span class="small muted">${esc(t('total'))}</span><b>${money(bp.total)}</b></div>
          <div class="stat"><span class="small muted">${esc(t('spent'))}</span><b>${money(spent)}</b></div>
          <div class="stat"><span class="small muted">${esc(t('remaining'))}</span><b style="color:${bp.total - spent < 0 ? 'var(--bad)' : 'inherit'}">${money(bp.total - spent)}</b></div>
        </div>
        ${bp.cap ? `<div class="small muted">${esc(t('cap'))}: ${money(bp.cap)}</div>` : ''}
        <div class="bars">${bp.items.map((i) => `<div class="b"><span>${esc(i.label)}</span><div class="track"><div class="fill" style="width:${(i.amount / max) * 100}%"></div></div><b style="text-align:right">${money(i.amount)}</b></div>`).join('')}</div>
        <hr class="sep">
        <div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t('receipts'))}</h3><button class="btn sm" data-act="claim">📄 ${esc(t('claim_form'))}</button></div>
        ${(ev.receipts || []).length ? `<table class="t" style="margin-top:8px">${ev.receipts.map((r) => `<tr><td>${esc(r.vendor || '—')}<div class="tiny muted">${esc(r.date || '—')} · ${esc(r.category)}</div></td><td><b>${money(r.total)}</b></td><td class="small">${esc(t('v_' + r.verdict))}</td><td><button class="btn sm ghost" data-act="delreceipt" data-id="${r.id}">✕</button></td></tr>
          <tr><td colspan="4" class="tiny muted" style="padding-top:0">${(r.checks || []).filter((c) => c.level !== 'pass').map((c) => (c.level === 'fail' ? '⛔ ' : '⚠️ ') + esc(c.message)).join('<br>')}</td></tr>`).join('')}</table>` : `<div class="small muted" style="margin-top:8px">${esc(t('no_receipts'))}</div>`}
      </div>
      <div class="card pad">
        <h3>🧾 ${esc(t('check_receipt'))}</h3>
        <label class="drop" id="drop"><input type="file" accept="image/*" id="rfile" hidden>📷 ${esc(t('receipt_drop'))}</label>
        <label class="f">${esc(t('receipt_or'))}</label>
        <textarea class="input" id="rtext" rows="4" placeholder="KEDAI ABC&#10;12/01/2027&#10;Snacks x40  120.00&#10;TOTAL 120.00"></textarea>
        <button class="btn sm" style="margin-top:8px" data-act="readtext">🔎 ${esc(t('read_receipt'))}</button>
        <div id="rform">${rc ? receiptForm(rc) : ''}</div>
      </div></div>`;
  }
  function receiptForm(rc) {
    const f = rc.fields || {};
    const cats = ['food', 'publicity', 'materials', 'prizes', 'transport', 'speaker', 'equipment', 'venue', 'insurance', 'other'];
    return `<hr class="sep">${rc.note ? `<div class="notice">${esc(rc.note)}</div>` : ''}${rc.source ? `<div class="tiny muted" style="margin:6px 0">${esc(t('read_source', { s: rc.source }))}</div>` : ''}
      <div class="grid g2"><div><label class="f">${esc(t('vendor'))}</label><input class="input" id="rv" value="${esc(f.vendor || '')}"></div><div><label class="f">${esc(t('date'))}</label><input class="input" type="date" id="rd" value="${esc(f.date || '')}"></div>
      <div><label class="f">${esc(t('amount'))}</label><input class="input" type="number" step="0.01" id="ra" value="${f.total ?? ''}"></div><div><label class="f">${esc(t('category'))}</label><select class="input" id="rcat">${cats.map((c) => `<option ${c === f.category ? 'selected' : ''} value="${c}">${c}</option>`).join('')}</select></div></div>
      <label class="f">${esc(t('items'))}</label><textarea class="input" id="ri" rows="3">${esc((f.items || []).map((i) => `${i.name} ${i.amount}`).join('\n'))}</textarea>
      <button class="btn primary" style="margin-top:10px" data-act="savereceipt">✅ ${esc(t('check_receipt'))}</button>
      ${rc.result ? `<div style="margin-top:12px"><div class="verdict">${esc(t('v_' + rc.result.verdict))}</div>${rc.result.checks.map((c) => `<div class="chk">${c.level === 'pass' ? '✅' : c.level === 'warn' ? '⚠️' : '⛔'} <span>${esc(c.message)}</span></div>`).join('')}</div>` : ''}`;
  }
  function bindReceipt() {
    const drop = $('#drop'), file = $('#rfile');
    if (!drop) return;
    const handle = (f) => {
      if (!f) return;
      if (f.size > 6 * 1024 * 1024) return toast('Max 6 MB');
      const rd = new FileReader();
      rd.onload = () => readReceipt({ imageDataUrl: rd.result });
      rd.readAsDataURL(f);
    };
    file.addEventListener('change', () => handle(file.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); });
  }
  async function readReceipt(payload) {
    $('#rform').innerHTML = `<div class="row small" style="margin-top:12px"><span class="thinking"><i></i><i></i><i></i></span>${esc(t('reading'))}</div>`;
    try { S.receipt = await api('POST', `/api/events/${S.event.id}/receipts/read`, payload); $('#rform').innerHTML = receiptForm(S.receipt); } catch (e) { fail(e); }
  }
  async function saveReceipt() {
    const items = ($('#ri').value || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^(.*?)\s+(\d+(?:\.\d+)?)$/); return m ? { name: m[1], amount: Number(m[2]) } : null; }).filter(Boolean);
    const fields = { vendor: $('#rv').value.trim(), date: $('#rd').value, total: $('#ra').value === '' ? null : Number($('#ra').value), category: $('#rcat').value, items };
    try {
      const r = await api('POST', `/api/events/${S.event.id}/receipts`, { fields, source: S.receipt && S.receipt.source });
      S.event = r.event; S.receipt = { fields, source: S.receipt && S.receipt.source, result: { verdict: r.receipt.verdict, checks: r.receipt.checks } };
      renderEvent();
      if (r.receipt.verdict === 'ok') confetti();
    } catch (e) { fail(e); }
  }

  /* ---------------- docs ---------------- */
  function tabDocs() {
    const ev = S.event; const kinds = S.state.docKinds;
    const dl = S.docLang || (S.lang === 'zh' ? 'zh' : 'en'); // documents are generated in English or Chinese
    const doc = (ev.docs || []).find((d) => d.kind === S.docSel && d.lang === dl);
    return `<div class="grid" style="grid-template-columns:260px 1fr">
      <div class="card pad doclist">${kinds.map((k) => { const has = (ev.docs || []).filter((d) => d.kind === k); return `<button class="${S.docSel === k ? 'on' : ''}" data-act="docsel" data-kind="${k}"><span>${esc(t('k_' + k))}</span><span class="tiny soft">${has.map((d) => d.lang.toUpperCase()).join(' ')}</span></button>`; }).join('')}</div>
      <div class="card pad">
        <div class="row wrap" style="justify-content:space-between">
          <h3 style="margin:0">${esc(t('k_' + S.docSel))}</h3>
          <div class="row"><select class="input" id="docLang" style="width:auto"><option value="en" ${dl === 'en' ? 'selected' : ''}>English</option><option value="zh" ${dl === 'zh' ? 'selected' : ''}>中文</option></select>
          <button class="btn accent sm" data-act="gendoc">✨ ${esc(doc ? t('regenerate') : t('generate'))}</button></div>
        </div>
        ${doc ? `<div class="row wrap tiny muted" style="margin:8px 0">${esc(t('source_' + (doc.source || 'template')))} · ${esc(new Date(doc.updatedAt).toLocaleString())}${doc.note ? ` · <span style="color:var(--warn)">${esc(doc.note)}</span>` : ''}</div>
          <textarea class="input doc" id="docBody">${esc(doc.body)}</textarea>
          <div class="row wrap" style="margin-top:10px">
            <select class="input" id="docStatus" style="width:auto">${['draft', 'final', 'submitted'].map((s) => `<option value="${s}" ${doc.status === s ? 'selected' : ''}>${esc(t('s_' + s))}</option>`).join('')}</select>
            <button class="btn primary sm" data-act="savedoc" data-id="${doc.id}">${esc(t('save'))}</button>
            <button class="btn sm" data-act="copydoc">${esc(t('copy'))}</button>
            <button class="btn sm" data-act="dldoc" data-name="${esc(doc.title)}">${esc(t('download'))}</button>
            ${(doc.history || []).length ? `<select class="input" id="hist" style="width:auto"><option value="">${esc(t('history'))} (${doc.history.length})</option>${doc.history.map((h, i) => `<option value="${i}">${esc(new Date(h.at).toLocaleString())}</option>`).join('')}</select><button class="btn sm ghost" data-act="restore" data-id="${doc.id}">${esc(t('restore'))}</button>` : ''}
          </div>` : `<div class="empty"><div class="big">📝</div>${esc(t('no_doc'))}</div>`}
      </div></div>`;
  }

  /* ---------------- team ---------------- */
  function tabTeam() {
    const ev = S.event;
    const rows = (S.state.members || []).map((m) => {
      const mine = (ev.tasks || []).filter((x) => x.assignee === m.id);
      const open = mine.filter((x) => x.status !== 'done').length;
      return { m, mine, open };
    }).sort((a, b) => b.mine.length - a.mine.length);
    const max = Math.max(1, ...rows.map((r) => r.mine.length));
    return `<div class="card pad"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t('team'))}</h3><button class="btn sm" data-act="ask" data-text="${esc(t('q4'))}">🤖 ${esc(t('rebalance'))}</button></div>
      <div class="bars">${rows.map(({ m, mine, open }) => `<div class="b" style="grid-template-columns:220px 1fr 130px"><span class="row" style="gap:8px"><span class="av">${esc(m.avatar)}</span><span><b class="small">${esc(m.name)}</b><div class="tiny muted">${esc(t('role_' + m.role))}</div></span></span><div class="track"><div class="fill" style="width:${(mine.length / max) * 100}%;${mine.length > 6 ? 'background:var(--bad)' : ''}"></div></div><span class="small">${mine.length} · ${open} ${esc(t('open_tasks'))}${mine.length > 6 ? ` <span class="pill bad">${esc(t('overloaded'))}</span>` : ''}</span></div>`).join('')}</div></div>`;
  }

  /* ---------------- review ---------------- */
  function tabReview() {
    const ev = S.event; const fb = ev.feedback || [];
    const avg = fb.length ? (fb.reduce((s, f) => s + f.rating, 0) / fb.length).toFixed(1) : '—';
    const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: fb.filter((f) => f.rating === n).length }));
    const regs = ev.registrations || [];
    return `<div class="grid g2">
      <div class="card pad">
        <div class="grid g4">
          <div class="stat"><span class="small muted">${esc(t('registered'))}</span><b>${regs.length}</b></div>
          <div class="stat"><span class="small muted">${esc(t('checked_in'))}</span><b>${regs.filter((r) => r.checkedIn).length}</b></div>
          <div class="stat"><span class="small muted">${esc(t('responses'))}</span><b>${fb.length}</b></div>
          <div class="stat"><span class="small muted">${esc(t('avg_rating'))}</span><b>${avg}</b></div>
        </div>
        <div class="bars" style="margin-top:10px">${dist.map((d) => `<div class="b" style="grid-template-columns:50px 1fr 40px"><span>${'★'.repeat(d.n)}</span><div class="track"><div class="fill" style="width:${fb.length ? (d.c / fb.length) * 100 : 0}%"></div></div><span class="small">${d.c}</span></div>`).join('')}</div>
        <hr class="sep"><h3>${esc(t('feedback'))}</h3>
        <div class="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-act="star" data-n="${n}" class="${S.rating >= n ? 'on' : ''}">⭐</button>`).join('')}</div>
        <textarea class="input" id="fbc" rows="2" placeholder="${esc(t('comment'))}" style="margin-top:8px"></textarea>
        <button class="btn primary sm" style="margin-top:8px" data-act="sendfb">${esc(t('submit'))}</button>
        ${fb.filter((f) => f.comment).slice(-5).reverse().map((f) => `<div class="bubble" style="margin-top:8px;font-size:13px">${'⭐'.repeat(f.rating)} ${esc(f.comment)}</div>`).join('')}
      </div>
      <div class="card pad"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(t('summary'))}</h3><button class="btn accent sm" data-act="summary">📊 ${esc(t('gen_summary'))}</button></div>
        ${ev.summary ? `<pre class="bubble" style="margin-top:12px;font-family:inherit">${esc(ev.summary.body)}</pre>` : `<div class="empty"><div class="big">📊</div></div>`}
      </div></div>`;
  }

  /* ---------------- log ---------------- */
  function tabLog() {
    const tr = (S.event.trace || []).slice().reverse();
    return `<div class="card pad trace"><p class="small muted" style="margin-top:0">${esc(t('log_intro'))}</p>
      ${tr.map((s) => `<div class="st"><div class="num">${s.i}</div><div>
        <div class="row wrap" style="gap:8px"><span>${TOOL_ICON[s.tool] || '⚙️'}</span><b style="font-family:ui-monospace,Consolas,monospace;font-size:13px">${esc(s.tool)}</b><span class="by ${esc(s.by)}">${esc(t('by_' + s.by))}</span>${s.chat ? '<span class="pill tiny">💬</span>' : ''}${s.ok ? '' : '<span class="pill bad">error</span>'}<span class="tiny soft">${s.ms ?? 0} ${esc(t('ms'))}</span></div>
        ${s.thought ? `<div class="small muted" style="margin-top:4px">${esc(s.thought)}</div>` : ''}
        <div class="small" style="margin-top:4px">${esc(stepSummary(s))}</div>
        <details><summary class="tiny soft" style="cursor:pointer;margin-top:4px">${esc(t('args'))} / ${esc(t('result'))}</summary><pre>${esc(JSON.stringify(s.args, null, 1))}</pre><pre>${esc(JSON.stringify(s.result, null, 1))}</pre></details>
      </div></div>`).join('')}</div>`;
  }

  /* ---------------- chat drawer ---------------- */
  function renderChat() {
    const d = $('#drawer'); const ev = S.event; if (!ev) return;
    d.classList.add('open');
    d.innerHTML = `<div class="hd"><span class="ai-ico">${window.ICON ? window.ICON('sparkles') : ''}</span><div style="flex:1"><b>${esc(t('chat_title'))}</b><div class="tiny muted">${esc(ev.title)}</div></div><button class="btn sm ghost" data-act="closechat">✕</button></div>
      <div class="msgs" id="msgs">${(ev.chat || []).map((m) => `<div class="bubble ${m.role === 'user' ? 'me' : ''}">${esc(m.content)}${m.role === 'assistant' && m.steps ? `<div class="tiny soft" style="margin-top:6px">⚙️ ${esc(t('used_tools', { n: m.steps }))}</div>` : ''}</div>`).join('')}</div>
      <div class="ft"><div class="row wrap" style="margin-bottom:8px">${['q1', 'q2', 'q3'].map((k) => `<button class="chip" data-act="ask" data-text="${esc(t(k))}">${esc(t(k))}</button>`).join('')}</div>
      <div class="row"><input class="input" id="chatIn" placeholder="${esc(t('chat_ph'))}"><button class="btn primary" data-act="send">${esc(t('send'))}</button></div></div>`;
    const msgs = $('#msgs'); msgs.scrollTop = msgs.scrollHeight;
    const inp = $('#chatIn'); inp.focus();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(inp.value); });
  }
  function closeChat() { S.chatOpen = false; const d = $('#drawer'); d.classList.remove('open'); }
  async function sendChat(text) {
    text = String(text || '').trim(); if (!text) return;
    S.chatOpen = true; renderChat();
    const msgs = $('#msgs');
    msgs.insertAdjacentHTML('beforeend', `<div class="bubble me">${esc(text)}</div><div class="bubble" id="typing"><span class="thinking"><i></i><i></i><i></i></span></div>`);
    msgs.scrollTop = msgs.scrollHeight;
    $('#chatIn').value = '';
    try {
      const r = await api('POST', `/api/events/${S.event.id}/chat`, { message: text });
      S.event = await api('GET', '/api/events/' + S.event.id);
      renderEvent();
      if (r.note) toast(r.note);
    } catch (e) { fail(e); const ty = $('#typing'); if (ty) ty.remove(); }
  }

  /* ---------------- edit modal ---------------- */
  const COLORS = ['#4f46e5', '#ff6b6b', '#1fb6a6', '#ffb020', '#3d8bff', '#ff7ac6', '#22c55e', '#f97316'];
  const EMOJIS = ['✨', '🎉', '🎤', '🧠', '🏆', '🏸', '🎭', '🌱', '🏮', '📸', '💻', '🎨', '🎵', '⚽', '🏀', '🚌', '🍕', '📚', '🔬', '🎬', '💝', '📣', '🧪', '🎮', '🌏', '🛠️', '🍰', '🎯'];
  const PATTERNS = ['dots', 'grid', 'stripes', 'waves', 'sparkle'];
  function editModal() {
    const ev = S.event; const c = { ...(ev.cover || { color: '#4f46e5', emoji: '✨', pattern: 'dots' }) };
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    const draw = () => {
      bg.innerHTML = `<div class="modal">
        <h2>${esc(t('edit'))}</h2>
        <div class="cover pat-${c.pattern}" style="${coverBg(c)};height:110px"><div class="emo" style="font-size:56px">${c.emoji}</div></div>
        <label class="f">${esc(t('color'))}</label><div class="swatches">${COLORS.map((x) => `<button style="background:${x}" class="${x === c.color ? 'on' : ''}" data-c="${x}"></button>`).join('')}</div>
        <label class="f">${esc(t('emoji'))}</label><div class="emojis">${EMOJIS.map((x) => `<button class="${x === c.emoji ? 'on' : ''}" data-e="${x}">${x}</button>`).join('')}</div>
        <label class="f">${esc(t('pattern'))}</label><div class="row wrap">${PATTERNS.map((x) => `<button class="chip ${x === c.pattern ? 'on' : ''}" data-p="${x}" style="${x === c.pattern ? 'border-color:var(--accent);color:var(--text)' : ''}">${x}</button>`).join('')}</div>
        <hr class="sep">
        <label class="f">${esc(t('f_title'))}</label><input class="input" id="e_title" value="${esc(ev.title)}">
        <div class="grid g3"><div><label class="f">${esc(t('f_date'))}</label><input class="input" type="date" id="e_date" value="${esc(ev.date || '')}"></div>
        <div><label class="f">${esc(t('f_start'))}</label><input class="input" type="time" id="e_start" value="${esc(ev.startTime || '')}"></div>
        <div><label class="f">${esc(t('f_end'))}</label><input class="input" type="time" id="e_end" value="${esc(ev.endTime || '')}"></div></div>
        <div class="grid g3"><div><label class="f">${esc(t('f_venue'))}</label><select class="input" id="e_venue"><option value="">—</option>${S.state.rules.venues.map((v) => `<option value="${v.id}" ${v.id === ev.venueId ? 'selected' : ''}>${esc(v.name)} (${v.capacity})</option>`).join('')}</select></div>
        <div><label class="f">${esc(t('f_attendees'))}</label><input class="input" type="number" id="e_att" value="${ev.attendees || ''}"></div>
        <div><label class="f">${esc(t('f_budget'))}</label><input class="input" type="number" id="e_budget" value="${ev.budget || ''}"></div></div>
        <div style="margin-top:12px">${[['offCampus', 'f_off'], ['externalGuests', 'f_guest'], ['food', 'f_food'], ['sponsorship', 'f_sponsor']].map(([k, l]) => `<label class="check"><input type="checkbox" id="e_${k}" ${ev[k] ? 'checked' : ''}>${esc(t(l))}</label>`).join('')}</div>
        <label class="f">${esc(t('f_desc'))}</label><textarea class="input" id="e_desc" rows="2">${esc(ev.description || '')}</textarea>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-m="cancel">${esc(t('cancel'))}</button><button class="btn accent" data-m="save">🤖 ${esc(t('recalc'))}</button></div></div>`;
    };
    draw();
    bg.addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (e.target === bg) return bg.remove();
      if (!b) return;
      const keep = () => { const v = {}; bg.querySelectorAll('input,textarea,select').forEach((i) => (v[i.id] = i.type === 'checkbox' ? i.checked : i.value)); return v; };
      const restore = (v) => Object.entries(v).forEach(([id, val]) => { const i = bg.querySelector('#' + id); if (!i) return; if (i.type === 'checkbox') i.checked = val; else i.value = val; });
      if (b.dataset.c || b.dataset.e || b.dataset.p) { const v = keep(); if (b.dataset.c) c.color = b.dataset.c; if (b.dataset.e) c.emoji = b.dataset.e; if (b.dataset.p) c.pattern = b.dataset.p; draw(); restore(v); tint(c.color); return; }
      if (b.dataset.m === 'cancel') { tint((ev.cover || {}).color); return bg.remove(); }
      if (b.dataset.m === 'save') {
        const patch = { cover: c, title: $('#e_title', bg).value.trim() || ev.title, description: $('#e_desc', bg).value };
        const d = $('#e_date', bg).value; if (d && d !== ev.date) patch.date = d;
        const st = $('#e_start', bg).value; if (st && st !== ev.startTime) patch.startTime = st;
        const en = $('#e_end', bg).value; if (en && en !== ev.endTime) patch.endTime = en;
        const v = $('#e_venue', bg).value; if (v && v !== ev.venueId) patch.venueId = v;
        const a = parseInt($('#e_att', bg).value, 10); if (a && a !== ev.attendees) patch.attendees = a;
        const bu = Number($('#e_budget', bg).value); if ($('#e_budget', bg).value !== '' && bu !== ev.budget) patch.budget = bu;
        for (const k of ['offCampus', 'externalGuests', 'food', 'sponsorship']) { const val = $('#e_' + k, bg).checked; if (val !== !!ev[k]) patch[k] = val; }
        try { const r = await api('PATCH', '/api/events/' + ev.id, patch); S.event = r.event; bg.remove(); renderEvent(); await loadState(); } catch (err) { fail(err); }
      }
    });
    document.body.appendChild(bg);
  }

  /* ================================================================ */
  /* SETTINGS                                                          */
  /* ================================================================ */
  async function renderSettings() {
    tint('#3d8bff');
    const [s, rules, rep] = await Promise.all([api('GET', '/api/settings'), api('GET', '/api/rules'), api('GET', '/api/test-report')]);
    const l = s.llm;
    app.innerHTML = `<h1 style="font-size:32px;margin-bottom:20px">${esc(t('settings'))}</h1>
      <div class="grid g2">
        <div class="card pad"><h3>🤖 ${esc(t('llm_title'))}</h3><p class="small muted">${esc(t('llm_help'))}</p>
          <label class="f">${esc(t('base_url'))}</label><input class="input" id="s_base" placeholder="https://api.deepseek.com/v1" value="${esc(l.baseUrl)}">
          <label class="f">${esc(t('model'))}</label><input class="input" id="s_model" placeholder="deepseek-chat / gpt-4o-mini / qwen-plus" value="${esc(l.model)}">
          <label class="f">${esc(t('vision_model'))}</label><input class="input" id="s_vision" placeholder="gpt-4o-mini / qwen-vl-plus" value="${esc(l.visionModel)}">
          <label class="f">${esc(t('api_key'))}</label><input class="input" id="s_key" type="password" autocomplete="off" placeholder="${esc(l.apiKey || 'sk-…')}">
          <label class="check" style="margin-top:10px"><input type="checkbox" id="s_dis" ${l.disabled ? 'checked' : ''}>${esc(t('disable_llm'))}</label>
          <div class="row" style="margin-top:12px"><button class="btn primary" data-act="savellm">${esc(t('save_settings'))}</button><button class="btn" data-act="testllm">${esc(t('test_conn'))}</button><span id="connRes" class="small"></span></div>
          <div class="tiny soft" style="margin-top:10px">calls: ${s.usage.calls} · tokens in/out: ${s.usage.promptTokens}/${s.usage.completionTokens} · errors: ${s.usage.errors}</div>
        </div>
        <div class="card pad"><h3>🏫 ${esc(t('club'))}</h3>
          <label class="f">${esc(t('club_name'))}</label><input class="input" id="c_name" value="${esc(S.state.club.name)}">
          <label class="f">${esc(t('club_intro'))}</label><textarea class="input" id="c_intro" rows="3">${esc(S.state.club.intro || '')}</textarea>
          <div class="row" style="margin-top:12px"><button class="btn primary" data-act="saveclub">${esc(t('save'))}</button><button class="btn ghost" data-act="reset">↺ ${esc(t('reset'))}</button></div>
          <p class="tiny soft">${esc(t('demo_note'))}</p>
        </div>
        <div class="card pad"><h3>📖 ${esc(t('rules_title'))} <span class="pill warn">${esc(rules.version)}</span></h3>
          ${rules.isSample ? `<div class="notice">${esc(t('rules_sample'))}</div>` : ''}
          <table class="t" style="margin-top:10px">${Object.values(rules.leadTimes).map((r) => `<tr><td>${esc(r[S.lang] || r.en)}</td><td>−${r.daysBefore} d</td></tr>`).join('')}${Object.values(rules.postEvent).map((r) => `<tr><td>${esc(r[S.lang] || r.en)}</td><td>+${r.daysAfter} d</td></tr>`).join('')}
          <tr><td>${esc(t('r_sig'))}</td><td>&gt; RM ${rules.budget.advisorSignatureAbove} / &gt; RM ${rules.budget.ecaApprovalAbove}</td></tr><tr><td>${esc(t('r_food'))}</td><td>RM ${rules.budget.maxFoodPerPerson}</td></tr><tr><td>${esc(t('r_quotes'))}</td><td>RM ${rules.budget.quotesRequiredAbove}</td></tr><tr><td>${esc(t('r_end'))}</td><td>${rules.time.latestEnd}</td></tr></table>
        </div>
        <div class="card pad"><h3>🧪 ${esc(t('tests_title'))}</h3>
          ${rep.missing ? `<p class="small muted">${esc(t('tests_none'))}</p>` : `<div class="small muted">${esc(t('run_at'))}: ${esc(new Date(rep.runAt).toLocaleString())} · ${esc(rep.mode)}</div>
            <table class="t" style="margin-top:8px">${rep.suites.map((su) => `<tr><td>${esc(su.name)}</td><td><b>${su.passed}/${su.total}</b> ${esc(t('passed'))}</td><td>${su.metric ? esc(su.metric) : ''}</td></tr>`).join('')}</table>`}
        </div>
      </div>`;
  }

  /* ================================================================ */
  /* actions                                                           */
  /* ================================================================ */
  document.addEventListener('click', async (e) => {
    const langBtn = e.target.closest('.lang button');
    if (langBtn) { S.lang = langBtn.dataset.lang; localStorage.setItem('cp_lang', S.lang); S.docLang = null; await loadState(); route(); return; }
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act; const ev = S.event;
    try {
      switch (act) {
        case 'example': $('#req').value = el.dataset.text; $('#req').focus(); break;
        case 'plan': plan(); break;
        case 'answer': answer(); break;
        case 'tab': S.tab = el.dataset.tab; renderEvent(); break;
        case 'chat': S.chatOpen = true; renderChat(); break;
        case 'closechat': closeChat(); break;
        case 'ask': sendChat(el.dataset.text); break;
        case 'send': sendChat($('#chatIn').value); break;
        case 'edit': editModal(); break;
        case 'delete': if (confirm(t('delete_confirm'))) { await api('DELETE', '/api/events/' + ev.id); await loadState(); location.hash = '#/planner'; } break;
        case 'approve': {
          let r = await api('POST', `/api/events/${ev.id}/approve`, {});
          if (!r.ok) { if (!confirm(t('approve_blocked') + '\n\n' + r.blocking.map((b) => '⛔ ' + b.message).join('\n'))) break; r = await api('POST', `/api/events/${ev.id}/approve`, { force: true }); }
          S.event = r.event; renderEvent(); confetti(); toast(t('approved_toast')); await loadState(); break;
        }
        case 'msdone': {
          const tasks = (ev.tasks || []).filter((x) => x.milestoneId === el.dataset.ms);
          const allDone = tasks.length && tasks.every((x) => x.status === 'done');
          for (const tk of tasks) { const r = await api('POST', `/api/events/${ev.id}/tasks/${tk.id}`, { status: allDone ? 'todo' : 'done' }); S.event = r.event; }
          if (!allDone && tasks.length) confetti();
          renderEvent(); break;
        }
        case 'addtask': { const title = $('#newTask').value.trim(); if (!title) break; const r = await api('POST', `/api/events/${ev.id}/tasks`, { title, due: $('#newDue').value }); S.event = r.event; renderEvent(); break; }
        case 'readtext': readReceipt({ text: $('#rtext').value }); break;
        case 'savereceipt': saveReceipt(); break;
        case 'delreceipt': { const r = await api('DELETE', `/api/events/${ev.id}/receipts/${el.dataset.id}`); S.event = r.event; renderEvent(); break; }
        case 'claim': S.docSel = 'reimbursement_claim'; S.tab = 'docs'; { const r = await api('POST', `/api/events/${ev.id}/draft`, { kind: 'reimbursement_claim', docLang: S.docLang || S.lang }); S.event = r.event; } renderEvent(); break;
        case 'docsel': S.docSel = el.dataset.kind; renderTab(); break;
        case 'gendoc': {
          S.docLang = $('#docLang').value;
          el.disabled = true; el.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span>';
          const r = await api('POST', `/api/events/${ev.id}/draft`, { kind: S.docSel, docLang: S.docLang }); S.event = r.event; renderEvent(); break;
        }
        case 'savedoc': { const r = await api('POST', `/api/events/${ev.id}/docs/${el.dataset.id}`, { body: $('#docBody').value, status: $('#docStatus').value }); S.event = r.event; renderEvent(); toast(t('saved')); break; }
        case 'copydoc': await navigator.clipboard.writeText($('#docBody').value); toast(t('copied')); break;
        case 'dldoc': { const blob = new Blob([$('#docBody').value], { type: 'text/plain;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = el.dataset.name.replace(/[\\/:*?"<>|]/g, '_') + '.txt'; a.click(); break; }
        case 'restore': { const i = $('#hist').value; if (i === '') break; const r = await api('POST', `/api/events/${ev.id}/docs/${el.dataset.id}`, { restore: Number(i) }); S.event = r.event; renderEvent(); break; }
        case 'star': S.rating = Number(el.dataset.n); renderTab(); break;
        case 'sendfb': { if (!S.rating) break; const r = await api('POST', `/api/events/${ev.id}/feedback`, { rating: S.rating, comment: $('#fbc').value }); S.event = r.event; S.rating = 0; renderEvent(); confetti(); toast(t('thanks_fb')); break; }
        case 'summary': { el.disabled = true; el.innerHTML = '<span class="thinking"><i></i><i></i><i></i></span>'; const r = await api('POST', `/api/events/${ev.id}/summary`, {}); S.event = r.event; renderEvent(); break; }
        case 'savellm': { await api('POST', '/api/settings', { baseUrl: $('#s_base').value, model: $('#s_model').value, visionModel: $('#s_vision').value, apiKey: $('#s_key').value, disabled: $('#s_dis').checked }); await loadState(); toast(t('saved')); renderSettings(); break; }
        case 'testllm': { $('#connRes').textContent = '…'; const r = await api('POST', '/api/settings/test', {}); $('#connRes').innerHTML = r.ok ? `<span style="color:var(--ok)">${esc(t('conn_ok', { ms: r.ms }))}</span>` : `<span style="color:var(--bad)">${esc(t('conn_fail', { e: r.error }))}</span>`; break; }
        case 'saveclub': await api('POST', '/api/club', { name: $('#c_name').value, intro: $('#c_intro').value }); await loadState(); toast(t('saved')); break;
        case 'reset': if (confirm(t('reset_confirm'))) { await api('POST', '/api/reset', {}); if (window.Campus) await window.Campus.reset(); S.lastRun = null; await loadState(); location.hash = '#/planner'; route(); } break;
      }
    } catch (err) { fail(err); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeChat(); const m = $('.modal-bg'); if (m) m.remove(); } });

  // shared helpers for the campus module (public/campus.js)
  window.CPX = { S, t, esc, api, toast, fail, fmtDate, rel, dayDiff, tint, shade, confetti, money, renderShell, loadState, route };

  window.addEventListener('hashchange', () => { S.tab = location.hash.startsWith('#/e/') && S.event && location.hash.includes(S.event.id) ? S.tab : 'overview'; route(); });
  route();
})();
