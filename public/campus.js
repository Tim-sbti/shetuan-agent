/* ClubPilot Campus front end: student and organiser pages, concierge panel, notifications and search.
   No framework. Shared helpers come from app.js (window.CPX); icons from icons.js (window.ICON). */
(() => {
  'use strict';
  const X = () => window.CPX;
  const I = (n, c = '') => window.ICON(n, c);
  const $ = (s, r = document) => r.querySelector(s);
  const C = {
    data: null, chat: [], busy: false, compare: [], compareOut: null,
    evCat: 'all', evFlag: '', evView: 'grid', calOffset: 0, oppKind: 'all', oppSaved: false, pjFilter: 'all',
    clubCat: 'all', clubQ: '', clubFollow: false, meTab: 'overview', hubTab: 'overview', clubTab: 'overview', netTab: 'resources',
    extract: null, match: null, allMatch: null, talent: null, cv: null, memory: null, handover: null, wishes: null,
    star: 0, posterImage: null, notif: { items: [], unread: 0 }, pjSuggest: null, pf: null, pal: { idx: 0, items: [] }
  };

  /* ---------------- helpers ---------------- */
  const zh = () => X().S.lang === 'zh';
  const LG = () => X().S.lang;
  // Malay / Russian: look the English string up in public/lang-*.js; strings built at run time are matched against patterns
  const L10 = () => (window.L10N || {})[LG()];
  const PATC = {};
  const trL = (en) => {
    const L = L10(); if (!L || typeof en !== 'string') return en;
    if (L.dict[en] != null) return L.dict[en];
    const rx = PATC[LG()] || (PATC[LG()] = L.pat.map(([re, t]) => [new RegExp(re), t]));
    // parts filled in at run time (titles, club names) are looked up too
    for (const [re, t] of rx) { const m = re.exec(en); if (m) return t.replace(/\{(\d)\}/g, (_, i) => { const v = m[+i + 1] || ''; return L.dict[v] != null ? L.dict[v] : v; }); }
    return en;
  };
  const tx = (en, z) => (zh() ? z : LG() === 'en' ? en : trL(en));
  const ZHC = () => window.CONTENT_ZH || {};
  const ISO = /\d{4}-\d\d-\d\d/g;
  const ztZh = (s) => { if (ZHC()[s]) return ZHC()[s]; const ds = s.match(ISO); if (!ds) return s; const k = ZHC()[s.replace(ISO, '{date}')]; let i = 0; return k ? k.replace(/\{date\}/g, () => ds[i++]) : s; };
  const zt = (s) => (typeof s !== 'string' || !s || LG() === 'en' ? s : zh() ? ztZh(s) : trL(s)); // display text for demo data and notifications
  const esc = (s) => X().esc(zt(s));
  const resc = (s) => X().esc(s); // raw: for edit fields, so saving never overwrites the stored text
  const D = () => C.data;
  const today = () => C.data.today;
  const byId = (a, id) => (a || []).find((x) => x.id === id);
  const club = (id) => byId(D().clubs, id);
  const student = (id) => byId(D().students, id);
  const me = () => student(D().persona.studentId);
  const myClub = () => club(D().persona.clubId);
  const cname = (c) => (c ? (zh() ? c.zh || c.name : c.name) : '');
  const TAGS = () => Object.keys(D().labels.en);
  const tagL = (t) => (D().labels[X().S.lang] || D().labels.en)[t] || (PROG[t] ? progL(t) : t); // a few club tags reuse programme keys (e.g. business)
  const PROG = { accounting: ['Accounting', '会计'], finance: ['Finance', '金融'], business: ['Business', '商科'], cs: ['Computer Science', '计算机'], communication: ['Communication', '传媒'], design: ['Design', '设计'], engineering: ['Engineering', '工程'], chinese: ['Chinese Studies', '中文'], economics: ['Economics', '经济'], law: ['Law', '法律'] };
  const progL = (p) => (PROG[p] ? tx(PROG[p][0], PROG[p][1]) : p || '');
  const days = (iso) => X().dayDiff(iso, today());
  const fmt = (iso) => X().fmtDate(iso);
  const left = (iso) => { if (!iso) return ''; const n = days(iso); return n < 0 ? tx('closed', '已截止') : n === 0 ? tx('today', '今天') : tx(`${n}d left`, `剩 ${n} 天`); };
  const CAT = { workshop: ['#4f46e5', 'Workshop', '工作坊'], talk: ['#2563eb', 'Talk', '讲座'], competition: ['#d97706', 'Competition', '比赛'], sports: ['#16a34a', 'Sports', '体育'], performance: ['#db2777', 'Performance', '演出'], social: ['#c026d3', 'Social', '社交'], career: ['#0f766e', 'Career', '职业'], volunteer: ['#65a30d', 'Volunteer', '志愿'], culture: ['#dc2626', 'Culture', '文化'] };
  const catL = (c) => (CAT[c] ? tx(CAT[c][1], CAT[c][2]) : c);
  const evColor = (e) => (club(e.clubId || e.org) || {}).color || (CAT[e.category] || ['#4f46e5'])[0];
  const cover = (c) => `background:linear-gradient(135deg, ${c} 0%, ${X().shade(c, 70)} 100%)`;
  const hx = (h) => { h = String(h || '#4f46e5').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
  const mix = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const POP = ['#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#c084fc', '#22d3ee', '#fb7185', '#a5b4fc'];
  let artN = 0;
  // deterministic generated cover art: gradient + blurred colour blobs + one of four patterns + sparkles
  function art(seed, color) {
    const h = hue(seed); const rnd = (k) => { const x = Math.sin(h * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const id = 'ar' + (++artN); const f0 = (v) => v.toFixed(0);
    const dark = mix(color, '#0b1020', 0.32), lite = mix(color, '#ffffff', 0.38);
    const p1 = POP[h % POP.length], p2 = POP[(h + 3) % POP.length];
    const kind = h % 4; let deco = '';
    if (kind === 0) deco = `<rect width="400" height="220" fill="url(#${id}d)" opacity=".22"/>`;
    if (kind === 1) deco = [44, 78, 112, 146, 180].map((r) => `<circle cx="${f0(330 - rnd(9) * 60)}" cy="${f0(40 + rnd(8) * 40)}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>`).join('');
    if (kind === 2) deco = [0, 1, 2, 3].map((i) => { const y = f0(60 + i * 40 + rnd(i) * 10); return `<path d="M-10 ${y} C 90 ${y - 34}, 190 ${+y + 34}, 410 ${y - 6}" fill="none" stroke="#fff" stroke-opacity="${(0.1 + i * 0.04).toFixed(2)}" stroke-width="2"/>`; }).join('');
    if (kind === 3) deco = `<rect width="400" height="220" fill="url(#${id}l)" opacity=".16"/>`;
    const spark = [0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${f0(rnd(i + 20) * 400)}" cy="${f0(rnd(i + 30) * 220)}" r="${(1.2 + rnd(i + 40) * 2.2).toFixed(1)}" fill="#fff" opacity="${(0.35 + rnd(i + 50) * 0.5).toFixed(2)}"/>`).join('');
    return `<svg class="art" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lite}"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="${dark}"/></linearGradient><filter id="${id}f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="34"/></filter><pattern id="${id}d" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#fff"/></pattern><pattern id="${id}l" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="1.6" height="18" fill="#fff"/></pattern><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".26"/></linearGradient></defs><rect width="400" height="220" fill="url(#${id}g)"/><g filter="url(#${id}f)"><circle cx="${f0(290 + rnd(1) * 100)}" cy="${f0(10 + rnd(2) * 60)}" r="${f0(80 + rnd(3) * 40)}" fill="${p1}" opacity=".75"/><circle cx="${f0(20 + rnd(4) * 120)}" cy="${f0(170 + rnd(5) * 50)}" r="${f0(70 + rnd(6) * 40)}" fill="${p2}" opacity=".6"/><circle cx="${f0(160 + rnd(7) * 80)}" cy="100" r="54" fill="${lite}" opacity=".5"/></g>${deco}${spark}<rect width="400" height="220" fill="url(#${id}s)"/></svg>`;
  }
  const KCOL = { competition: '#f59e0b', role: '#4f46e5', crew: '#ec4899', visit: '#0d9488', ambassador: '#a855f7', research: '#2563eb', volunteer: '#16a34a', event: '#4f46e5', opportunity: '#6366f1', project: '#7c3aed' };
  // display-only: maps the engine's open-ended fit score onto a friendly 40–98% scale (the raw score stays in the tooltip)
  const fitPct = (sc) => Math.round(Math.min(98, 40 + 58 * (1 - Math.exp(-Math.max(0, Number(sc) || 0) / 8))));
  const fitRing = (sc, cls = '') => { const p = fitPct(sc); return `<span class="fit ${cls} ${p < 70 ? 'mid' : ''}" style="--p:${p}" title="${esc(tx(`Match ${p}% (fit score ${sc}); see the reasons below`, `匹配度 ${p}%（匹配分 ${sc}），原因见下方`))}"><b>${p}%</b></span>`; };
  const sh2 = (ic, title, sub, href, more) => `<div class="sh2"><div class="l"><span class="ic">${I(ic)}</span><div><h2>${esc(title)}</h2>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</div></div>${href ? `<a class="more" href="${href}">${esc(more)}${I('arrow-r', 'sm')}</a>` : ''}</div>`;
  const ktileG = (k, sm) => { const c = KCOL[k] || '#6366f1'; return `<span class="ktile" style="${sm ? 'width:32px;height:32px;border-radius:9px;' : ''}--kc:${c};background:linear-gradient(135deg, ${mix(c, '#ffffff', 0.25)}, ${c})">${I(kindI(k))}</span>`; };
  const pfPct = (s) => Math.round(([s.skills.length, s.goals.length, s.interests.length, (s.availability || []).length, s.bio, s.openToShortTerm, (s.follows || []).length].filter(Boolean).length / 7) * 100);
  const ringSvg = (p, size = 58) => { const r = size / 2 - 4, L = 2 * Math.PI * r; return `<span class="ringsv" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="5"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(L * p) / 100} ${L}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><b>${p}%</b></span>`; };
  const KIND = { competition: ['trophy', 'Competition', '比赛'], role: ['users', 'Club role', '社团职位'], crew: ['camera', 'Event crew', '活动帮手'], visit: ['building', 'Company visit', '企业参访'], ambassador: ['megaphone', 'Ambassador', '校园大使'], research: ['book', 'Research', '科研'], volunteer: ['heart', 'Volunteer', '志愿'], event: ['calendar', 'Event', '活动'], opportunity: ['sparkles', 'Opportunity', '机会'], project: ['rocket', 'Project slot', '项目招人'] };
  const kindL = (k) => (KIND[k] ? tx(KIND[k][1], KIND[k][2]) : k);
  const kindI = (k) => (KIND[k] || KIND.opportunity)[0];
  const SRC = { official: ['building', 'Official', '官方', 'ok'], public: ['megaphone', 'Public channel', '公开渠道', 'info'], student: ['user', 'Student post', '同学发布', 'violet'], ai: ['bot', 'AI-extracted', 'AI 提取', 'warn'], wish: ['bulb', 'From wishes', '来自需求', 'warn'] };
  const srcBadge = (s) => { const v = SRC[(s && s.type) || 'official'] || SRC.official; return `<span class="pill ${v[3]}" title="${esc((s && (s.note || s.by)) || '')}">${I(v[0], 'sm')}${esc(tx(v[1], v[2]))}</span>`; };
  const hue = (id) => { let h = 0; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const avatar = (s, size = 28) => `<span class="av" title="${esc(s ? s.name : '')}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px;font-weight:650;background:hsl(${hue(s && s.id)} 70% 92%);color:hsl(${hue(s && s.id)} 45% 30%)">${esc(initials(s && s.name))}</span>`;
  const tile = (c, cls = '') => (c ? `<span class="tile ${cls}" style="background:${c.color}1f">${esc(c.emoji)}</span>` : `<span class="tile ${cls}" style="background:var(--accent-soft);color:var(--accent)">${I('sparkles')}</span>`);
  const kTile = (k, cls = '') => `<span class="tile ${cls}" style="background:var(--accent-soft);color:var(--accent)">${I(kindI(k), 'lg')}</span>`;
  const WDS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], ms: ['Ahd', 'Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab'], ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] };
  const WD = new Proxy(WDS, { get: (o, k) => o[k] || o.en });
  const MONS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ms: ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'], ru: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] };
  const MON = new Proxy([], { get: (o, k) => (MONS[LG()] || MONS.en)[k] });
  const dblock = (iso, color) => { const [y, m, d] = iso.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return `<div class="dblock"><div class="m" style="background:${color}">${zh() ? m + '月' : MON[m - 1]}</div><div class="d">${d}</div><div class="w">${WD[X().S.lang][wd]}</div></div>`; };
  const stars = (n) => '★'.repeat(Math.round(n || 0)) + '☆'.repeat(5 - Math.round(n || 0));
  const api = (m, u, b) => X().api(m, u, b);
  const toast = (m) => X().toast(m);
  const pill = (txt, cls = '', icon = '') => `<span class="pill ${cls}">${icon ? I(icon, 'sm') : ''}${esc(txt)}</span>`;
  // club space: membership and powers of the current student (the organiser view of a club acts as its committee)
  const myMem = (cid) => (((me() || {}).clubs) || []).find((m) => m.clubId === cid && !m.to);
  const power = (c) => { const m = myMem(c.id); const organiser = D().persona.clubId === c.id; return { m, organiser, member: !!m || organiser, canPost: organiser || !!(m && m.canPost), canManage: organiser || !!(m && m.rank === 'president') }; };
  const RANK = { president: ['President', '社长', 'violet'], officer: ['Officer', '干部', 'info'], member: ['Member', '成员', ''] };
  const rankPill = (m) => { const r = RANK[(m && m.rank) || 'member']; return `<span class="pill ${r[2]}">${esc(tx(r[0], r[1]))}</span>`; };
  const agoTxt = (iso) => { const n = -days(iso); return n <= 0 ? tx('today', '今天') : tx(`${n}d ago`, `${n} 天前`); };
  function annCard(c, a, pw, compact) {
    const s = a.by === 'club' ? null : student(a.by);
    const m = s && (s.clubs || []).find((x) => x.clubId === c.id);
    const mine = s && me() && s.id === me().id;
    const acts = !compact && (pw.canManage || mine) ? `<div class="ann-acts">${pw.canManage ? `<button class="btn sm ghost" data-c="an-pin" data-id="${c.id}" data-v="${a.id}" data-p="${a.pinned ? '' : '1'}">${I('pin', 'sm')}${esc(a.pinned ? tx('Unpin', '取消置顶') : tx('Pin', '置顶'))}</button>` : ''}<button class="btn sm ghost" data-c="an-del" data-id="${c.id}" data-v="${a.id}" aria-label="${esc(tx('Delete', '删除'))}">${I('trash', 'sm')}</button></div>` : '';
    return `<div class="ann ${a.pinned ? 'pinned' : ''} ${compact ? 'compact' : ''}">
      <div class="ann-h">${s ? avatar(s, 36) : tile(c)}<div class="ann-w"><div class="row" style="gap:6px;flex-wrap:wrap"><b>${esc(s ? s.name : tx('Club committee', '社团干事会'))}</b>${m ? rankPill(m) : ''}</div>
        <div class="tiny soft">${esc(agoTxt(a.at))}${a.audience === 'members' ? ' · ' + esc(tx('members only', '仅成员可见')) : ''}</div></div>
        ${a.pinned ? pill(tx('Pinned', '置顶'), 'warn', 'pin') : ''}${acts}</div>
      <div class="ann-t">${esc(a.key === 'welcome' ? tx(`Welcome to ${cname(c)}!`, `欢迎来到${cname(c)}！`) : a.title)}</div><div class="ann-b">${esc(a.body)}</div></div>`;
  }
  const tagChips = (tags) => (tags || []).map((t) => `<span class="tag">${esc(tagL(t))}</span>`).join('');
  const empty = (icon, txt, extra = '') => `<div class="card empty"><div class="big">${I(icon, 'lg')}</div><div>${esc(txt)}</div>${extra}</div>`;
  const tabs = (key, list, cur) => `<div class="tabs">${list.map(([k, l, n, ic]) => `<button class="${cur === k ? 'on' : ''}" data-c="tab" data-k="${key}" data-v="${k}">${ic ? I(ic, 'sm') : ''}${esc(l)}${n ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>`;
  const thinking = () => '<span class="thinking"><i></i><i></i><i></i></span>';
  const ph = (title, sub, actions = '') => `<div class="ph"><div><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div>${actions ? `<div class="row wrap">${actions}</div>` : ''}</div>`;
  const back = (href, label) => `<a class="btn ghost sm" style="margin:12px 0 4px -8px" href="${href}">${I('arrow-l', 'sm')}${esc(label)}</a>`;
  const avg = (a, k) => (a.length ? Math.round((a.reduce((s, r) => s + r[k], 0) / a.length) * 10) / 10 : null);
  const ST = { applied: ['Applied', '已申请', ''], interview: ['Interview', '面试', 'info'], offer: ['Offer', '录取', 'ok'], accepted: ['Joined', '已加入', 'ok'], rejected: ['Closed', '未通过', 'bad'], withdrawn: ['Withdrawn', '已撤回', ''], proposed: ['Proposed', '待回复', 'warn'], open: ['Open call', '公开征集', 'warn'], agreed: ['Agreed', '已达成', 'ok'], declined: ['Declined', '已婉拒', 'bad'], done: ['Done', '已完成', 'violet'], sent: ['Waiting for reply', '等待回复', 'warn'], recruiting: ['Recruiting', '招人中', 'ok'], full: ['Team full', '已满员', ''] };
  const stPill = (st) => { const v = ST[st] || [st, st, '']; return `<span class="pill ${v[2]}"><span class="dot"></span>${esc(tx(v[0], v[1]))}</span>`; };

  const RICON = { goal: 'target', skill: 'tool', interest: 'heart', programme: 'grad', friends: 'users', closing: 'clock', fits_time: 'clock', clash: 'alert', kind: 'check', full: 'alert', applied: 'check', level: 'tool', experience: 'file', rating: 'star', open: 'check', not_open: 'alert', available: 'clock', unavailable: 'alert', busy: 'alert', member: 'home', tags: 'link', type: 'box', swap: 'swap', follows: 'bookmark' };
  function reasonText(r) {
    switch (r.k) {
      case 'goal': return tx(`your goal: ${tagL(r.tag)}`, `符合目标：${tagL(r.tag)}`);
      case 'skill': return tx(`uses your ${tagL(r.tag)}`, `用上你的${tagL(r.tag)}`);
      case 'interest': return tx(`you like ${tagL(r.tag)}`, `你喜欢${tagL(r.tag)}`);
      case 'programme': return tx(`fits ${progL(r.p)}`, `和${progL(r.p)}专业相关`);
      case 'friends': return tx(`${r.ids.length} friend${r.ids.length > 1 ? 's' : ''} going`, `${r.ids.length} 位朋友感兴趣`);
      case 'closing': return tx(`closes in ${r.days}d`, `${r.days} 天内截止`);
      case 'fits_time': return tx('fits your free time', '时间合适');
      case 'clash': return tx('may clash with classes', '可能和课程冲突');
      case 'kind': return tx('what you asked for', '你要找的类型');
      case 'full': return tx('full', '已满');
      case 'applied': return tx('already applied', '已申请');
      case 'level': return tx(`${tagL(r.tag)} level ${r.v}/3`, `${tagL(r.tag)} ${r.v}/3 级`);
      case 'experience': return tx(`did: ${r.title}`, `做过：${zt(r.title)}`);
      case 'rating': return tx(`rated ${r.v} by organisers`, `组织者评分 ${r.v}`);
      case 'open': return tx('open to short gigs', '接受短期任务');
      case 'not_open': return tx('not taking short gigs', '暂不接短期任务');
      case 'available': return tx('free then', '那时有空');
      case 'unavailable': return tx('usually busy then', '那时通常没空');
      case 'busy': return tx(`going to ${r.title}`, `已打算参加 ${zt(r.title)}`);
      case 'member': return tx('already in your club', '已是本社成员');
      case 'tags': return tx(`matches: ${r.tags.map(tagL).join(', ')}`, `匹配：${r.tags.map(tagL).join('、')}`);
      case 'type': return tx(`same type: ${r.type}`, `同类资源：${r.type}`);
      case 'swap': return tx(`swap: they need "${r.theyNeed}", you offer "${r.weOffer}"`, `可互换：他们需要「${zt(r.theyNeed)}」，你们能提供「${zt(r.weOffer)}」`);
      case 'follows': return tx('a club you follow', '你关注的社团');
      default: return '';
    }
  }
  const NEG = ['clash', 'full', 'unavailable', 'busy', 'not_open'];
  const reasons = (rs, n = 3) => `<div class="reasons">${(rs || []).filter((r) => reasonText(r)).slice(0, n).map((r) => `<span class="rchip ${NEG.includes(r.k) ? 'neg' : ''}">${I(RICON[r.k] || 'check')}${esc(reasonText(r))}</span>`).join('')}</div>`;

  function itemLink(it) {
    if (it.kind === 'event') return `#/ev/${it.id}`;
    if (it.kind === 'opportunity') return `#/opps?o=${it.id}`;
    if (it.kind === 'role') return `#/club/${it.id.split(':')[0]}?tab=join`;
    if (it.kind === 'project') return `#/projects?p=${it.projectId}`;
    return '#/';
  }
  function matchCard(it) {
    const c = club(it.org) || club(it.clubId);
    const k = it.oppKind || it.kind;
    const col = it.kind === 'event' ? evColor(it) : c ? c.color : KCOL[k] || '#6366f1';
    const when = it.date ? fmt(it.date) : it.deadline ? tx('Apply by ', '截止 ') + fmt(it.deadline) : '';
    return `<a class="card mcard2" href="${itemLink(it)}">
      <div class="mc-cover">${art(it.id, col)}<span class="mc-kind glass">${I(kindI(k))}${esc(kindL(k))}</span>${fitRing(it.score)}${when ? `<span class="mc-date">${I(it.date ? 'calendar' : 'clock')}${esc(when)}</span>` : ''}</div>
      <div class="mc-body"><div class="mc-org">${c ? tile(c, 'xs') : ''}<span>${esc(c ? cname(c) : it.orgName || '')}</span></div>
        <div class="mc-t">${esc(it.title)}</div>${reasons(it.reasons)}</div>
    </a>`;
  }

  /* ---------------- data + routing ---------------- */
  async function load(force) { if (!C.data || force) C.data = await api('GET', '/api/campus/state'); }
  const invalidate = () => { C.match = null; C.allMatch = null; C.wishes = null; };
  const qs = (h) => Object.fromEntries(new URLSearchParams(h.split('?')[1] || ''));
  const NAV = { discover: ['Discover', '发现', 's'], events: ['Events', '活动', 's'], clubs: ['Clubs', '社团', 's'], opps: ['Opportunities', '机会', 's'], projects: ['Projects', '组队项目', 's'], me: ['Me', '我的', 's'], hub: ['Club Hub', '社团后台', 'c'], talent: ['Talent', '人才招募', 'c'], network: ['Resources & collabs', '资源与合作', 'c'], wishes: ['Wish board', '需求墙', 'c'], planner: ['Event planner', '活动策划', 'c'], settings: ['Settings', '设置', ''] };
  function navKey(h) {
    const p = h.split('?')[0];
    if (p === '/' || p === '') return 'discover';
    if (/^\/(events|ev\/|add)/.test(p)) return 'events';
    if (/^\/(clubs|club\/)/.test(p)) return 'clubs';
    if (/^\/opps/.test(p)) return 'opps';
    if (/^\/projects/.test(p)) return 'projects';
    if (/^\/me/.test(p)) return 'me';
    if (/^\/hub/.test(p)) return 'hub';
    if (/^\/talent/.test(p)) return 'talent';
    if (/^\/(network|connect)/.test(p)) return 'network';
    if (/^\/wishes/.test(p)) return 'wishes';
    if (/^\/(planner|e\/)/.test(p)) return 'planner';
    if (/^\/settings/.test(p)) return 'settings';
    return '';
  }
  // runs on every route (planner pages included): crumb, persona box, badges
  function chrome(h) {
    document.body.classList.remove('side-open');
    closePop();
    document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
    { const k0 = navKey(h); const pe = $('#ddClub .tn-pill'); if (pe) pe.classList.toggle('active', !!(NAV[k0] && NAV[k0][2] === 'c')); }
    const k = navKey(h); const n = NAV[k];
    const crumb = $('#crumb');
    if (crumb && n) crumb.innerHTML = `${n[2] ? `<span>${esc(n[2] === 's' ? tx('Student', '学生') : tx('Club organiser', '社团干部'))}</span>${I('chev-r', 'sm')}` : ''}<b>${esc(tx(n[0], n[1]))}</b>`;
    if (C.data) { renderWho(); loadNotif(); } else load().then(() => { renderWho(); loadNotif(); }).catch(() => {});
    if ($('#cpanel').classList.contains('open')) paintPanel();
  }
  function renderWho() {
    const s = me(); const c = myClub(); const ma = $('#meAv'); if (ma) ma.innerHTML = avatar(s, 38); const box = $('#whoBox'); if (!box) return;
    box.innerHTML = `<div class="who">${avatar(s, 30)}<div style="flex:1;min-width:0"><div class="lbl">${esc(tx('Viewing as student', '学生身份'))}</div><select data-c-change="persona-student" aria-label="Student persona">${D().students.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div></div>
      <div class="who">${tile(c, 'sm')}<div style="flex:1;min-width:0"><div class="lbl">${esc(tx('Organiser of', '社团干部'))}</div><select data-c-change="persona-club" aria-label="Club persona">${D().clubs.map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(cname(x))}</option>`).join('')}</select></div></div>`;
  }

  async function render(h) {
    const skT = setTimeout(() => { $('#app').innerHTML = `<div class="skeleton sk-hero"></div><div class="grid g3" style="margin-top:24px">${'<div class="skeleton sk-card"></div>'.repeat(3)}</div>`; }, 180);
    try { await renderInner(h); } finally { clearTimeout(skT); }
  }
  async function renderInner(h) {
    await load();
    X().tint('#4f46e5');
    const LEG = { talent: '/talent', resources: '/network', collabs: '/network?tab=collabs', wishes: '/wishes' };
    const path0 = h.split('?')[0]; const q0 = qs(h);
    if (path0 === '/connect') { location.replace('#' + (LEG[q0.tab] || '/network')); return; }
    if (path0 === '/opps' && q0.p) { location.replace('#/projects?p=' + q0.p); return; }
    const path = path0; const q = q0;
    let html;
    if (path === '/' || path === '') html = await pageDiscover();
    else if (path === '/events') html = pageEvents();
    else if (path.startsWith('/ev/')) html = pageEvent(path.split('/')[2]);
    else if (path === '/add') html = pageAdd();
    else if (path === '/clubs') html = pageClubs();
    else if (path === '/clubs/new') html = pageNewClub();
    else if (path.startsWith('/club/')) { const cid = path.split('/')[2]; if (q.tab) C.clubTab = q.tab; else if (C.lastClub !== cid) C.clubTab = 'overview'; C.lastClub = cid; html = pageClub(cid); }
    else if (path === '/opps') html = await pageOpps();
    else if (path === '/projects') html = pageProjects(q);
    else if (path === '/me') { if (q.tab) C.meTab = q.tab; html = pageMe(); }
    else if (path === '/hub') { if (q.tab) C.hubTab = q.tab; html = await pageHub(); }
    else if (path === '/talent') html = pageTalent();
    else if (path === '/network') { if (q.tab) C.netTab = q.tab; html = await pageNetwork(); }
    else if (path === '/wishes') html = await pageWishes();
    else html = empty('compass', tx('Page not found', '页面不存在'));
    $('#app').innerHTML = `<div class="fade-in">${html}</div>`;
    after(q);
  }
  function countUp() {
    document.querySelectorAll('#app [data-count]').forEach((el) => {
      const raw = String(el.dataset.count); const m = raw.match(/^(\d+)(%?)$/); if (!m || +m[1] < 2) return;
      const to = +m[1]; const t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 800); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + m[2]; if (k < 1) requestAnimationFrame(step); };
      el.textContent = '0' + m[2]; requestAnimationFrame(step);
    });
  }
  function after(q) {
    countUp();
    const id = q.o || q.p;
    if (id) { const el = document.getElementById(id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } }
    const f = $('#posterFile');
    if (f) f.addEventListener('change', () => { const file = f.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => { C.posterImage = { url: r.result, name: file.name }; $('#posterName').textContent = file.name; }; r.readAsDataURL(file); });
    const pf = $('#photoFile');
    if (pf) pf.addEventListener('change', () => uploadPhoto(pf));
  }
  const rerender = () => render(location.hash.replace(/^#/, '') || '/');

  /* ================================================================ */
  /* concierge: shared by Discover and the side panel                 */
  /* ================================================================ */
  const EXAMPLES = {
    en: ["I'm an accounting student who wants investment research experience, and I can do photography", 'Compare FIS, Business Case Club and PhotoSoc', 'We need 2 photographers and an MC this Saturday', 'How did we get sponsors for the futsal tournament last year?', 'What do students want that no club offers yet?', 'Turn my campus experience into CV bullets', 'Any events this weekend?', 'What are my deadlines?'],
    zh: ['我是会计专业学生，想积累投资研究经验，也会摄影', '对比金融投资协会、商业案例社和摄影协会', '这周六需要 2 个摄影和 1 个主持', '我们去年怎么拉到 futsal 比赛赞助的？', '学生最想要什么活动？', '把我的校园经历写成简历要点', '这个周末有什么活动？', '我最近有哪些截止？']
  };
  function msgHTML(m, compact) {
    if (m.role === 'user') return `<div class="bubble me">${esc(m.content)}</div>`;
    return `<div class="ans">
      <div class="bubble">${esc(m.content)}${m.note ? `<div class="notice" style="margin-top:8px">${esc(m.note)}</div>` : ''}</div>
      ${(m.cards || []).map((c) => renderCard(c, compact)).join('')}
      ${(m.trace || []).length ? `<details class="small"><summary class="tiny muted">${esc(tx(`Agent trace · ${m.trace.length} tool call${m.trace.length > 1 ? 's' : ''} · ${m.ms} ms · ${m.mode}`, `执行轨迹 · ${m.trace.length} 次工具调用 · ${m.ms} 毫秒 · ${m.mode}`))}</summary>
        <div class="trace-row" style="margin-top:6px">${m.trace.map((t) => `<span class="tchip"><span class="by ${t.by}">${t.by}</span>${esc(t.tool)}(${esc(Object.keys(t.args || {}).join(', '))}) · ${t.ms}ms ${t.ok ? '✓' : '✗'}</span>`).join('')}</div></details>` : ''}
    </div>`;
  }
  function chatHTML(compact) {
    if (!C.chat.length) {
      if (!compact) return '';
      return `<div class="col-flex"><p class="small muted" style="margin:0">${esc(tx('Ask in plain English or Chinese. The concierge picks tools (matching, club wiki, talent search, club memory, CV…), explains every result and shows its trace.', '用中文或英文直接问。助手会自己选择工具（匹配、社团百科、人才搜索、社团记忆、简历……），解释每条结果，并展示执行轨迹。'))}</p>
        <div class="chips">${(EXAMPLES[X().S.lang] || EXAMPLES.en).map((e) => `<button class="chip" data-c="example" data-text="${esc(e)}">${esc(e.length > 40 ? e.slice(0, 38) + '…' : e)}</button>`).join('')}</div></div>`;
    }
    return `<div class="chatlog">${C.chat.slice(-10).map((m) => msgHTML(m, compact)).join('')}${C.busy ? `<div class="bubble" style="align-self:flex-start">${thinking()}</div>` : ''}</div>`;
  }
  function paintChat() {
    const out = $('#askOut'); if (out) out.innerHTML = C.chat.length ? `<div class="card pad" style="margin-top:14px">${chatHTML(false)}</div>` : '';
    const pm = $('#cmsgs'); if (pm) { pm.innerHTML = chatHTML(true); pm.scrollTop = pm.scrollHeight; }
  }
  async function ask(text) {
    const src = $('#cpanel').classList.contains('open') ? $('#cIn') : $('#askIn') || $('#cIn');
    const msg = (text || (src && src.value) || '').trim();
    if (!msg || C.busy) return;
    C.chat.push({ role: 'user', content: msg }); C.busy = true;
    for (const id of ['#askIn', '#cIn']) { const t = $(id); if (t) t.value = ''; }
    paintChat();
    try {
      const history = C.chat.slice(0, -1).slice(-6).map((m) => ({ role: m.role, content: m.content }));
      const r = await api('POST', '/api/campus/ask', { message: msg, history });
      C.chat.push({ role: 'assistant', content: r.reply, cards: r.cards, trace: r.trace, mode: r.mode, note: r.note, ms: r.ms });
    } catch (e) { C.chat.push({ role: 'assistant', content: e.message, cards: [], trace: [] }); }
    C.busy = false; paintChat();
    const last = $('#askOut .ans:last-child'); if (last && !$('#cpanel').classList.contains('open')) last.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function openPanel() { $('#cpanel').classList.add('open'); paintPanel(); setTimeout(() => { const t = $('#cIn'); if (t) t.focus(); }, 120); }
  function closePanel() { $('#cpanel').classList.remove('open'); }
  function paintPanel() {
    $('#cpanel').innerHTML = `<div class="hd"><span class="ai-ico">${I('sparkles')}</span><div style="flex:1;min-width:0"><b>${esc(tx('Campus Concierge', '校园助手'))}</b><div class="tiny muted">${esc(D() && D().llm ? tx('LLM agent with 12 tools', '大模型智能体 · 12 个工具') : tx('Rule-based router (no LLM key)', '规则路由（未配置大模型）'))}</div></div>
        ${C.chat.length ? `<button class="btn sm ghost" data-c="chat-clear" title="${esc(tx('Clear', '清空'))}">${I('refresh', 'sm')}</button>` : ''}<button class="btn sm ghost" data-c="cpanel-close" aria-label="Close">${I('x')}</button></div>
      <div class="msgs" id="cmsgs">${chatHTML(true)}</div>
      <div class="ft"><div class="card composer" style="box-shadow:none"><textarea id="cIn" rows="2" style="min-height:52px;font-size:14.5px" placeholder="${esc(tx('Ask about events, clubs, people, past records…', '问活动、社团、同学、往届记录……'))}"></textarea>
        <div class="bar"><span class="tiny soft">${esc(tx('Enter to send · Shift+Enter for a new line', 'Enter 发送 · Shift+Enter 换行'))}</span><div class="spacer"></div><button class="btn sm primary" data-c="ask">${I('send', 'sm')}${esc(tx('Send', '发送'))}</button></div></div></div>`;
    const pm = $('#cmsgs'); pm.scrollTop = pm.scrollHeight;
  }

  /* concierge result cards */
  function renderCard(c, compact) {
    const wrap = (x) => `<div class="cardset">${x}</div>`;
    switch (c.card) {
      case 'matches': return `<div class="grid ${compact ? '' : 'g3'} cardset" style="gap:8px">${c.items.slice(0, compact ? 4 : 9).map(matchCard).join('')}</div>`;
      case 'events': return wrap(c.ids.slice(0, compact ? 4 : 8).map((id) => erow(byId(D().events, id))).join(''));
      case 'club': return wrap(clubCard(club(c.id), true));
      case 'compare': return wrap(compareTable(c));
      case 'memory': return wrap(memoryCard(c));
      case 'talent': return wrap(talentResult(c, compact));
      case 'resources': return wrap(resourceMatches(c));
      case 'wishes': return wrap(wishClusters(c.clusters.slice(0, 4), false));
      case 'cv': return wrap(cvCard(c));
      case 'deadlines': return `<div class="cardset card pad-s">${deadlineList(c.items)}</div>`;
      case 'extract': return `<div class="cardset card pad-s"><b>${esc(c.draft.title)}</b><div class="small muted">${esc([c.draft.date, c.draft.start, c.draft.venue].filter(Boolean).join(' · '))}</div>${c.duplicates.length ? `<div class="notice" style="margin-top:6px">${esc(tx('Possible duplicate: ', '可能重复：') + c.duplicates[0].title)}</div>` : ''}<button class="btn sm primary" style="margin-top:8px" data-c="extract-open" data-json="${esc(JSON.stringify(c))}">${esc(tx('Review and publish', '检查并发布'))}${I('arrow-r', 'sm')}</button></div>`;
      case 'handover': return `<div class="cardset card pad-s"><pre class="doc" style="max-height:220px">${esc(c.body.slice(0, 1200))}${c.body.length > 1200 ? '…' : ''}</pre><a class="btn sm" href="#/hub?tab=handover">${esc(tx('Open full pack', '打开完整手册'))}</a></div>`;
      default: return '';
    }
  }

  /* ================================================================ */
  /* notifications + search palette                                   */
  /* ================================================================ */
  const NICON = { announcement: 'megaphone', registered: 'ticket', application: 'briefcase', invite: 'mail', question: 'help', collab: 'merge', wish: 'bulb', project: 'rocket', new_event: 'calendar', reminder: 'clock', welcome: 'sparkles' };
  async function loadNotif() {
    try { C.notif = await api('GET', '/api/campus/notifications'); } catch (e) { return; }
    const items = C.notif.items;
    const b = $('#nbadge'); if (b) { b.hidden = !C.notif.unread; b.textContent = C.notif.unread > 9 ? '9+' : C.notif.unread; }
    const sUn = items.filter((n) => !n.read && n.to.startsWith('s:')).length + (D().invites || []).filter((v) => v.to === D().persona.studentId && v.status === 'sent').length;
    const cUn = items.filter((n) => !n.read && n.to.startsWith('c:')).length;
    const mc = $('#meCnt'); if (mc) { mc.hidden = !sUn; mc.textContent = sUn; }
    const hc = $('#hubCnt'); if (hc) { hc.hidden = !cUn; hc.textContent = cUn; }
  }
  function closePop() { const p = $('#npop'); if (p) p.remove(); }
  function openNotif() {
    if ($('#npop')) { closePop(); return; }
    const el = document.createElement('div'); el.id = 'npop'; el.className = 'card pop';
    const items = C.notif.items;
    el.innerHTML = `<div class="hd"><b>${esc(tx('Notifications', '通知'))}</b>${C.notif.unread ? `<button class="btn sm ghost" data-c="nread-all">${I('check', 'sm')}${esc(tx('Mark all read', '全部已读'))}</button>` : ''}</div>
      ${items.length ? items.slice(0, 30).map((n) => `<div class="ntf ${n.read ? '' : 'unread'}" data-c="nopen" data-id="${esc(n.id)}" data-link="${esc(n.link || '')}"><span class="ic">${I(NICON[n.kind] || 'bell')}</span><div style="flex:1;min-width:0"><div class="tx">${esc(zh() ? n.zh : n.en)}</div><div class="tiny soft" style="margin-top:2px">${esc(n.to.startsWith('c:') ? tx('Club', '社团') + ' · ' + cname(club(n.to.slice(2))) : tx('You', '我'))} · ${esc(X().rel(n.at))}</div></div></div>`).join('') : `<div class="empty small">${esc(tx('You are all caught up.', '没有新通知。'))}</div>`}`;
    document.body.appendChild(el);
  }

  function palItems(q) {
    const s = q.trim().toLowerCase();
    const has = (...parts) => !s || parts.join(' ').toLowerCase().includes(s);
    const out = [];
    if (s) out.push({ g: tx('Ask AI', '问 AI'), icon: 'sparkles', t: tx(`Ask the concierge: "${q.trim()}"`, `问助手：「${q.trim()}」`), act: 'ask', q: q.trim() });
    const pages = Object.entries(NAV).map(([k, v]) => ({ g: tx('Go to', '跳转'), icon: 'arrow-r', t: tx(v[0], v[1]), href: k === 'discover' ? '#/' : `#/${k}` })).filter((p) => has(p.t));
    out.push(...pages.slice(0, s ? 3 : 6));
    out.push(...D().clubs.filter((c) => has(c.name, c.zh, c.short, c.tags.map(tagL).join(' '))).slice(0, 5).map((c) => ({ g: tx('Clubs', '社团'), emoji: c, t: cname(c), sub: c.short, href: `#/club/${c.id}` })));
    if (s) {
      out.push(...D().events.filter((e) => e.date >= today() && has(e.title, e.venue, e.tags.map(tagL).join(' '))).slice(0, 5).map((e) => ({ g: tx('Events', '活动'), icon: 'calendar', t: e.title, sub: fmt(e.date), href: `#/ev/${e.id}` })));
      out.push(...D().opportunities.filter((o) => (!o.deadline || o.deadline >= today()) && has(o.title, o.org, o.tags.map(tagL).join(' '))).slice(0, 4).map((o) => ({ g: tx('Opportunities', '机会'), icon: kindI(o.kind), t: o.title, sub: kindL(o.kind), href: `#/opps?o=${o.id}` })));
      out.push(...D().projects.filter((p) => has(p.title, p.description)).slice(0, 3).map((p) => ({ g: tx('Projects', '项目'), icon: 'rocket', t: p.title, href: `#/projects?p=${p.id}` })));
    }
    return out;
  }
  function openPalette() {
    if ($('.palette-bg')) return;
    const bg = document.createElement('div'); bg.className = 'palette-bg';
    bg.innerHTML = `<div class="card palette"><div class="q">${I('search', 'lg')}<input id="palQ" placeholder="${esc(tx('Search clubs, events, opportunities, projects… or ask AI', '搜索社团、活动、机会、项目……或直接问 AI'))}" autocomplete="off"><kbd>Esc</kbd></div><div class="res" id="palRes"></div></div>`;
    bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
    document.body.appendChild(bg);
    const inp = $('#palQ');
    inp.addEventListener('input', () => { C.pal.idx = 0; paintPal(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); C.pal.idx = Math.min(C.pal.items.length - 1, C.pal.idx + 1); paintPal(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); C.pal.idx = Math.max(0, C.pal.idx - 1); paintPal(); }
      if (e.key === 'Enter') { e.preventDefault(); palGo(C.pal.idx); }
    });
    C.pal.idx = 0; paintPal(); inp.focus();
  }
  function paintPal() {
    const items = (C.pal.items = palItems($('#palQ').value));
    let g = '';
    $('#palRes').innerHTML = items.length ? items.map((it, i) => { const head = it.g !== g ? `<div class="grp">${esc((g = it.g))}</div>` : ''; return `${head}<div class="it ${i === C.pal.idx ? 'on' : ''}" data-c="pal-go" data-ix="${i}">${it.emoji ? tile(it.emoji, 'sm') : I(it.icon || 'arrow-r')}<span>${esc(it.t)}</span>${it.sub ? `<span class="s">${esc(it.sub)}</span>` : ''}</div>`; }).join('') : `<div class="empty small">${esc(tx('No matches. Press Enter to ask the AI.', '没有结果。按 Enter 问 AI。'))}</div>`;
    const on = $('#palRes .it.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function palGo(i) {
    const it = C.pal.items[i]; const bg = $('.palette-bg');
    if (!it) { const q = $('#palQ') && $('#palQ').value.trim(); if (bg) bg.remove(); if (q) { openPanel(); ask(q); } return; }
    if (bg) bg.remove();
    if (it.act === 'ask') { openPanel(); ask(it.q); } else location.hash = it.href;
  }

  /* ================================================================ */
  /* DISCOVER                                                          */
  /* ================================================================ */
  async function pageDiscover() {
    if (!C.match) C.match = await api('POST', '/api/campus/match', { limit: 6, perKind: 3 });
    const s = me(); const first = s.name.split(' ')[0];
    const ev = D().events.filter((e) => e.date >= today());
    const friends = ev.filter((e) => e.interested.some((x) => s.friends.includes(x))).slice(0, 4);
    const closing = [...ev.filter((e) => e.deadline && days(e.deadline) >= 0 && days(e.deadline) <= 7).map((e) => ({ t: e.title, d: e.deadline, href: `#/ev/${e.id}`, k: 'event' })),
      ...D().opportunities.filter((o) => o.deadline && days(o.deadline) >= 0 && days(o.deadline) <= 10).map((o) => ({ t: o.title, d: o.deadline, href: `#/opps?o=${o.id}`, k: o.kind }))].sort((a, b) => a.d.localeCompare(b.d)).slice(0, 5);
    const wishes = C.wishes || (C.wishes = (await api('GET', '/api/campus/wishes')).clusters);
    const followed = ev.filter((e) => (s.follows || []).includes(e.clubId)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    const soon = [...ev].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).filter((e) => days(e.date) <= 14).slice(0, 10);
    const week = ev.filter((e) => days(e.date) <= 7).length;
    const recruiting = D().clubs.filter((c) => c.recruitment.open && c.recruitment.to >= today()).length;
    const mine = new Set([...s.goals, ...s.interests, ...s.skills.map((x) => x.tag)]);
    const likeClubs = D().clubs.filter((c) => !(s.follows || []).includes(c.id) && !s.clubs.some((m) => m.clubId === c.id))
      .map((c) => ({ c, n: c.tags.filter((t) => mine.has(t)).length + (c.recruitment.open && c.recruitment.to >= today() ? 0.5 : 0) })).sort((a, b) => b.n - a.n).slice(0, 8).map((x) => x.c);
    const pct = pfPct(s);
    const hr = new Date().getHours();
    const hello = hr < 12 ? tx('Good morning', '早上好') : hr < 18 ? tx('Good afternoon', '下午好') : tx('Good evening', '晚上好');
    const wmax = Math.max(1, ...wishes.map((w) => w.count));
    return `
      <section class="hero2">${art('hero-' + s.id, '#5b4ff0')}
        <div class="hero2-in"><div class="hero2-top"><div>
          <span class="kicker">${I('sparkles', 'sm')}${esc(tx(`${week} events this week · ${recruiting} clubs recruiting`, `本周 ${week} 场活动 · ${recruiting} 个社团在招新`))}</span>
          <h1>${esc(tx(`${hello}, ${first}`, `${hello}，${first}`))}</h1>
          <p class="lead">${esc(tx('Tell the campus agent what you want out of uni. It finds the events, clubs, people and opportunities that fit you, and says why.', '告诉校园助手你想在大学里收获什么，它会找到适合你的活动、社团、伙伴和机会，并告诉你原因。'))}</p></div>
          <button class="pfbox glass" data-c="profile-edit" style="text-align:left">${ringSvg(pct)}<span><span class="t" style="display:block">${esc(pct >= 100 ? tx('Profile complete', '资料已完善') : tx('Your profile', '你的资料'))}</span><span class="d" style="display:block">${esc(pct >= 100 ? tx('Every match can explain itself', '每条推荐都能说明原因') : tx('More detail, better matches', '信息越全，推荐越准'))}</span><span class="tiny b">${esc(tx('Edit profile', '编辑资料'))} →</span></span></button></div>
          <div class="card composer">
            <textarea id="askIn" placeholder="${esc(tx('Ask anything, e.g. "I study accounting, want investment experience and can take photos"', '问任何问题，例如：「我学会计，想积累投资经验，会摄影」'))}" maxlength="4000"></textarea>
            <div class="bar">${(EXAMPLES[X().S.lang] || EXAMPLES.en).slice(0, 4).map((e) => `<button class="chip" data-c="example" data-text="${esc(e)}">${esc(e.length > 34 ? e.slice(0, 32) + '…' : e)}</button>`).join('')}
              <div class="spacer"></div><button class="btn primary" data-c="ask">${I('sparkles', 'sm')}${esc(tx('Ask', '提问'))}</button></div>
          </div></div></section>
      <div id="askOut">${C.chat.length ? `<div class="card pad" style="margin-top:14px">${chatHTML(false)}</div>` : ''}</div>
      ${sh2('calendar', tx('Happening soon', '近期活动'), tx('The next two weeks on campus', '未来两周的校园'), '#/events', tx('All events', '全部活动'))}
      <div class="hscroll stagger">${soon.map(evCard).join('')}</div>
      ${sh2('users', tx('Clubs you might like', '你可能喜欢的社团'), tx('Matched to your interests and skills', '按你的兴趣和技能匹配'), '#/clubs', tx('All clubs', '全部社团'))}
      <div class="hscroll stagger">${likeClubs.map((c) => clubCard(c, true)).join('')}</div>
      ${sh2('target', tx('Picked for you', '为你推荐'), tx(`Because you study ${progL(s.programme)} and want ${s.goals.map(tagL).slice(0, 2).join(' & ') || 'to explore'}`, `因为你学${progL(s.programme)}，想要${s.goals.map(tagL).slice(0, 2).join('、') || '多尝试'}`), '#/opps', tx('All opportunities', '全部机会'))}
      ${C.match.items.length ? `<div class="grid g3 stagger">${C.match.items.map(matchCard).join('')}</div>` : empty('target', tx('No strong matches yet. Add skills and goals to your profile.', '暂时没有强匹配。补充技能和目标后再看看。'))}
      <div class="grid g3 stagger" style="margin-top:30px">
        <div class="card pad lcard"><h3><span class="ic" style="background:#fff1f2;color:#e11d48">${I('clock', 'sm')}</span>${esc(tx('Don’t miss these', '别错过'))}</h3>${closing.length ? closing.map((x) => { const n = days(x.d); return `<a class="li" href="${x.href}"><span class="row" style="gap:10px;min-width:0">${I(kindI(x.k), 'sm')}<span class="li-t" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.t)}</span></span><span class="cd-chip ${n <= 3 ? 'bad' : ''}"><b>${n === 0 ? esc(tx('today', '今天')) : n + esc(tx('d', '天'))}</b></span></a>`; }).join('') : `<p class="muted small">${esc(tx('Nothing closing this week.', '本周没有即将截止的。'))}</p>`}</div>
        <div class="card pad lcard"><h3><span class="ic" style="background:#eef0ff;color:#4f46e5">${I('users', 'sm')}</span>${esc(tx('Your friends are going', '朋友们感兴趣'))}</h3>${friends.length ? friends.map((e) => `<a class="li" href="#/ev/${e.id}"><span style="min-width:0"><span class="li-t" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.title)}</span><span class="tiny muted">${esc(fmt(e.date))}</span></span><span class="avs">${e.interested.filter((x) => s.friends.includes(x)).slice(0, 3).map((x) => avatar(student(x), 26)).join('')}</span></a>`).join('') : `<p class="muted small">${esc(tx('No friend activity yet.', '暂无朋友动态。'))}</p>`}</div>
        <div class="card pad lcard"><h3><span class="ic" style="background:#fffbeb;color:#d97706">${I('bulb', 'sm')}</span>${esc(tx('Students are asking for', '同学们想要'))}</h3>${wishes.filter((w) => w.tag).slice(0, 5).map((w) => `<a class="li" href="#/wishes"><span class="li-t">${esc(tagL(w.tag))}</span><span class="row" style="gap:8px"><span class="wbar"><span style="width:${Math.round((w.count / wmax) * 100)}%"></span></span><span class="tiny b" style="min-width:22px;text-align:right">${w.count}</span></span></a>`).join('')}</div>
      </div>
      ${followed.length ? `${sh2('bookmark', tx('From clubs you follow', '你关注的社团'), '', '#/events', tx('All events', '全部活动'))}<div class="grid g3 stagger">${followed.map(evCard).join('')}</div>` : ''}
      <p class="tiny soft" style="margin-top:36px;text-align:center">${esc(tx('Demo data: every person, club and record is fictional.', '演示数据：所有人物、社团和记录均为虚构。'))}</p>`;
  }

  /* ================================================================ */
  /* EVENTS                                                            */
  /* ================================================================ */
  function erow(e) {
    if (!e) return '';
    const s = me(); const c = club(e.clubId);
    const fr = e.interested.filter((x) => s.friends.includes(x));
    const mine = (s.registeredEvents || []).includes(e.id);
    const pct = e.capacity ? Math.min(100, Math.round((e.registered / e.capacity) * 100)) : 0;
    const upcoming = e.date >= today();
    return `<a class="card erow" href="#/ev/${e.id}">
      ${dblock(e.date, evColor(e))}
      <div class="meta">
        <div class="t">${esc(e.title)}</div>
        <div class="sub"><span>${I('clock', 'sm')}${esc(e.start)}${e.end ? '–' + esc(e.end) : ''}</span><span>${I('pin', 'sm')}${esc(e.venue)}</span><span>${c ? esc(cname(c)) : esc(e.org || '')}</span></div>
        <div class="foot">${pill(catL(e.category), 'outline')}${srcBadge(e.source)}${e.status === 'proposed' ? pill(tx('Proposed', '提议中'), 'warn', 'bulb') : ''}${mine ? pill(tx('Registered', '已报名'), 'ok', 'check') : ''}${e.deadline && upcoming ? pill(tx('register by ', '报名截止 ') + fmt(e.deadline), days(e.deadline) <= 3 ? 'bad' : '') : ''}
          ${e.capacity ? `<span class="row tiny muted" style="gap:6px"><span class="bar-mini" style="width:70px"><span style="width:${pct}%"></span></span>${e.registered}/${e.capacity}</span>` : ''}
          ${fr.length ? `<span class="avs">${fr.slice(0, 3).map((x) => avatar(student(x), 20)).join('')}<span class="tiny muted">${esc(tx(`${fr.length} friend${fr.length > 1 ? 's' : ''}`, `${fr.length} 位朋友`))}</span></span>` : ''}</div>
      </div>
      <div class="side-r">${e.fee ? pill('RM ' + e.fee) : pill(tx('Free', '免费'), 'ok')}</div>
    </a>`;
  }
  function evCard(e) {
    if (!e) return '';
    const s = me(); const c = club(e.clubId); const col = evColor(e);
    const fr = e.interested.filter((x) => s.friends.includes(x));
    const mine = (s.registeredEvents || []).includes(e.id);
    const pct = e.capacity ? Math.min(100, Math.round((e.registered / e.capacity) * 100)) : 0;
    const spots = e.capacity ? e.capacity - e.registered : null;
    const [, m, d] = e.date.split('-').map(Number);
    const wd = WD[X().S.lang][new Date(e.date + 'T00:00:00Z').getUTCDay()];
    return `<a class="card ecard" href="#/ev/${e.id}">
      <div class="ec-cover">${art(e.id, col)}
        <div class="ec-date" style="--ec:${col}"><b>${d}</b><span>${zh() ? m + '月' : MON[m - 1]}</span></div>
        <span class="ec-price glass">${e.fee ? 'RM ' + esc(e.fee) : esc(tx('Free', '免费'))}</span>
        ${mine ? `<span class="ec-flag">${I('check')}${esc(tx('Going', '已报名'))}</span>` : e.status === 'proposed' ? `<span class="ec-flag" style="background:#f59e0b;box-shadow:none">${I('bulb')}${esc(tx('Proposed', '提议中'))}</span>` : ''}
        <span class="ec-emo">${esc(c ? c.emoji : '✨')}</span></div>
      <div class="ec-body"><div class="ec-cat" style="color:${X().shade(col, 40)}">${esc(catL(e.category))} · ${esc(wd)} ${esc(e.start)}</div>
        <div class="ec-t">${esc(e.title)}</div>
        <div class="ec-meta"><span>${I('pin', 'sm')}${esc(e.venue)}</span><span>${I('users', 'sm')}${esc(c ? cname(c) : e.org || '')}</span></div>
        <div class="ec-foot">${fr.length ? `<span class="avs">${fr.slice(0, 3).map((x) => avatar(student(x), 22)).join('')}<span class="tiny">${esc(tx(`${fr.length} friend${fr.length > 1 ? 's' : ''} interested`, `${fr.length} 位朋友感兴趣`))}</span></span>` : e.interested.length >= 2 ? `<span class="tiny">${esc(tx(`${e.interested.length} interested`, `${e.interested.length} 人感兴趣`))}</span>` : `<span class="tiny">${esc(e.registered ? tx(`${e.registered} going`, `${e.registered} 人已报名`) : tx('Be the first to join', '成为第一个报名的人'))}</span>`}
          ${e.capacity ? `<span class="cap ${pct >= 80 ? 'hot' : ''}"><span class="bar-mini"><span style="width:${pct}%"></span></span>${pct >= 80 && spots > 0 ? esc(tx(`${spots} spots left`, `仅剩 ${spots} 位`)) : pct >= 100 ? esc(tx('Full', '已满')) : `${e.registered}/${e.capacity}`}</span>` : ''}</div></div>
    </a>`;
  }
  function pageEvents() {
    const s = me();
    let evs = D().events.filter((e) => e.date >= today());
    if (C.evCat !== 'all') evs = evs.filter((e) => e.category === C.evCat);
    if (C.evFlag === 'weekend') evs = evs.filter((e) => days(e.date) <= 7 && [0, 6].includes(new Date(e.date + 'T00:00:00Z').getUTCDay()));
    if (C.evFlag === 'friends') evs = evs.filter((e) => e.interested.some((x) => s.friends.includes(x)));
    if (C.evFlag === 'free') evs = evs.filter((e) => !e.fee);
    if (C.evFlag === 'mine') evs = evs.filter((e) => (s.registeredEvents || []).includes(e.id) || e.interested.includes(s.id));
    if (C.evFlag === 'following') evs = evs.filter((e) => (s.follows || []).includes(e.clubId));
    evs.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const past = D().events.filter((e) => e.date < today()).sort((a, b) => b.date.localeCompare(a.date));
    const groups = {};
    for (const e of evs) (groups[e.date] = groups[e.date] || []).push(e);
    return `
      ${ph(tx('Campus events', '校园活动'), tx('Official listings, public club posts (with permission), student posts and AI-extracted posters, deduplicated in one calendar.', '官方发布、社团公开渠道（经授权）、同学发布和 AI 识别的海报，去重后汇总在一个日历里。'), `<a class="btn primary" href="#/add">${I('plus', 'sm')}${esc(tx('Add from a poster', '从海报添加'))}</a>`)}
      <div class="toolbar"><div class="chips">${['all', ...Object.keys(CAT)].map((k) => `<button class="chip ${C.evCat === k ? 'on' : ''}" data-c="evcat" data-v="${k}">${esc(k === 'all' ? tx('All', '全部') : catL(k))}</button>`).join('')}</div></div>
      <div class="toolbar"><div class="chips">${[['', tx('Any time', '全部时间')], ['weekend', tx('This weekend', '本周末')], ['friends', tx('Friends interested', '朋友感兴趣')], ['following', tx('Clubs I follow', '我关注的社团')], ['free', tx('Free', '免费')], ['mine', tx('My events', '我的活动')]].map(([k, l]) => `<button class="chip ${C.evFlag === k ? 'sel' : ''}" data-c="evflag" data-v="${k}">${esc(l)}</button>`).join('')}</div>
        <div class="spacer"></div><div class="seg"><button class="${C.evView === 'grid' ? 'on' : ''}" data-c="evview" data-v="grid">${I('grid', 'sm')}${esc(tx('Cards', '卡片'))}</button><button class="${C.evView === 'list' ? 'on' : ''}" data-c="evview" data-v="list">${I('list', 'sm')}${esc(tx('List', '列表'))}</button><button class="${C.evView === 'cal' ? 'on' : ''}" data-c="evview" data-v="cal">${I('calendar', 'sm')}${esc(tx('Calendar', '日历'))}</button></div></div>
      ${C.evView === 'cal' ? calendar(evs) : C.evView === 'grid' ? (evs.length ? `<div class="grid g3 stagger">${evs.map(evCard).join('')}</div>` : empty('calendar', tx('No events match these filters.', '没有符合条件的活动。'))) : evs.length ? Object.entries(groups).map(([d, list]) => `<div class="day-h">${esc(fmt(d))}<span class="r">${esc(X().rel(d))}</span></div>${list.map(erow).join('')}`).join('') : empty('calendar', tx('No events match these filters.', '没有符合条件的活动。'))}
      <div class="sh"><h2>${esc(tx('Past events · reviews and photos', '往期活动 · 评价与照片'))}</h2></div>
      <div class="grid g3 stagger">${past.map((e) => { const img = (e.photos || []).find((p) => String(p).startsWith('data:image/')); const col = evColor(e); return `<a class="card ecard" href="#/ev/${e.id}"><div class="ec-cover" style="height:128px">${img ? `<img src="${esc(img)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">` : art(e.id, col)}<span class="ec-price glass">${I('camera', 'sm')} ${(e.photos || []).length}</span>${img ? '' : `<span class="ec-emo">${esc((club(e.clubId) || {}).emoji || '✨')}</span>`}</div>
        <div class="ec-body"><div class="ec-cat" style="color:${X().shade(col, 40)}">${esc(fmt(e.date))} · ${e.registered} ${esc(tx('went', '人参加'))}</div><div class="ec-t">${esc(e.title)}</div>${e.reviews.length ? `<div class="small"><span class="stars-t">${stars(avg(e.reviews, 'rating'))}</span> <b class="small">${avg(e.reviews, 'rating')}</b></div><div class="small muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">“${esc(e.reviews[0].text)}”</div>` : `<div class="small muted">${esc(tx('Be the first to review', '来写第一条评价'))}</div>`}</div></a>`; }).join('')}</div>`;
  }
  const photoCell = (p, e) => (String(p).startsWith('data:image/') ? `<span><img src="${esc(p)}" alt="" loading="lazy"></span>` : `<span style="background:${evColor(e)}1f">${esc(p)}</span>`);
  function calendar(evs) {
    const [y, m] = today().split('-').map(Number);
    const base = new Date(Date.UTC(y, m - 1 + C.calOffset, 1));
    const Y = base.getUTCFullYear(), M = base.getUTCMonth();
    const first = (base.getUTCDay() + 6) % 7;
    const n = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < first; i++) cells.push('<div class="cd off"></div>');
    for (let d = 1; d <= n; d++) {
      const iso = `${Y}-${String(M + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const list = evs.filter((e) => e.date === iso);
      cells.push(`<div class="cd ${iso === today() ? 'today' : ''} ${iso < today() ? 'past' : ''}"><span class="dn">${d}</span>${list.slice(0, 3).map((e) => `<a class="ce" href="#/ev/${e.id}" style="background:${evColor(e)}1f;color:${X().shade(evColor(e), 60)}">${esc(e.start)} ${esc(e.title)}</a>`).join('')}${list.length > 3 ? `<span class="tiny muted">+${list.length - 3}</span>` : ''}</div>`);
    }
    while (cells.length % 7) cells.push('<div class="cd off"></div>');
    const title = zh() ? `${Y}年${M + 1}月` : base.toLocaleString({ ms: 'ms-MY', ru: 'ru-RU' }[LG()] || 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const wd = zh() ? ['一', '二', '三', '四', '五', '六', '日'] : [1, 2, 3, 4, 5, 6, 0].map((i) => WD[LG()][i]);
    return `<div class="card pad"><div class="row between" style="margin-bottom:12px"><b style="font-size:16px">${esc(title)}</b><div class="row" style="gap:4px"><button class="btn sm" data-c="cal" data-v="0">${esc(tx('Today', '今天'))}</button><button class="iconbtn" style="width:30px;height:30px" data-c="cal" data-v="-1" aria-label="Previous">${I('chev-l')}</button><button class="iconbtn" style="width:30px;height:30px" data-c="cal" data-v="1" aria-label="Next">${I('chev-r')}</button></div></div>
      <div class="cal">${wd.map((w) => `<div class="cw">${w}</div>`).join('')}${cells.join('')}</div></div>`;
  }

  function pageEvent(id) {
    const e = byId(D().events, id);
    if (!e) return empty('search', tx('Event not found', '找不到这个活动'));
    const s = me(); const c = club(e.clubId);
    const isPast = e.date < today();
    const mine = (s.registeredEvents || []).includes(e.id);
    const interested = e.interested.includes(s.id);
    const fr = e.interested.filter((x) => s.friends.includes(x));
    const related = D().opportunities.filter((o) => (!o.deadline || o.deadline >= today()) && o.tags.some((t) => e.tags.includes(t))).slice(0, 3);
    const similar = D().events.filter((x) => x.id !== e.id && x.date >= today() && x.tags.some((t) => e.tags.includes(t))).slice(0, 3);
    const pct = e.capacity ? Math.min(100, Math.round((e.registered / e.capacity) * 100)) : 0;
    const organiser = c && D().persona.clubId === c.id;
    const reported = D().archive.some((a) => a.eventId === e.id);
    const closed = e.deadline && e.deadline < today();
    const full = e.capacity && e.registered >= e.capacity;
    return `
      ${back('#/events', tx('All events', '全部活动'))}
      <div class="cover big" style="margin-top:6px">${art(e.id, evColor(e))}<span class="emo">${esc(c ? c.emoji : '✨')}</span><div class="ct"><div class="row wrap" style="gap:6px;margin-bottom:10px"><span class="pill glass">${I('calendar', 'sm')}${esc(fmt(e.date))} · ${esc(e.start)}</span><span class="pill glass">${I('pin', 'sm')}${esc(e.venue)}</span><span class="pill glass">${esc(e.fee ? 'RM ' + e.fee : tx('Free', '免费'))}</span></div><div class="k">${esc(catL(e.category))}${c ? ' · ' + esc(cname(c)) : e.org ? ' · ' + esc(e.org) : ''}</div><div class="h">${esc(e.title)}</div></div></div>
      <div class="split" style="margin-top:20px">
        <div class="grid" style="gap:16px">
          <div class="card pad"><h3>${esc(tx('About this event', '活动介绍'))}</h3><p style="margin:0;line-height:1.7;color:var(--text-2);font-size:15px">${esc(e.description || '—')}</p><div style="margin-top:12px">${tagChips(e.tags)}</div>
            <div class="row wrap" style="gap:8px;margin-top:14px">${srcBadge(e.source)}<span class="tiny muted">${esc(e.source.note || (e.source.by ? tx('Posted by ', '发布者：') + ((student(e.source.by) || {}).name || cname(club(e.source.by)) || e.source.by) : tx('Published by the organiser', '由主办方发布')))}${e.source.at ? ' · ' + esc(e.source.at) : ''}</span></div>
            ${e.source.poster ? `<details style="margin-top:8px"><summary class="small">${esc(tx('Original poster text', '原始海报文字'))}</summary><pre class="doc">${esc(e.source.poster)}</pre></details>` : ''}${e.source.original ? `<div class="tiny soft">${esc(tx('Original image: ', '原始图片：') + e.source.original)}</div>` : ''}</div>
          ${isPast ? pastBlock(e) : ''}
          ${organiser && isPast ? `<div class="card pad row wrap between"><div style="flex:1;min-width:220px"><h3 style="margin:0">${esc(tx('Club memory', '社团记忆'))}</h3><p class="small muted" style="margin:4px 0 0">${esc(reported ? tx('A report for this event is already in the archive.', '这场活动的报告已经存入档案。') : tx('Turn turnout, ratings and feedback into a report the next committee can search.', '把出席、评分和反馈整理成报告，下一届可以直接检索。'))}</p></div><button class="btn ${reported ? '' : 'primary'}" data-c="report" data-id="${e.id}">${I('file', 'sm')}${esc(reported ? tx('Write another report', '再写一份') : tx('Draft event report', '生成活动报告'))}</button></div>` : ''}
          ${c ? `<div class="card pad host"><div class="row" style="gap:14px;align-items:center">${tile(c, 'lg')}<div style="flex:1;min-width:0"><div class="tiny soft">${esc(tx('Hosted by', '主办'))}</div><a class="b" style="font-size:16px" href="#/club/${c.id}">${esc(cname(c))}</a><div class="small muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(c.intro)}</div></div><button class="btn ${(s.follows || []).includes(c.id) ? 'on' : ''}" data-c="follow" data-id="${c.id}">${I('bookmark', 'sm')}${esc((s.follows || []).includes(c.id) ? tx('Following', '已关注') : tx('Follow', '关注'))}</button></div></div>` : ''}
          <div class="card pad"><div class="row between"><h3 style="margin:0">${esc(tx('Who’s going', '谁会去'))}</h3><span class="tiny muted">${esc(fr.length ? tx(`${fr.length} of your friends`, `其中 ${fr.length} 位是你的朋友`) : '')}</span></div>
            ${e.interested.length ? `<div class="row wrap" style="gap:12px;margin-top:12px">${e.interested.slice(0, 8).map((x) => { const st = student(x); return `<span class="row" style="gap:8px">${avatar(st, 34)}<span class="small"><b>${esc(st ? st.name.split(' ')[0] : '')}</b>${s.friends.includes(x) ? `<span class="tiny" style="display:block;color:var(--accent)">${esc(tx('friend', '朋友'))}</span>` : `<span class="tiny muted" style="display:block">${esc(progL(st && st.programme))}</span>`}</span></span>`; }).join('')}</div>` : `<p class="small muted" style="margin:8px 0 0">${esc(tx('Nobody has said they are interested yet. Be the first.', '还没有人表示感兴趣，成为第一个吧。'))}</p>`}
            ${e.registered > e.interested.length ? `<div class="tiny muted" style="margin-top:10px">${esc(tx(`${e.registered} people registered so far`, `已有 ${e.registered} 人报名`))}</div>` : ''}</div>
          ${related.length ? `<div class="card pad"><h3>${esc(tx('Related opportunities', '相关机会'))}</h3>${related.map((o) => `<a class="li" href="#/opps?o=${o.id}"><span class="row" style="gap:10px;min-width:0">${ktileG(o.kind, true)}<span class="li-t">${esc(o.title)}</span></span><span class="cd-chip"><b>${esc(left(o.deadline))}</b></span></a>`).join('')}</div>` : ''}
          ${similar.length ? `${sh2('sparkles', tx('You might also like', '你可能也喜欢'), '', '#/events', tx('All events', '全部活动'))}<div class="grid g2 stagger" style="margin-top:-4px">${similar.slice(0, 2).map(evCard).join('')}</div>` : ''}
        </div>
        <div class="ticket-wrap"><div class="card pad ticket">
          <div class="facts">
            <div class="fact"><span class="ico c1">${I('calendar')}</span><div><b>${esc(fmt(e.date))}</b><div class="small muted">${esc(e.start)}${e.end ? '–' + esc(e.end) : ''} · ${esc(X().rel(e.date))}</div></div></div>
            <div class="fact"><span class="ico c3">${I('pin')}</span><div><b>${esc(e.venue)}</b></div></div>
            <div class="fact"><span class="ico c2">${I('ticket')}</span><div><b>${e.fee ? 'RM ' + esc(e.fee) : esc(tx('Free', '免费'))}</b>${e.deadline ? `<div class="small muted">${esc(tx('Register by ', '报名截止 ') + fmt(e.deadline))} · ${esc(left(e.deadline))}</div>` : ''}</div></div>
            ${e.capacity ? `<div class="fact"><span class="ico c5">${I('users')}</span><div style="flex:1"><b>${e.registered} / ${e.capacity}</b> <span class="tiny muted">${esc(pct >= 80 && !full ? tx(`only ${e.capacity - e.registered} spots left`, `仅剩 ${e.capacity - e.registered} 个名额`) : '')}</span><div class="meter" style="margin-top:6px"><span style="width:${pct}%;${pct >= 80 ? 'background:linear-gradient(90deg,#f59e0b,#ef4444)' : ''}"></span></div></div></div>` : ''}
          </div>
          <div class="dd-sep" style="margin:16px 0"></div>
          ${isPast ? `<p class="muted small" style="margin:0">${esc(tx('This event has ended. Add photos or a review.', '活动已结束，可以添加照片或评价。'))}</p>` : `
          ${e.status === 'proposed' ? `<div class="notice" style="margin-bottom:10px">${esc(tx('This event is a proposal responding to student wishes. Mark yourself interested to help it happen.', '这是回应学生需求的提议活动。点「感兴趣」帮助它落地。'))}</div>` : `<button class="btn lg block ${mine ? '' : 'primary'}" data-c="register" data-id="${e.id}" ${!mine && (closed || full) ? 'disabled' : ''}>${I(mine ? 'check' : 'ticket', 'sm')}${esc(mine ? tx('You’re going · cancel', '已报名 · 取消') : closed ? tx('Registration closed', '报名已截止') : full ? tx('Full', '已满') : tx('Register', '报名'))}</button>`}
          <div class="row" style="margin-top:8px"><button class="btn sm ${interested ? 'on' : ''}" style="flex:1" data-c="interest" data-id="${e.id}">${I('star', 'sm')}${esc(tx('Interested', '感兴趣'))}</button><button class="btn sm" style="flex:1" data-c="ics" data-id="${e.id}">${I('calendar', 'sm')}${esc(tx('Add to calendar', '加入日历'))}</button></div>
          ${e.link ? `<a class="btn sm ghost block" style="margin-top:8px" href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${I('external', 'sm')}${esc(tx('Original registration link', '原始报名链接'))}</a>` : ''}`}
        </div></div>
      </div>`;
  }
  function pastBlock(e) {
    const uploaded = (e.photos || []).filter((p) => String(p).startsWith('data:')).length;
    return `<div class="card pad"><div class="row between"><h3 style="margin:0">${esc(tx('Photos', '照片'))}</h3><span class="tiny soft">${esc(tx('Only upload photos you took, with consent of the people in them.', '只上传自己拍摄、且画面中的人同意公开的照片。'))}</span></div>
        <div class="photos big" style="margin-top:12px">${(e.photos || []).map((p) => photoCell(p, e)).join('')}${uploaded < 12 ? `<label class="upl" style="display:grid;place-items:center">${I('upload')}<span>${esc(tx('Add photo', '添加照片'))}</span><input type="file" id="photoFile" accept="image/jpeg,image/png,image/webp" hidden data-id="${e.id}"></label>` : ''}</div>
        <hr class="sep">
        <div class="row between"><h3 style="margin:0">${esc(tx('Reviews', '评价'))} · ${e.reviews.length}</h3>${e.reviews.length ? `<span class="stars-t">${stars(avg(e.reviews, 'rating'))} <span class="muted small">${avg(e.reviews, 'rating')}</span></span>` : ''}</div>
        <div style="margin-top:10px">${e.reviews.map((r) => `<div class="quote"><span class="stars-t">${stars(r.rating)}</span><div>${esc(r.text)}</div></div>`).join('')}</div>
        <div class="row" style="margin-top:12px"><div class="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-c="star" data-n="${n}" class="${C.star >= n ? 'on' : ''}" aria-label="${n}">⭐</button>`).join('')}</div></div>
        <div class="row" style="margin-top:8px"><input class="input" id="revText" placeholder="${esc(tx('How was it? (anonymous)', '感觉怎么样？（匿名）'))}"><button class="btn primary" data-c="evreview" data-id="${e.id}">${esc(tx('Post', '发布'))}</button></div></div>`;
  }
  function resizeImage(file, max = 1000) {
    return new Promise((resolve, reject) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        let q = 0.82; let out = cv.toDataURL('image/jpeg', q);
        while (out.length > 380000 && q > 0.45) { q -= 0.12; out = cv.toDataURL('image/jpeg', q); }
        if (out.length > 380000 && max > 400) resizeImage(file, Math.round(max * 0.7)).then(resolve, reject); else resolve(out);
      };
      img.onerror = () => reject(new Error(tx('Could not read that image.', '无法读取该图片。')));
      img.src = url;
    });
  }
  async function uploadPhoto(input) {
    const file = input.files[0]; if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      await api('POST', `/api/campus/events/${input.dataset.id}/photos`, { dataUrl });
      await load(true); rerender(); toast(tx('Photo added', '照片已添加'));
    } catch (e) { X().fail(e); }
  }

  /* add event from poster */
  const SAMPLE_POSTER = `FinTech Night: AI in Investment Research
Organised by Finance & Investment Society
Date: 18 Dec 2026, 7pm - 9pm
Venue: Lecture Theatre
Free entry, limited to 120 seats
Register by 15 Dec: https://forms.gle/demo-fintech`;
  function pageAdd() {
    const x = C.extract; const f = x ? x.draft : null;
    const clubsOpt = (sel) => `<option value="">${esc(tx('— not a club / other —', '— 非社团 / 其他 —'))}</option>` + D().clubs.map((c) => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''}>${esc(cname(c))}</option>`).join('');
    return `
      ${back('#/events', tx('All events', '全部活动'))}
      ${ph(tx('Add an event from a poster', '从海报添加活动'), tx('Paste the text of a poster or promo post (or upload the image if a vision model is configured). The agent extracts a structured event, flags missing fields and possible duplicates, and keeps the original source.', '粘贴海报或推文文字（配置了视觉模型时也可上传图片）。智能体会提取成结构化活动，标出缺失字段和可能的重复，并保留原始来源。'))}
      <div class="grid g2" style="align-items:start">
        <div class="card pad">
          <h3>${esc(tx('1. Poster or post text', '1. 海报 / 推文文字'))}</h3>
          <textarea class="input" id="posterText" rows="10" placeholder="${esc(SAMPLE_POSTER)}">${esc(x ? x.text : '')}</textarea>
          <div class="row wrap" style="margin-top:10px"><label class="btn sm">${I('image', 'sm')}${esc(tx('Upload image', '上传图片'))}<input type="file" id="posterFile" accept="image/*" hidden></label><span id="posterName" class="tiny muted">${esc(C.posterImage ? C.posterImage.name : '')}</span>
            <button class="btn sm ghost" data-c="sample-poster">${esc(tx('Use sample poster', '使用示例海报'))}</button><div class="spacer"></div>
            <button class="btn primary" data-c="extract">${I('sparkles', 'sm')}${esc(tx('Extract', '提取'))}</button></div>
          ${x && x.note ? `<div class="notice" style="margin-top:10px">${esc(x.note)}</div>` : ''}
        </div>
        <div class="card pad"><h3>${esc(tx('2. Check and publish', '2. 检查并发布'))}</h3>${!f ? `<div class="empty" style="padding:30px 0"><div class="big">${I('file', 'lg')}</div>${esc(tx('The structured event appears here.', '结构化结果会显示在这里。'))}</div>` : `
          ${x.missing.length ? `<div class="notice">${esc(tx('Missing: ', '缺少：') + x.missing.join(', '))}</div>` : `<span class="pill ok">${I('check', 'sm')}${esc(tx('All key fields found', '关键字段齐全'))}</span>`}
          ${x.duplicates.length ? `<div class="issue warn" style="margin-top:8px"><span class="sev">${I('alert')}</span><div><b>${esc(tx('Possible duplicate', '可能重复'))}</b>${x.duplicates.map((d) => `<div class="small"><a href="#/ev/${d.id}" style="color:var(--accent)">${esc(d.title)}</a> · ${esc(d.date)} · ${Math.round(d.similarity * 100)}%</div>`).join('')}</div></div>` : ''}
          <label class="f">${esc(tx('Title', '标题'))}</label><input class="input" id="x_title" value="${esc(f.title || '')}">
          <div class="grid g2" style="gap:0 12px"><div><label class="f">${esc(tx('Organiser', '主办方'))}</label><select class="input" id="x_club">${clubsOpt(f.clubId)}</select></div>
            <div><label class="f">${esc(tx('Category', '类别'))}</label><select class="input" id="x_cat">${Object.keys(CAT).map((k) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${esc(catL(k))}</option>`).join('')}</select></div>
            <div><label class="f">${esc(tx('Date', '日期'))}</label><input class="input" type="date" id="x_date" value="${esc(f.date || '')}"></div>
            <div class="row" style="gap:8px"><div style="flex:1"><label class="f">${esc(tx('Start', '开始'))}</label><input class="input" id="x_start" value="${esc(f.start || '')}" placeholder="19:00"></div><div style="flex:1"><label class="f">${esc(tx('End', '结束'))}</label><input class="input" id="x_end" value="${esc(f.end || '')}"></div></div>
            <div><label class="f">${esc(tx('Venue', '地点'))}</label><input class="input" id="x_venue" value="${esc(f.venue || '')}"></div>
            <div><label class="f">${esc(tx('Capacity', '名额'))}</label><input class="input" type="number" id="x_cap" value="${esc(f.capacity || '')}"></div>
            <div><label class="f">${esc(tx('Register by', '报名截止'))}</label><input class="input" type="date" id="x_dl" value="${esc(f.deadline || '')}"></div>
            <div><label class="f">${esc(tx('Fee (RM)', '费用 (RM)'))}</label><input class="input" type="number" id="x_fee" value="${f.fee === null || f.fee === undefined ? '' : esc(f.fee)}"></div></div>
          <label class="f">${esc(tx('Registration link', '报名链接'))}</label><input class="input" id="x_link" value="${esc(f.link || '')}">
          <label class="f">${esc(tx('Tags (auto)', '标签（自动）'))}</label><div>${tagChips(f.tags) || '—'}</div>
          <label class="f">${esc(tx('Source', '来源'))}</label><select class="input" id="x_src"><option value="ai">${esc(tx('AI-extracted from a poster', 'AI 从海报提取'))}</option><option value="student">${esc(tx('I am posting it as a student', '我作为同学发布'))}</option><option value="public">${esc(tx('Public club channel (with permission)', '社团公开渠道（已授权）'))}</option><option value="official">${esc(tx('Official / organiser', '官方 / 主办方'))}</option></select>
          <p class="help">${esc(tx('Posts are public: personal phone numbers, emails and ID numbers are blocked.', '发布内容公开：个人电话、邮箱、证件号会被拦截。'))}</p>
          <button class="btn primary" style="margin-top:12px" data-c="publish">${I('send', 'sm')}${esc(tx('Publish to the calendar', '发布到日历'))}</button>`}
        </div>
      </div>`;
  }

  /* ================================================================ */
  /* CLUBS                                                             */
  /* ================================================================ */
  const CATN = { academic: ['Academic', '学术'], tech: ['Tech', '科技'], arts: ['Arts & media', '艺术传媒'], sports: ['Sports & outdoor', '体育户外'], service: ['Service', '公益'], culture: ['Culture', '文化'] };
  function clubCard(c, compact) {
    if (!c) return '';
    const rec = c.recruitment.open && c.recruitment.to >= today();
    const sel = C.compare.includes(c.id);
    const fol = (me().follows || []).includes(c.id);
    return `<div class="card ccard" data-href="#/club/${c.id}">
      <a class="banner" href="#/club/${c.id}">${art(c.id, c.color)}<span class="tile" style="background:#fff">${esc(c.emoji)}</span>${rec ? `<span class="rec glass"><i></i>${esc(tx('Recruiting', '招新中'))}</span>` : ''}</a>
      <div class="body">
        <div class="row between"><a class="nm" href="#/club/${c.id}">${esc(cname(c))}</a>${fol ? pill(tx('Following', '已关注'), 'violet', 'bookmark') : ''}</div>
        <div class="facts-row"><span>${I('users', 'sm')}${c.members}</span><span>${I('clock', 'sm')}${c.commitment.hoursPerWeek}${esc(tx(' h/wk', ' 小时/周'))}</span>${c.reviews.length ? `<span>${I('star', 'sm')}${avg(c.reviews, 'rating')} (${c.reviews.length})</span>` : ''}<span>${esc(c.commitment.fee ? 'RM ' + c.commitment.fee : tx('Free', '免费'))}</span></div>
        <p class="small muted" style="margin:2px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(c.intro)}</p>
        <div>${tagChips(c.tags.slice(0, 3))}</div>
        <div class="foot">${rec ? pill(tx('Recruiting · ', '招新中 · ') + left(c.recruitment.to), 'ok') : pill(tx('Next intake ', '下次招新 ') + fmt(c.recruitment.from))}
          ${compact ? '' : `<label class="check small"><input type="checkbox" data-c-change="cmp" value="${c.id}" ${sel ? 'checked' : ''}>${esc(tx('Compare', '对比'))}</label>`}</div>
      </div></div>`;
  }
  function pageClubs() {
    const cats = ['all', ...new Set(D().clubs.map((c) => c.category))];
    const q = C.clubQ.toLowerCase(); const fol = me().follows || [];
    const list = D().clubs.filter((c) => (C.clubCat === 'all' || c.category === C.clubCat) && (!C.clubFollow || fol.includes(c.id)) && (!q || `${c.name} ${c.zh} ${c.short} ${c.intro} ${c.tags.map(tagL).join(' ')}`.toLowerCase().includes(q)));
    return `
      ${ph(tx('Club wiki', '社团百科'), tx('What each club really does, how much time it takes, when it recruits, and what past members say anonymously. Tick up to four to compare.', '每个社团实际做什么、要花多少时间、什么时候招新、往届成员的匿名评价。最多勾选四个进行对比。'), `<a class="btn primary" href="#/clubs/new">${I('plus', 'sm')}${esc(tx('Create a club', '新建社团'))}</a>`)}
      <div class="toolbar"><div class="row" style="gap:6px;flex:0 1 300px"><input class="input" id="clubQ" placeholder="${esc(tx('Search clubs or skills…', '搜索社团或技能…'))}" value="${esc(C.clubQ)}"><button class="btn" data-c="clubq" aria-label="Search">${I('search', 'sm')}</button></div>
        <button class="chip ${C.clubFollow ? 'sel' : ''}" data-c="clubfollow">${I('bookmark', 'sm')}${esc(tx('Following', '已关注'))} · ${fol.length}</button>
        <div class="chips">${cats.map((k) => `<button class="chip ${C.clubCat === k ? 'on' : ''}" data-c="clubcat" data-v="${k}">${esc(k === 'all' ? tx('All', '全部') : tx(CATN[k][0], CATN[k][1]))}</button>`).join('')}</div></div>
      <div class="grid g3 stagger">${list.map((c) => clubCard(c)).join('') || empty('search', tx('No clubs found', '没有找到'))}</div>
      <div id="cmpOut" style="margin-top:20px">${C.compareOut ? compareTable(C.compareOut) : ''}</div>
      ${C.compare.length ? `<div class="tray card"><span class="small"><b>${C.compare.length}</b> ${esc(tx('selected', '已选'))}: ${C.compare.map((id) => esc(club(id).short)).join(' · ')}</span><button class="btn sm ghost" data-c="cmp-clear">${esc(tx('Clear', '清空'))}</button><button class="btn sm primary" data-c="cmp-run" ${C.compare.length < 2 ? 'disabled' : ''}>${I('scale', 'sm')}${esc(tx('Compare', '对比'))}</button></div>` : ''}`;
  }
  function compareTable(r) {
    const name = (id) => cname(club(id)) || id;
    const V = { lightest: tx('Lightest load', '时间投入最少'), most_events: tx('Most events', '活动最多'), best_rated: tx('Best rated', '评价最高'), best_fit: tx('Best fit for you', '最适合你'), recruiting_now: tx('Recruiting now', '正在招新') };
    const rows = [
      [tx('Hours / week', '每周小时'), (x) => x.hoursPerWeek], [tx('Fee', '会费'), (x) => (x.fee ? 'RM ' + x.fee : tx('Free', '免费'))], [tx('Peak season', '忙季'), (x) => x.peak], [tx('Events / semester', '每学期活动'), (x) => x.eventsPerSem],
      [tx('Members', '成员'), (x) => x.members], [tx('Rating', '评分'), (x) => (x.rating ? `★ ${x.rating}` : '—')], [tx('Workload (1–5)', '工作量 (1–5)'), (x) => x.workload ?? '—'],
      [tx('Recruitment', '招新'), (x) => (x.recruiting ? tx('Open until ', '开放至 ') + x.recruitTo : tx('Next: ', '下次：') + x.recruitFrom)], [tx('Roles', '职位'), (x) => x.roles.map(zt).join(zh() ? '、' : ', ')], [tx('Upcoming events', '近期活动'), (x) => x.upcoming],
      [tx('Fit with you', '与你的匹配'), (x) => (x.fit ? `${x.fit.score} · ${x.fit.reasons.map((rr) => reasonText(rr)).join('; ')}` : '—')]
    ];
    return `<div class="card pad"><h3 class="row">${I('scale', 'sm')}${esc(tx('Side-by-side', '并排对比'))}</h3>
      <div class="verdicts">${r.verdict.map((v) => `<span class="pill violet">${esc(V[v.k])}: ${esc(v.ids ? v.ids.map(name).join(', ') : name(v.id))}</span>`).join('')}</div>
      <div style="overflow:auto"><table class="t"><tr><th></th>${r.rows.map((x) => `<th><a href="#/club/${x.id}">${esc(name(x.id))}</a></th>`).join('')}</tr>
      ${rows.map(([l, f]) => `<tr><td class="muted">${esc(l)}</td>${r.rows.map((x) => `<td>${esc(f(x))}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
  }
  function pageClub(id) {
    const c = club(id);
    if (!c) return empty('search', tx('Club not found', '找不到这个社团'));
    const s = me();
    const rec = c.recruitment.open && c.recruitment.to >= today();
    const upcoming = D().events.filter((e) => e.clubId === c.id && e.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
    const myApps = D().applications.filter((a) => a.studentId === s.id && a.clubId === c.id);
    const fol = (s.follows || []).includes(c.id);
    const mine = D().persona.clubId === c.id;
    const steps = String(zt(c.recruitment.process) || '').split(/\s*(?:->|→)\s*/).filter(Boolean);
    const T = C.clubTab;
    const pw = power(c); const anns = [...(c.announcements || [])].sort((x, y) => (y.pinned - x.pinned) || y.at.localeCompare(x.at));
    let body = '';
    if (T === 'news') body = clubNews(c, pw, anns);
    if (T === 'members') body = clubMembers(c, pw);
    if (T === 'overview') body = `${anns.length ? `<div class="card pad" style="margin-bottom:16px"><div class="row between" style="margin-bottom:10px"><h3 class="row" style="margin:0">${I('megaphone', 'sm')}${esc(tx('Latest announcement', '最新公告'))}</h3><button class="btn sm ghost" data-c="tab" data-k="club" data-v="news">${esc(tx('All announcements', '全部公告'))}${I('chev-r', 'sm')}</button></div>${annCard(c, anns[0], pw, true)}</div>` : ''}<div class="grid g2" style="align-items:start"><div class="card pad"><h3>${esc(tx('What we do', '我们做什么'))}</h3><p style="margin:0;line-height:1.65;color:var(--text-2)">${esc(c.intro)}</p>
        <hr class="sep"><dl class="kv"><dt>${esc(tx('Time', '时间投入'))}</dt><dd>${c.commitment.hoursPerWeek}${esc(tx(' h/week', ' 小时/周'))}</dd><dt>${esc(tx('Fee', '会费'))}</dt><dd>${c.commitment.fee ? 'RM ' + c.commitment.fee : esc(tx('Free', '免费'))}</dd><dt>${esc(tx('Peak season', '忙季'))}</dt><dd>${esc(c.commitment.peak)}</dd><dt>${esc(tx('Events', '活动'))}</dt><dd>${c.commitment.eventsPerSem} ${esc(tx('per semester', '场/学期'))}</dd><dt>${esc(tx('Founded', '成立'))}</dt><dd>${c.founded}</dd></dl>
        <hr class="sep"><h3>${esc(tx('Achievements', '成就'))}</h3>${c.achievements.map((a) => `<div class="small row" style="align-items:flex-start;margin:4px 0">${I('trophy', 'sm')}<span>${esc(a)}</span></div>`).join('')}</div>
      <div class="grid" style="gap:16px"><div class="card pad"><h3>${esc(tx('Structure', '组织架构'))}</h3>${c.structure.map((d) => `<div class="li"><span><span class="li-t">${esc(d.dept)}</span><div class="tiny muted">${esc(d.duties)}</div></span><span class="pill">${d.size}</span></div>`).join('')}</div>
        <div class="card pad"><h3>${esc(tx('Upcoming events', '近期活动'))}</h3>${upcoming.map((e) => `<a class="li" href="#/ev/${e.id}"><span class="li-t">${esc(e.title)}</span><span class="tiny muted">${esc(fmt(e.date))}</span></a>`).join('') || `<p class="small muted" style="margin:0">${esc(tx('Nothing scheduled.', '暂无安排。'))}</p>`}</div></div></div>`;
    if (T === 'join') body = `<div class="grid g2" style="align-items:start"><div class="grid" style="gap:16px"><div class="card pad"><div class="row between"><h3 style="margin:0">${rec ? esc(tx('Recruiting now', '正在招新')) : esc(tx('Not recruiting', '未在招新'))}</h3>${rec ? pill(left(c.recruitment.to), 'ok') : ''}</div>
        <div class="small muted" style="margin-top:4px">${esc(fmt(c.recruitment.from))} → ${esc(fmt(c.recruitment.to))}</div>
        <div class="row wrap" style="gap:6px;margin-top:12px">${steps.map((st, i) => `<span class="pill outline"><b>${i + 1}</b>&nbsp;${esc(st)}</span>${i < steps.length - 1 ? I('chev-r', 'sm') : ''}`).join('')}</div></div>
        ${c.recruitment.roles.map((r) => { const applied = myApps.find((a) => a.roleId === r.id); return `<div class="card pad"><div class="row between"><div><b>${esc(r.title)}</b><div class="tiny muted">${esc(r.dept)} · ${esc(r.commitment)}</div></div>${applied ? stPill(applied.status) : rec ? `<button class="btn sm primary" data-c="apply" data-club="${c.id}" data-role="${r.id}">${esc(tx('Apply', '申请'))}</button>` : ''}</div><p class="small" style="margin:8px 0 6px">${esc(r.requirements)}</p>${tagChips(r.tags)}</div>`; }).join('') || empty('briefcase', tx('No roles listed yet.', '暂无职位。'))}</div>
      <div class="grid" style="gap:16px"><div class="card pad"><h3>${esc(tx('Interview experience from past applicants', '往届面经'))}</h3>${c.interviewTips.length ? c.interviewTips.map((t) => `<div class="quote"><div class="row between"><b class="small">${esc(t.dept || '')}</b>${t.year ? `<span class="tiny soft">${t.year}</span>` : ''}</div>${(t.questions || []).map((q) => `<div class="small" style="margin-top:4px">Q: ${esc(q)}</div>`).join('')}${t.tips ? `<div class="small muted" style="margin-top:6px">${esc(t.tips)}</div>` : ''}</div>`).join('') : `<p class="small muted">${esc(tx('No interview notes yet.', '还没有面经。'))}</p>`}</div>
        <div class="card pad"><h3>${esc(tx('Share your interview experience', '分享你的面经'))}</h3><p class="help" style="margin-top:0">${esc(tx('Anonymous. Help the next applicant prepare.', '匿名发布，帮助下一位申请者。'))}</p>
          <label class="f">${esc(tx('Department', '部门'))}</label><select class="input" id="iv_dept">${c.structure.map((d) => `<option>${esc(d.dept)}</option>`).join('')}</select>
          <label class="f">${esc(tx('Questions you were asked (one per line)', '被问到的问题（每行一个）'))}</label><textarea class="input" id="iv_q" rows="3"></textarea>
          <label class="f">${esc(tx('Tips', '建议'))}</label><textarea class="input" id="iv_tips" rows="2"></textarea>
          <button class="btn" style="margin-top:12px" data-c="iv-share" data-id="${c.id}">${esc(tx('Share anonymously', '匿名分享'))}</button></div></div></div>`;
    if (T === 'reviews') body = `<div class="grid g2" style="align-items:start"><div class="card pad"><div class="grid g3" style="gap:10px;margin-bottom:14px">${[[avg(c.reviews, 'rating') ?? '—', tx('rating', '评分')], [avg(c.reviews, 'workload') ?? '—', tx('workload /5', '工作量 /5')], [c.reviews.length, tx('reviews', '条评价')]].map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span class="d">${esc(l)}</span></div>`).join('')}</div>
        ${c.reviews.map((r) => `<div class="quote"><div class="row between"><span class="stars-t">${stars(r.rating)}</span><span class="tiny soft">${esc(r.dept)} · ${esc(r.year)} · ${esc(tx('workload ', '工作量 '))}${r.workload}/5</span></div><div style="margin-top:4px">${esc(r.text)}</div></div>`).join('') || `<p class="small muted">${esc(tx('No reviews yet.', '还没有评价。'))}</p>`}</div>
      <div class="card pad"><h3>${esc(tx('Add your review (anonymous)', '写评价（匿名）'))}</h3>
        <label class="f">${esc(tx('Department', '部门'))}</label><select class="input" id="rv_dept">${c.structure.map((d) => `<option>${esc(d.dept)}</option>`).join('')}</select>
        <div class="grid g2" style="gap:0 12px"><div><label class="f">${esc(tx('Rating', '评分'))}</label><select class="input" id="rv_rating">${[5, 4, 3, 2, 1].map((n) => `<option>${n}</option>`).join('')}</select></div><div><label class="f">${esc(tx('Workload', '工作量'))}</label><select class="input" id="rv_work">${[1, 2, 3, 4, 5].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
        <label class="f">${esc(tx('What is it really like?', '实际体验如何？'))}</label><textarea class="input" id="rv_text" rows="4"></textarea>
        <button class="btn primary" style="margin-top:12px" data-c="clubreview" data-id="${c.id}">${esc(tx('Post anonymously', '匿名发布'))}</button></div></div>`;
    if (T === 'qa') body = `<div class="card pad"><div class="row"><input class="input" id="qa_q" placeholder="${esc(tx('Ask the club or past members…', '向社团或往届成员提问…'))}"><button class="btn primary" data-c="clubqa" data-id="${c.id}">${esc(tx('Ask', '提问'))}</button></div>
        <p class="help">${esc(tx('If the club archive already covers your question, a suggested answer appears straight away.', '如果社团档案里已有相关内容，会立即给出建议答案。'))}</p>
        <div style="margin-top:12px">${c.qa.map((q, i) => `<div class="block"><div class="b">Q: ${esc(q.q)}</div>${q.a ? `<div style="margin-top:4px;color:var(--text-2)">A: ${esc(q.a)}${q.answeredBy || q.by ? ` <span class="tiny soft">— ${esc(q.answeredBy || q.by)}</span>` : ''}</div>` : `<div class="tiny muted" style="margin-top:4px">${esc(tx('Waiting for an answer', '等待回答'))}</div>${mine ? `<div class="row" style="margin-top:8px"><input class="input" id="qa_a${i}" placeholder="${esc(tx('Answer as the club…', '以社团身份回答…'))}"><button class="btn sm" data-c="clubqa-ans" data-id="${c.id}" data-n="${i}">${esc(tx('Answer', '回答'))}</button></div>` : ''}`}
          ${q.suggested ? `<div class="suggest"><div class="tiny b row" style="gap:5px">${I('history', 'sm')}${esc(tx('From the club archive', '来自社团档案'))}</div><div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(q.suggested.answer)}</div></div>` : ''}</div>`).join('') || `<p class="small muted">${esc(tx('No questions yet.', '还没有提问。'))}</p>`}</div></div>`;
    if (T === 'resources') body = `<div class="grid g2" style="align-items:start"><div class="card pad"><h3 class="row">${I('gift', 'sm')}${esc(tx('We can offer', '我们能提供'))}</h3>${c.offers.map((o) => `<div class="block"><b>${esc(o.title)}</b><div class="small muted">${esc(o.detail)}</div><div style="margin-top:4px">${tagChips(o.tags)}</div></div>`).join('') || '<p class="muted small">—</p>'}</div>
      <div class="card pad"><h3 class="row">${I('help', 'sm')}${esc(tx('We are looking for', '我们在找'))}</h3>${c.needs.map((n) => `<div class="block"><b>${esc(n.title)}</b><div class="small muted">${esc(n.detail || '')}${n.date ? ' · ' + esc(fmt(n.date)) : ''}</div><div style="margin-top:4px">${tagChips(n.tags)}</div></div>`).join('') || '<p class="muted small">—</p>'}
        ${!mine ? `<button class="btn sm primary" style="margin-top:12px" data-c="collab-open" data-to="${c.id}">${I('merge', 'sm')}${esc(tx(`Propose a collaboration from ${cname(myClub())}`, `以「${cname(myClub())}」发起合作`))}</button>` : ''}</div></div>`;
    return `
      ${back('#/clubs', tx('All clubs', '全部社团'))}
      <div class="cover big" style="margin-top:6px">${art(c.id, c.color)}<span class="emo">${esc(c.emoji)}</span><div class="ct"><div class="k">${esc(c.short)} · ${esc(tx('since ', '成立于 '))}${c.founded}${rec ? ' · ' + esc(tx('recruiting now', '正在招新')) : ''}</div><div class="h">${esc(cname(c))}</div>${zh() && c.zh && c.zh !== c.name ? `<div class="k">${esc(c.name)}</div>` : ''}</div></div>
      <div class="card strip">${[[I('users', 'sm') + c.members, tx('members', '成员')], [c.commitment.hoursPerWeek + esc(tx(' h', ' 小时')), tx('per week', '每周投入')], [c.reviews.length ? '★ ' + avg(c.reviews, 'rating') : '—', tx(`${c.reviews.length} reviews`, `${c.reviews.length} 条评价`)], [c.commitment.eventsPerSem, tx('events / semester', '场活动 / 学期')], [c.commitment.fee ? 'RM ' + c.commitment.fee : esc(tx('Free', '免费')), tx('membership', '会费')]].map(([v, l]) => `<div><b>${v}</b><span>${esc(l)}</span></div>`).join('')}</div>
      <div class="row wrap" style="margin-top:14px">
        ${pw.m ? `<span class="pill ok" style="height:34px;padding:0 12px">${I('check', 'sm')}${esc(tx('You are a member', '你是成员'))} · ${esc(zt(pw.m.role))}</span>` : pw.organiser ? '' : `<button class="btn primary" data-c="club-join" data-id="${c.id}">${I('user-plus', 'sm')}${esc(tx('Join club', '加入社团'))}</button>`}
        ${pw.canPost ? `<button class="btn" data-c="tab" data-k="club" data-v="news">${I('megaphone', 'sm')}${esc(tx('Post announcement', '发布公告'))}</button>` : ''}
        <button class="btn ${fol ? 'on' : ''}" data-c="follow" data-id="${c.id}">${I('bookmark', 'sm')}${esc(fol ? tx('Following', '已关注') : tx('Follow', '关注'))}</button>
        ${rec ? `<button class="btn primary" data-c="tab" data-k="club" data-v="join">${I('briefcase', 'sm')}${esc(tx('See open roles', '查看招新职位'))}</button>` : ''}
        <button class="btn" data-c="tab" data-k="club" data-v="qa">${I('message', 'sm')}${esc(tx('Ask a question', '提问'))}</button>
        <div class="spacer"></div>${mine ? `<a class="btn" href="#/hub?tab=page">${I('edit', 'sm')}${esc(tx('Edit club page', '编辑社团主页'))}</a>` : ''}${tagChips(c.tags)}</div>
      ${tabs('club', [['overview', tx('Overview', '概览')], ['news', tx('Announcements', '公告'), anns.length], ['members', tx('Members', '成员'), c.members], ['join', tx('Join', '加入'), rec ? c.recruitment.roles.length : ''], ['reviews', tx('Reviews', '评价'), c.reviews.length], ['qa', tx('Q&A', '问答'), c.qa.length], ['resources', tx('Resources', '资源'), c.offers.length + c.needs.length]], T)}
      ${body}`;
  }

  function clubNews(c, pw, anns) {
    const hidden = c.hiddenNotices || 0;
    const composer = pw.canPost ? `<div class="card pad ann-new">
        <div class="row" style="gap:10px;margin-bottom:10px">${pw.m ? avatar(me(), 36) : tile(c)}<div><b>${esc(tx('Post an announcement', '发布公告'))}</b><div class="tiny soft">${esc(pw.m ? tx('as ', '发布身份：') + me().name : tx('as the club committee', '以社团干事会名义'))}</div></div></div>
        <input class="input" id="an_title" maxlength="100" placeholder="${esc(tx('Title, e.g. Meeting moved to Friday', '标题，例如：例会改到周五'))}">
        <textarea class="input" id="an_body" rows="3" maxlength="1200" style="margin-top:8px" placeholder="${esc(tx('What do members need to know?', '需要大家知道什么？'))}"></textarea>
        <div class="row wrap" style="gap:14px;margin-top:10px"><select class="input" id="an_aud" style="width:auto"><option value="public">${esc(tx('Everyone can see', '所有人可见'))}</option><option value="members">${esc(tx('Members only', '仅成员可见'))}</option></select>
          ${pw.canManage ? `<label class="check small"><input type="checkbox" id="an_pin">${esc(tx('Pin to top', '置顶'))}</label>` : ''}
          <label class="check small"><input type="checkbox" id="an_notify" checked>${esc(tx('Notify members and followers', '通知成员和关注者'))}</label>
          <div class="spacer"></div><button class="btn primary" data-c="an-post" data-id="${c.id}">${I('send', 'sm')}${esc(tx('Post', '发布'))}</button></div>
        <p class="help" style="margin-bottom:0">${esc(tx('Announcements are shown on the club page. Do not include phone numbers, emails or ID numbers.', '公告显示在社团主页上，请勿填写电话、邮箱或证件号码。'))}</p></div>`
      : pw.member ? `<div class="notice">${esc(tx('Only the president and members they allow can post announcements. Ask your president for posting rights.', '只有社长和获得授权的成员可以发布公告，可以请社长为你开通。'))}</div>` : '';
    return `<div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start" id="newsGrid">
      <div class="grid" style="gap:14px">${composer}
        ${anns.map((a) => `<div class="card pad">${annCard(c, a, pw)}</div>`).join('') || empty('megaphone', tx('No announcements yet.', '还没有公告。'))}
        ${hidden ? `<div class="notice">${I('users', 'sm')} ${esc(tx(`${hidden} members-only announcements. Join the club to see them.`, `还有 ${hidden} 条仅成员可见的公告，加入社团后可查看。`))}</div>` : ''}</div>
      <div class="card pad"><h3>${esc(tx('Who can post', '谁可以发公告'))}</h3>
        <div class="li"><span class="row" style="gap:8px">${rankPill({ rank: 'president' })}<span class="small">${esc(tx('Always, and can pin', '始终可以，并可置顶'))}</span></span></div>
        <div class="li"><span class="row" style="gap:8px">${rankPill({ rank: 'officer' })}<span class="small">${esc(tx('Department heads', '各部门负责人'))}</span></span></div>
        <div class="li"><span class="row" style="gap:8px">${rankPill({ rank: 'member' })}<span class="small">${esc(tx('When the president allows it', '社长授权后'))}</span></span></div>
        ${pw.canManage ? `<button class="btn sm" style="margin-top:10px" data-c="tab" data-k="club" data-v="members">${I('users', 'sm')}${esc(tx('Manage posting rights', '管理发布权限'))}</button>` : ''}</div></div>`;
  }
  function clubMembers(c, pw) {
    const ord = { president: 0, officer: 1, member: 2 };
    const list = D().students.map((s) => ({ s, m: (s.clubs || []).find((m) => m.clubId === c.id && !m.to) })).filter((x) => x.m).sort((a, b) => ord[a.m.rank || 'member'] - ord[b.m.rank || 'member']);
    const more = Math.max(0, (c.members || 0) - list.length);
    return `<div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start" id="membersGrid"><div class="card pad">
      <div class="row between" style="margin-bottom:6px"><h3 style="margin:0">${esc(tx('Members on the platform', '平台上的成员'))}</h3>${pw.m && pw.m.rank !== 'president' ? `<button class="btn sm ghost" data-c="club-leave" data-id="${c.id}">${esc(tx('Leave club', '退出社团'))}</button>` : ''}</div>
      ${list.map(({ s, m }) => `<div class="li mem"><span class="row" style="gap:10px;min-width:0">${avatar(s, 36)}<span style="min-width:0"><span class="li-t">${esc(s.name)}${me() && s.id === me().id ? ' · ' + esc(tx('you', '你')) : ''}</span><div class="tiny muted">${esc(zt(m.role))}</div></span></span>
        <span class="row" style="gap:6px">${rankPill(m)}${m.canPost ? `<span class="pill outline" title="${esc(tx('Can post announcements', '可发布公告'))}">${I('megaphone', 'sm')}${esc(tx('Can post', '可发公告'))}</span>` : ''}
          ${pw.canManage && m.rank !== 'president' ? `<button class="btn sm ${m.canPost ? 'ghost' : ''}" data-c="mem-post" data-id="${c.id}" data-v="${s.id}" data-p="${m.canPost ? '' : '1'}">${esc(m.canPost ? tx('Remove posting', '取消发布权') : tx('Allow posting', '允许发公告'))}</button>` : ''}</span></div>`).join('') || `<p class="small muted">${esc(tx('No members on the platform yet.', '平台上还没有成员。'))}</p>`}
      ${more ? `<p class="small muted" style="margin:12px 0 0">${esc(tx(`+ ${more} more members who have not joined the platform yet`, `另有 ${more} 位成员尚未加入平台`))}</p>` : ''}</div>
      <div class="card pad"><h3>${esc(tx('Club roles', '社团角色'))}</h3><p class="small muted" style="margin-top:0">${esc(tx('The president runs the club page and decides who else can post announcements. Department heads can post by default.', '社长管理社团主页，并决定谁可以发布公告；各部门负责人默认可以发布。'))}</p>
        ${pw.m ? '' : pw.organiser ? '' : `<button class="btn primary" data-c="club-join" data-id="${c.id}">${I('user-plus', 'sm')}${esc(tx('Join club', '加入社团'))}</button>`}</div></div>`;
  }
  const NC_EMO = ['🌟', '🎲', '📚', '🎭', '🧪', '🌱', '🎮', '🏸', '🎤', '🍳', '✈️', '🧘', '🎨', '🤖'];
  const NC_COL = ['#4f46e5', '#7c3aed', '#db2777', '#e11d48', '#ea580c', '#d97706', '#16a34a', '#0f766e', '#0369a1', '#334155'];
  const ncState = () => C.nc || (C.nc = { name: '', short: '', emoji: '🌟', color: '#4f46e5', category: 'academic', tags: [], intro: '', hours: 2, fee: 0, recruiting: true });
  const ncSync = () => { const f = ncState(); const g = (id) => document.getElementById(id); if (!g('nc_name')) return f; f.name = g('nc_name').value; f.short = g('nc_short').value; f.category = g('nc_cat').value; f.intro = g('nc_intro').value; f.hours = g('nc_hours').value; f.fee = g('nc_fee').value; f.recruiting = g('nc_rec').checked; return f; };
  function ncPreview() {
    const f = ncState();
    const fake = { id: 'preview', name: f.name.trim() || tx('Your club name', '你的社团名称'), zh: f.name.trim() || tx('Your club name', '你的社团名称'), short: f.short, emoji: f.emoji, color: f.color, category: f.category, tags: f.tags, members: 1, intro: f.intro.trim() || tx('Describe what your club does, who it is for and how often you meet.', '介绍社团做什么、适合谁、多久活动一次。'), recruitment: { open: f.recruiting, from: today(), to: new Date(Date.parse(today() + 'T00:00:00Z') + 30 * 864e5).toISOString().slice(0, 10), roles: [] }, commitment: { hoursPerWeek: +f.hours || 0, fee: +f.fee || 0 }, reviews: [] };
    return `<div style="pointer-events:none">${clubCard(fake, true)}</div>`;
  }
  function pageNewClub() {
    const f = ncState();
    return `${back('#/clubs', tx('All clubs', '全部社团'))}
      ${ph(tx('Create a club', '新建社团'), tx('Start a new club in a minute. You become its president: post announcements, open recruitment and plan events from the Club Hub.', '一分钟创建一个新社团。你将成为社长，可以发布公告、开放招新，并在社团后台策划活动。'))}
      <div class="nc-grid"><div class="card pad" id="ncForm">
        <label class="f">${esc(tx('Club name', '社团名称'))} *</label><input class="input" id="nc_name" maxlength="60" value="${resc(f.name)}" placeholder="${esc(tx('e.g. Board Game Society', '例如：桌游社'))}">
        <div class="grid g2" style="gap:0 12px"><div><label class="f">${esc(tx('Short name', '简称'))}</label><input class="input" id="nc_short" maxlength="12" value="${resc(f.short)}" placeholder="${esc(tx('e.g. BGS', '例如：BGS'))}"></div>
          <div><label class="f">${esc(tx('Category', '类别'))}</label><select class="input" id="nc_cat">${Object.keys(CATN).map((k) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${esc(tx(CATN[k][0], CATN[k][1]))}</option>`).join('')}</select></div></div>
        <label class="f">${esc(tx('Icon', '图标'))}</label><div class="row wrap" style="gap:6px">${NC_EMO.map((e) => `<button type="button" class="emo-pick ${f.emoji === e ? 'on' : ''}" data-c="nc-emo" data-v="${e}">${e}</button>`).join('')}</div>
        <label class="f">${esc(tx('Colour', '颜色'))}</label><div class="row wrap" style="gap:8px">${NC_COL.map((col) => `<button type="button" class="col-pick ${f.color === col ? 'on' : ''}" style="background:${col}" data-c="nc-col" data-v="${col}" aria-label="${col}"></button>`).join('')}</div>
        <label class="f">${esc(tx('What does the club do?', '社团做什么？'))} *</label><textarea class="input" id="nc_intro" rows="4" maxlength="500" placeholder="${esc(tx('Who is it for, what you do together, how often you meet', '适合谁、一起做什么、多久活动一次'))}">${resc(f.intro)}</textarea>
        <label class="f">${esc(tx('Interests (up to 5)', '兴趣标签（最多 5 个）'))}</label><div class="chips">${TAGS().map((t) => `<button type="button" class="chip ${f.tags.includes(t) ? 'on' : ''}" data-c="nc-tag" data-v="${t}">${esc(tagL(t))}</button>`).join('')}</div>
        <div class="grid g3" style="gap:0 12px;align-items:end"><div><label class="f">${esc(tx('Hours / week', '每周小时'))}</label><input class="input" type="number" id="nc_hours" min="0" max="40" value="${resc(f.hours)}"></div><div><label class="f">${esc(tx('Fee (RM)', '会费 (RM)'))}</label><input class="input" type="number" id="nc_fee" min="0" max="1000" value="${resc(f.fee)}"></div>
          <label class="check small" style="height:38px"><input type="checkbox" id="nc_rec" ${f.recruiting ? 'checked' : ''}>${esc(tx('Open for new members now', '现在就开放加入'))}</label></div>
        <p class="help">${esc(tx('Club pages are public: do not add phone numbers, emails or ID numbers.', '社团主页是公开的，请勿填写电话、邮箱或证件号码。'))}</p>
        <div class="row" style="margin-top:12px"><a class="btn ghost" href="#/clubs">${esc(tx('Cancel', '取消'))}</a><div class="spacer"></div><button class="btn primary" data-c="nc-create">${I('plus', 'sm')}${esc(tx('Create club', '创建社团'))}</button></div></div>
      <div class="nc-side"><div class="tiny soft b" style="margin-bottom:8px;text-transform:uppercase;letter-spacing:.06em">${esc(tx('Preview', '预览'))}</div><div id="ncPrev">${ncPreview()}</div>
        <div class="card pad" style="margin-top:14px"><h3>${esc(tx('What happens next', '创建之后'))}</h3>
          ${[['user', tx('You become the president', '你会成为社长')], ['megaphone', tx('Post announcements to members and followers', '向成员和关注者发布公告')], ['briefcase', tx('Open recruitment and review applicants in the Club Hub', '在社团后台开放招新、筛选申请')], ['calendar', tx('Plan your first event with the AI planner', '用 AI 策划第一场活动')]].map(([ic, t]) => `<div class="li"><span class="row" style="gap:10px"><span class="ic-s">${I(ic, 'sm')}</span><span class="small">${esc(t)}</span></span></div>`).join('')}</div></div></div>`;
  }
  document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest('#ncForm')) { ncSync(); const p = document.getElementById('ncPrev'); if (p) p.innerHTML = ncPreview(); } });
  document.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('#ncForm')) { ncSync(); const p = document.getElementById('ncPrev'); if (p) p.innerHTML = ncPreview(); } });

  /* ================================================================ */
  /* OPPORTUNITIES                                                     */
  /* ================================================================ */
  async function pageOpps() {
    if (!C.allMatch) C.allMatch = await api('POST', '/api/campus/match', { limit: 200, perKind: 200, minScore: -99 });
    const score = Object.fromEntries(C.allMatch.items.map((x) => [x.id, x]));
    const s = me(); const saved = s.savedOpps || [];
    const kinds = ['all', ...new Set(D().opportunities.map((o) => o.kind))];
    const opps = D().opportunities.filter((o) => (C.oppKind === 'all' || o.kind === C.oppKind) && (!C.oppSaved || saved.includes(o.id)))
      .sort((a, b) => { const ca = a.deadline && a.deadline < today(), cb = b.deadline && b.deadline < today(); if (ca !== cb) return ca ? 1 : -1; return ((score[b.id] || {}).score || -50) - ((score[a.id] || {}).score || -50); });
    const apps = D().applications.filter((a) => a.studentId === s.id && a.oppId);
    return `
      ${ph(tx('Opportunity square', '校园机会广场'), tx('Competitions, company visits, ambassador roles, short gigs, event crews and research posts, sorted by how well they fit you, with the reasons.', '比赛、企业参访、校园大使、短期任务、活动帮手和科研岗位，按与你的匹配度排序，并说明原因。'))}
      <div class="toolbar"><div class="chips">${kinds.map((k) => `<button class="chip ${C.oppKind === k ? 'on' : ''}" data-c="oppkind" data-v="${k}">${k === 'all' ? '' : I(kindI(k), 'sm')}${esc(k === 'all' ? tx('All', '全部') : kindL(k))}</button>`).join('')}</div><div class="spacer"></div>
        <button class="chip ${C.oppSaved ? 'sel' : ''}" data-c="oppsaved">${I('bookmark', 'sm')}${esc(tx('Saved', '已收藏'))} · ${saved.length}</button></div>
      <div class="grid g2 stagger">${opps.map((o) => { const m = score[o.id]; const closed = o.deadline && o.deadline < today(); const ap = apps.find((a) => a.oppId === o.id); const sv = saved.includes(o.id); return `<div class="card pad opp lift ${closed ? 'closed' : ''}" id="${o.id}" style="--kc:${o.clubId ? (club(o.clubId) || {}).color : KCOL[o.kind] || '#6366f1'}">
        <div class="hd">${o.clubId ? tile(club(o.clubId)) : ktileG(o.kind)}<div style="flex:1;min-width:0"><div class="tiny muted">${esc(kindL(o.kind))} · ${esc(o.clubId ? cname(club(o.clubId)) : o.org)}</div><div class="t">${esc(o.title)}</div></div>${m && !closed ? fitRing(m.score, 'plain') : ''}</div>
        <p class="small" style="margin:0;color:var(--text-2)">${esc(o.description)}</p>
        <div class="row wrap" style="gap:6px">${o.deadline ? (closed ? pill(tx('Closed ', '已截止 ') + fmt(o.deadline), '', 'clock') : `<span class="cd-chip ${days(o.deadline) <= 5 ? 'bad' : ''}"><b>${esc(left(o.deadline))}</b>${esc(tx('apply by ', '截止 ') + fmt(o.deadline))}</span>`) : ''}${o.commitment ? pill(o.commitment, 'outline') : ''}${o.reward ? pill(o.reward, 'ok', 'gift') : ''}${srcBadge(o.source)}</div>
        ${m && !closed ? reasons(m.reasons, 4) : ''}
        <div class="actions">${closed ? `<span class="small muted">${esc(tx('Closed', '已截止'))}</span>` : `
          ${ap ? stPill(ap.status) : o.roleId ? `<a class="btn sm primary" href="#/club/${o.clubId}?tab=join">${esc(tx('Apply via club', '通过社团申请'))}</a>` : `<button class="btn sm primary" data-c="opp-apply" data-id="${o.id}">${esc(tx('Sign up', '报名'))}</button>`}
          <button class="btn sm ${sv ? 'on' : ''}" data-c="saveopp" data-id="${o.id}">${I('bookmark', 'sm')}${esc(sv ? tx('Saved · reminders on', '已收藏 · 会提醒') : tx('Save and remind me', '收藏并提醒'))}</button>
          ${['competition', 'research'].includes(o.kind) ? `<button class="btn sm" data-c="opp-team" data-id="${o.id}">${I('users', 'sm')}${esc(tx('Find teammates', '找队友'))}</button>` : ''}`}</div>
      </div>`; }).join('') || empty('briefcase', tx('Nothing here yet.', '暂时没有。'))}</div>`;
  }

  /* ================================================================ */
  /* PROJECTS                                                          */
  /* ================================================================ */
  function projectCard(p) {
    const s = me(); const owner = student(p.owner); const isOwner = p.owner === s.id;
    const sug = C.pjSuggest && C.pjSuggest.id === p.id ? C.pjSuggest.roles : null;
    const open = p.needs.filter((n) => !n.filled).length;
    return `<div class="card pad" id="${p.id}"><div class="row between" style="align-items:flex-start"><div style="min-width:0"><div class="b" style="font-size:15.5px">${esc(p.title)}</div><div class="row tiny muted" style="gap:6px;margin-top:4px">${avatar(owner, 20)}${esc(owner ? owner.name : '')}${isOwner ? ' · ' + esc(tx('you', '你')) : ''} · ${esc(tx('until ', '截止 '))}${esc(fmt(p.deadline))}</div></div>${stPill(p.status)}</div>
      <p class="small" style="margin:10px 0;color:var(--text-2)">${esc(p.description)}</p>
      ${p.needs.map((n, i) => `<div class="slot ${n.filled ? 'filled' : ''}"><span class="row wrap" style="gap:6px"><b class="small">${esc(n.role)}</b>${tagChips(n.tags)}</span>${n.filled ? `<span class="row small" style="gap:6px">${avatar(student(n.filled), 22)}${esc((student(n.filled) || {}).name || '')}</span>` : p.members.includes(s.id) ? `<span class="tiny muted">${esc(tx('open', '空缺'))}</span>` : `<button class="btn sm primary" data-c="join" data-id="${p.id}" data-n="${i}">${esc(tx('Join as this', '加入此角色'))}</button>`}</div>`).join('')}
      <div class="row between" style="margin-top:12px"><span class="avs">${p.members.slice(0, 6).map((x) => avatar(student(x), 24)).join('')}<span class="tiny muted">${p.members.length} ${esc(tx('in team', '人'))}</span></span>${isOwner && open ? `<button class="btn sm" data-c="pj-suggest" data-id="${p.id}">${I('sparkles', 'sm')}${esc(tx('Suggest teammates', '推荐队友'))}</button>` : ''}</div>
      ${sug ? `<div class="suggest" style="margin-top:12px"><div class="small b">${esc(tx('Suggested teammates (opted in to short-term help)', '推荐队友（已开放短期合作）'))}</div>${sug.map((r) => `<div style="margin-top:8px"><div class="tiny muted">${esc(r.role)}</div>${r.people.length ? r.people.map((c) => `<div class="row" style="margin-top:6px">${avatar(student(c.id), 26)}<div style="flex:1;min-width:0"><span class="small b">${esc(c.name)}</span> <span class="tiny muted">${esc(progL(c.programme))}</span>${reasons(c.reasons, 2)}</div><button class="btn sm" data-c="pj-invite" data-id="${p.id}" data-sid="${c.id}">${I('mail', 'sm')}${esc(tx('Invite', '邀请'))}</button></div>`).join('') : `<div class="tiny muted">—</div>`}</div>`).join('')}</div>` : ''}
    </div>`;
  }
  function pageProjects() {
    const s = me();
    const list = D().projects.filter((p) => C.pjFilter === 'all' || (C.pjFilter === 'mine' ? p.members.includes(s.id) : p.status === 'recruiting'));
    return `
      ${ph(tx('Teams and projects', '组队与项目'), tx('Cross-major projects and competition teams looking for people. Start your own and the agent suggests teammates who opted in.', '跨专业项目和比赛队伍在招人。发起项目后，智能体会推荐愿意合作的同学。'), `<button class="btn primary" data-c="pj-new">${I('plus', 'sm')}${esc(tx('Start a project', '发起项目'))}</button>`)}
      <div class="toolbar"><div class="seg">${[['all', tx('All', '全部')], ['recruiting', tx('Recruiting', '招人中')], ['mine', tx('My teams', '我的队伍')]].map(([k, l]) => `<button class="${C.pjFilter === k ? 'on' : ''}" data-c="pjfilter" data-v="${k}">${esc(l)}</button>`).join('')}</div></div>
      <div class="grid g2" style="align-items:start">${list.map(projectCard).join('') || empty('rocket', tx('No projects here yet.', '这里还没有项目。'))}</div>`;
  }
  function projectModal() {
    modal(`<h2>${esc(tx('Start a project', '发起项目'))}</h2><p class="small muted">${esc(tx('List the roles you need. The agent suggests students with matching skills who opted in to short-term work.', '列出需要的角色，智能体会推荐技能匹配、且愿意短期合作的同学。'))}</p>
      <label class="f">${esc(tx('Title', '名称'))}</label><input class="input" id="pj_title" placeholder="${esc(tx('e.g. Campus food map app', '例如：校园美食地图'))}">
      <label class="f">${esc(tx('What is it?', '项目简介'))}</label><textarea class="input" id="pj_desc" rows="3"></textarea>
      <label class="f">${esc(tx('Roles you need (comma separated)', '需要的角色（逗号分隔）'))}</label><input class="input" id="pj_roles" placeholder="${esc(tx('Frontend developer, UI designer, photographer', '前端开发, UI 设计, 摄影'))}">
      <div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="newproject">${I('rocket', 'sm')}${esc(tx('Create and find teammates', '创建并寻找队友'))}</button></div>`);
  }

  /* ================================================================ */
  /* ME                                                                */
  /* ================================================================ */
  function deadlineList(items) {
    if (!items.length) return `<p class="small muted" style="margin:0">${esc(tx('Nothing due in the next three weeks.', '未来三周没有截止事项。'))}</p>`;
    const W = { register_by: tx('register by', '报名截止'), happens: tx('happens', '举行'), apply_by: tx('apply by', '申请截止'), interview: tx('interview', '面试'), applied: tx('applied', '已申请'), offer: tx('offer', '录取') };
    return items.map((x) => `<div class="li"><span class="row" style="gap:10px;min-width:0">${I(kindI(x.kind) || 'clock', 'sm')}<span style="min-width:0"><span class="li-t">${esc(x.title)}</span><div class="tiny muted">${esc(W[x.what] || x.what)}${x.next ? ' · ' + esc(x.next) : ''}</div></span></span><span class="pill ${days(x.date) <= 3 ? 'bad' : 'warn'}">${esc(fmt(x.date))}</span></div>`).join('');
  }
  function deadlinesLocal(s) {
    const out = [];
    const within = (d) => d && days(d) >= 0 && days(d) <= 21;
    const reg = s.registeredEvents || [];
    for (const e of D().events) if ((e.interested.includes(s.id) || reg.includes(e.id)) && within(reg.includes(e.id) ? e.date : e.deadline || e.date)) out.push({ kind: 'event', title: e.title, date: reg.includes(e.id) ? e.date : e.deadline || e.date, what: reg.includes(e.id) ? 'happens' : e.deadline ? 'register_by' : 'happens' });
    for (const a of D().applications.filter((x) => x.studentId === s.id && ['applied', 'interview', 'offer'].includes(x.status))) {
      const d = ((a.next || '').match(/\d{4}-\d{2}-\d{2}/) || [null])[0];
      if (within(d)) out.push({ kind: a.oppId ? (byId(D().opportunities, a.oppId) || {}).kind || 'opportunity' : 'role', title: a.oppId ? (byId(D().opportunities, a.oppId) || {}).title : cname(club(a.clubId)), date: d, what: a.status, next: a.next });
    }
    for (const o of D().opportunities) if ((s.savedOpps || []).includes(o.id) && within(o.deadline)) out.push({ kind: o.kind, title: o.title, date: o.deadline, what: 'apply_by' });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
  function cvCard(cv) {
    return `<div class="card pad"><div class="row between"><h3 style="margin:0">${esc(tx('CV bullets', '简历要点'))}</h3><span class="pill ${cv.mode === 'llm' ? 'violet' : 'info'}">${esc(cv.mode === 'llm' ? tx('AI-polished · fact-checked', 'AI 润色 · 已核实') : tx('From your record', '来自你的记录'))}</span></div>
      ${cv.rejected ? `<div class="notice" style="margin-top:8px">${esc(cv.rejected)}</div>` : ''}
      <pre class="doc" id="cvText" style="font-family:var(--font);font-size:13.5px">${esc(cv.polished || cv.text)}</pre>
      <button class="btn sm" data-c="copy" data-target="cvText">${I('copy', 'sm')}${esc(tx('Copy', '复制'))}</button></div>`;
  }
  const appTitle = (a) => { if (a.oppId) return (byId(D().opportunities, a.oppId) || {}).title || ''; const c = club(a.clubId); return ((c && c.recruitment.roles.find((r) => r.id === a.roleId)) || {}).title || ''; };
  function pageMe() {
    const s = me();
    const apps = D().applications.filter((a) => a.studentId === s.id);
    const regs = D().events.filter((e) => (s.registeredEvents || []).includes(e.id)).sort((a, b) => a.date.localeCompare(b.date));
    const saved = D().opportunities.filter((o) => (s.savedOpps || []).includes(o.id));
    const invites = (D().invites || []).filter((v) => v.to === s.id);
    const myNotes = C.notif.items.filter((n) => n.to === 's:' + s.id);
    const pending = invites.filter((v) => v.status === 'sent').length + myNotes.filter((n) => !n.read).length;
    const AV = { weekday_day: tx('Weekday daytime', '工作日白天'), weekday_evening: tx('Weekday evenings', '工作日晚上'), weekend: tx('Weekends', '周末') };
    const T = C.meTab;
    let body = '';
    const upc = D().events.filter((e) => e.date >= today() && ((s.registeredEvents || []).includes(e.id) || e.interested.includes(s.id))).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 3);
    if (T === 'overview') body = `${sh2('ticket', tx('Your upcoming events', '你的近期活动'), tx('Registered or marked interested', '已报名或感兴趣的'), '#/events', tx('Find more', '发现更多'))}${upc.length ? `<div class="grid g3 stagger">${upc.map(evCard).join('')}</div>` : empty('calendar', tx('Nothing lined up yet.', '还没有安排。'), `<div class="row" style="justify-content:center;margin-top:12px"><a class="btn primary" href="#/events">${esc(tx('Browse events', '浏览活动'))}</a></div>`)}<div class="grid g2" style="align-items:start;margin-top:20px">
        <div class="card pad"><h3>${esc(tx('Deadlines and reminders', '截止与提醒'))}</h3>${deadlineList(deadlinesLocal(s))}</div>
        <div class="grid" style="gap:16px">
          <div class="card pad"><h3>${esc(tx('Saved opportunities', '收藏的机会'))}</h3>${saved.map((o) => `<a class="li" href="#/opps?o=${o.id}"><span class="li-t">${esc(o.title)}</span><span class="pill">${esc(left(o.deadline))}</span></a>`).join('') || `<p class="small muted" style="margin:0">${esc(tx('None yet.', '暂无。'))}</p>`}</div>
          <div class="card pad"><h3>${esc(tx('My clubs', '我的社团'))}</h3>${(s.clubs || []).filter((m) => !m.to && club(m.clubId)).map((m) => { const c = club(m.clubId); return `<a class="li" href="#/club/${c.id}"><span class="row" style="gap:10px;min-width:0">${tile(c, 'sm')}<span style="min-width:0"><span class="li-t">${esc(cname(c))}</span><div class="tiny muted">${esc(zt(m.role))}</div></span></span>${rankPill(m)}</a>`; }).join('') || `<p class="small muted" style="margin:0">${esc(tx('Not in a club yet.', '还没有加入社团。'))}</p>`}<a class="btn sm" style="margin-top:10px" href="#/clubs/new">${I('plus', 'sm')}${esc(tx('Create a club', '新建社团'))}</a></div>
          <div class="card pad"><h3>${esc(tx('Clubs I follow', '我关注的社团'))}</h3>${(s.follows || []).map((id) => club(id)).filter(Boolean).map((c) => `<a class="li" href="#/club/${c.id}"><span class="row" style="gap:10px">${tile(c, 'sm')}<span class="li-t">${esc(cname(c))}</span></span>${I('chev-r', 'sm')}</a>`).join('') || `<p class="small muted" style="margin:0">${esc(tx('Follow clubs to get their new events in your feed and notifications.', '关注社团后，它们的新活动会出现在推荐和通知里。'))}</p>`}</div></div></div>`;
    if (T === 'inbox') body = `<div class="grid g2" style="align-items:start"><div class="card pad"><h3>${esc(tx('Invitations from clubs', '社团邀请'))}</h3>${invites.map((v) => { const c = club(v.from); return `<div class="block"><div class="row between"><span class="row" style="gap:10px">${tile(c, 'sm')}<span><b>${esc(cname(c))}</b><div class="tiny muted">${esc(tagL(v.tag))}${v.date ? ' · ' + esc(fmt(v.date)) : ''} · ${esc(X().rel(v.at))}</div></span></span>${v.status === 'sent' ? pill(tx('New', '新'), 'violet') : stPill(v.status)}</div>
        <div class="quote" style="margin-top:10px">${esc(v.text)}</div>${v.reply ? `<div class="tiny muted" style="margin-top:6px">${esc(tx('Your reply: ', '你的回复：'))}${esc(v.reply)}</div>` : ''}
        ${v.status === 'sent' ? `<div class="row" style="margin-top:10px"><input class="input" id="invr_${v.id}" placeholder="${esc(tx('Optional reply', '可选回复'))}"><button class="btn sm primary" data-c="inv-set" data-id="${v.id}" data-v="accepted">${esc(tx('Accept', '接受'))}</button><button class="btn sm" data-c="inv-set" data-id="${v.id}" data-v="declined">${esc(tx('Decline', '婉拒'))}</button></div>` : ''}</div>`; }).join('') || `<p class="small muted" style="margin:0">${esc(tx('No invitations. Turn on "open to short-term help" in your profile so clubs can find you.', '暂无邀请。在资料里开启「接受短期任务」，社团才能找到你。'))}</p>`}
        <p class="help">${esc(tx('Clubs contact you through the platform only. Your phone number and email are never shown.', '社团只能通过平台联系你，不会看到你的电话和邮箱。'))}</p></div>
      <div class="card" style="overflow:hidden"><div class="pad-s row between" style="border-bottom:1px solid var(--line)"><b>${esc(tx('Notifications', '通知'))}</b>${myNotes.some((n) => !n.read) ? `<button class="btn sm ghost" data-c="nread-all">${esc(tx('Mark all read', '全部已读'))}</button>` : ''}</div>${myNotes.map((n) => `<div class="ntf ${n.read ? '' : 'unread'}" data-c="nopen" data-id="${esc(n.id)}" data-link="${esc(n.link || '')}"><span class="ic">${I(NICON[n.kind] || 'bell')}</span><div style="flex:1"><div class="tx">${esc(zh() ? n.zh : n.en)}</div><div class="tiny soft">${esc(X().rel(n.at))}</div></div></div>`).join('') || `<div class="empty small">${esc(tx('Nothing yet.', '暂无。'))}</div>`}</div></div>`;
    if (T === 'apps') {
      const cols = [['applied', tx('Applied', '已申请'), ['applied']], ['interview', tx('Interview', '面试'), ['interview']], ['offer', tx('Offer', '录取'), ['offer', 'accepted']], ['closed', tx('Closed', '已结束'), ['rejected', 'withdrawn']]];
      body = apps.length ? `<div class="pipe">${cols.map(([k, l, sts]) => { const list = apps.filter((a) => sts.includes(a.status)); return `<div class="col"><h3>${esc(l)} <span class="pill">${list.length}</span></h3>${list.map((a) => { const c = club(a.clubId); return `<div class="item"><div class="row" style="gap:8px">${c ? tile(c, 'sm') : kTile('opportunity', 'sm')}<div style="min-width:0"><div class="small b">${esc(appTitle(a))}</div><div class="tiny muted">${esc(c ? cname(c) : (byId(D().opportunities, a.oppId) || {}).org || '')}</div></div></div>
        ${a.next ? `<div class="tiny" style="margin-top:8px;color:var(--text-2)">${I('arrow-r', 'sm')} ${esc(a.next)}</div>` : ''}<div class="tiny soft" style="margin-top:4px">${esc(tx('updated ', '更新于 '))}${esc(X().rel(a.updated))}</div>
        <div class="row wrap" style="gap:6px;margin-top:8px">${a.status === 'offer' ? `<button class="btn sm primary" data-c="app-student" data-id="${a.id}" data-v="accepted">${esc(tx('Accept offer', '接受录取'))}</button>` : ''}${a.status === 'accepted' ? stPill('accepted') : ''}${['applied', 'interview', 'offer'].includes(a.status) ? `<button class="btn sm ghost" data-c="app-student" data-id="${a.id}" data-v="withdrawn">${esc(tx('Withdraw', '撤回'))}</button>` : ''}${a.status === 'interview' && c ? `<a class="btn sm" href="#/club/${c.id}?tab=join">${esc(tx('Interview tips', '面经'))}</a>` : ''}</div></div>`; }).join('')}</div>`; }).join('')}</div>` : empty('briefcase', tx('No applications yet. Apply to a club role or sign up for an opportunity.', '还没有申请。可以申请社团职位或报名机会。'), `<div class="row" style="justify-content:center;margin-top:12px"><a class="btn primary" href="#/opps">${esc(tx('Browse opportunities', '浏览机会'))}</a></div>`);
    }
    if (T === 'exp') body = `<div class="grid g2" style="align-items:start"><div class="card pad"><h3>${esc(tx('Experience record', '经历档案'))}</h3><div class="tl">${s.experiences.map((e) => `<div class="tl-item"><span class="date">${esc(e.date)}</span><div><b class="small">${esc(e.title)}</b><div class="tiny muted">${esc(e.outcome)}${e.org ? ' · ' + esc(cname(club(e.org)) || e.org) : ''}${e.hours ? ' · ' + e.hours + 'h' : ''}</div></div></div>`).join('') || `<p class="small muted">—</p>`}</div>
        <hr class="sep"><h3>${esc(tx('Clubs', '社团'))}</h3>${s.clubs.map((m) => `<div class="li"><span class="row" style="gap:10px">${tile(club(m.clubId), 'sm')}<span class="li-t">${esc(cname(club(m.clubId)))}</span></span><span class="tiny muted">${esc(m.role)} · ${esc(m.from)}–${esc(m.to || tx('now', '至今'))}</span></div>`).join('') || `<p class="small muted">—</p>`}
        ${s.portfolio.length ? `<hr class="sep"><h3>${esc(tx('Portfolio', '作品集'))}</h3>${s.portfolio.map((p) => `<div class="small" style="margin:4px 0">${esc(p.title)} <span class="tag">${esc(tagL(p.kind))}</span></div>`).join('')}` : ''}</div>
      <div class="card pad"><h3>${esc(tx('Add an experience', '添加经历'))}</h3>
        <div class="grid g2" style="gap:0 12px"><div><label class="f">${esc(tx('Type', '类型'))}</label><select class="input" id="xp_type"><option value="event">${esc(tx('Event / role', '活动 / 职务'))}</option><option value="competition">${esc(tx('Competition', '比赛'))}</option><option value="volunteer">${esc(tx('Volunteering', '志愿'))}</option><option value="project">${esc(tx('Project', '项目'))}</option></select></div><div><label class="f">${esc(tx('Hours', '小时'))}</label><input class="input" type="number" id="xp_hours"></div></div>
        <label class="f">${esc(tx('What did you do?', '做了什么？'))}</label><input class="input" id="xp_title">
        <label class="f">${esc(tx('Result (numbers help)', '成果（最好有数字）'))}</label><input class="input" id="xp_out">
        <button class="btn primary" style="margin-top:12px" data-c="addexp">${esc(tx('Add to record', '加入档案'))}</button></div></div>`;
    if (T === 'cv') body = `<div class="grid g2" style="align-items:start"><div class="card pad"><h3>${esc(tx('Generate application material', '生成申请材料'))}</h3>
        <p class="small muted">${esc(tx('Built only from your recorded experience. The AI version may rephrase for a target, but any number that is not in your record is rejected automatically.', '只使用你记录的经历。AI 版本可以按目标改写措辞，但凡出现记录中没有的数字，都会被自动拒绝。'))}</p>
        <label class="f">${esc(tx('Target', '用途'))}</label><input class="input" id="cvTarget" value="${esc(tx("a master's application in finance", '金融硕士申请'))}">
        <div class="row" style="margin-top:12px"><button class="btn" data-c="cv">${I('file', 'sm')}${esc(tx('From my record', '按记录生成'))}</button><button class="btn primary" data-c="cv-ai" ${D().llm ? '' : 'disabled title="No LLM configured"'}>${I('sparkles', 'sm')}${esc(tx('AI polish + fact-check', 'AI 润色 + 核实'))}</button></div>
        ${D().llm ? '' : `<p class="help">${esc(tx('AI polish needs an LLM key in Settings.', 'AI 润色需要在设置中配置模型。'))}</p>`}</div>
      <div>${C.cv ? cvCard(C.cv) : ''}</div></div>`;
    return `
      <div class="card me-hero"><div class="me-cover">${art(s.id, '#6366f1')}</div><div class="me-body">
        <div class="me-top">${avatar(s, 96)}<div class="who2"><h1 style="font-size:26px">${esc(s.name)}</h1><div class="muted small" style="margin-top:4px">${esc(progL(s.programme))} · ${esc(tx('Year ', '大'))}${s.year}${s.rating ? ' · ★ ' + s.rating : ''}</div>
          <div class="pfmeter"><span class="meter"><span style="width:${pfPct(s)}%"></span></span>${esc(tx(`Profile ${pfPct(s)}% complete`, `资料完成度 ${pfPct(s)}%`))}</div></div>
          <div class="row"><button class="btn primary" data-c="profile-edit">${I('edit', 'sm')}${esc(tx('Edit profile', '编辑资料'))}</button><button class="btn" data-c="profile-new" title="${esc(tx('Try onboarding as a brand-new student', '以新同学身份体验注册'))}">${I('user-plus', 'sm')}${esc(tx('New student', '新同学'))}</button></div></div>
        ${s.bio ? `<p style="margin:14px 0 0;color:var(--text-2);max-width:720px">${esc(s.bio)}</p>` : ''}
        <div class="me-stats">${[[regs.length, tx('events registered', '场已报名活动')], [apps.length, tx('applications', '份申请')], [s.experiences.length, tx('experiences recorded', '条经历')], [s.hoursVolunteered || 0, tx('volunteer hours', '志愿小时')]].map(([v, l]) => `<div><b data-count="${v}">${v}</b><span>${esc(l)}</span></div>`).join('')}</div>
        <div class="row wrap" style="gap:22px;margin-top:16px;align-items:flex-start"><div><div class="tiny soft">${esc(tx('Skills', '技能'))}</div><div>${s.skills.map((k) => `<span class="tag ${k.level >= 3 ? 'lv3' : ''}">${esc(tagL(k.tag))}<span class="lv">${'●'.repeat(k.level)}</span></span>`).join('') || '—'}</div></div><div><div class="tiny soft">${esc(tx('Goals', '目标'))}</div><div>${tagChips(s.goals) || '—'}</div></div><div><div class="tiny soft">${esc(tx('Interests', '兴趣'))}</div><div>${tagChips(s.interests) || '—'}</div></div><div><div class="tiny soft">${esc(tx('Free time', '空闲时间'))}</div><div>${(s.availability || []).map((a) => `<span class="tag">${esc(AV[a] || a)}</span>`).join('') || '—'}</div></div><div><div class="tiny soft">${esc(tx('Short-term help', '短期任务'))}</div><div>${s.openToShortTerm ? pill(tx('Open', '接受'), 'ok') : pill(tx('Not now', '暂不'))}</div></div></div></div></div>
      ${tabs('me', [['overview', tx('Overview', '概览')], ['inbox', tx('Inbox', '收件箱'), pending, 'inbox'], ['apps', tx('Applications', '申请进度'), apps.length], ['exp', tx('Experience', '经历档案'), s.experiences.length], ['cv', tx('CV', '简历')]], T)}${body}`;
  }

  /* profile editor + onboarding */
  function profileModal(mode) {
    const s = mode === 'new' ? { name: '', bio: '', programme: 'business', year: 1, skills: [], goals: [], interests: [], availability: ['weekend'], openToShortTerm: true } : me();
    C.pf = { mode, name: s.name, bio: s.bio || '', programme: s.programme, year: s.year, skills: s.skills.map((x) => ({ ...x })), goals: [...s.goals], interests: [...s.interests], availability: [...(s.availability || [])], openToShortTerm: !!s.openToShortTerm };
    const bg = modal('', true); C.pfBg = bg; paintPf();
  }
  function readPf() {
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; };
    if (!C.pf || !$('#pf_name')) return;
    Object.assign(C.pf, { name: v('pf_name'), bio: v('pf_bio'), programme: v('pf_prog'), year: +v('pf_year'), openToShortTerm: $('#pf_open').checked, availability: [...document.querySelectorAll('[data-pf-av]:checked')].map((x) => x.value) });
  }
  function paintPf() {
    const p = C.pf; const all = TAGS(); const have = new Set(p.skills.map((x) => x.tag));
    const chipset = (key, sel) => `<div class="chips">${all.map((t) => `<button class="chip ${sel.includes(t) ? 'sel' : ''}" data-c="pf-tog" data-k="${key}" data-t="${t}">${esc(tagL(t))}</button>`).join('')}</div>`;
    C.pfBg.querySelector('.modal').innerHTML = `<h2>${esc(p.mode === 'new' ? tx('Join as a new student', '新同学注册') : tx('Edit your profile', '编辑资料'))}</h2>
      <p class="small muted">${esc(tx('Matching uses only what you enter here. Do not add phone numbers, emails or ID numbers.', '匹配只使用你在这里填写的信息。请勿填写电话、邮箱或证件号。'))}</p>
      <div class="grid g2" style="gap:0 12px"><div><label class="f">${esc(tx('Display name', '显示名'))}</label><input class="input" id="pf_name" maxlength="40" value="${esc(p.name)}" placeholder="${esc(tx('e.g. Sam L.', '例如：小林'))}"></div>
        <div class="row" style="gap:8px"><div style="flex:2"><label class="f">${esc(tx('Programme', '专业'))}</label><select class="input" id="pf_prog">${Object.keys(D().programmes).map((k) => `<option value="${k}" ${p.programme === k ? 'selected' : ''}>${esc(progL(k))}</option>`).join('')}</select></div><div style="flex:1"><label class="f">${esc(tx('Year', '年级'))}</label><select class="input" id="pf_year">${[1, 2, 3, 4, 5].map((n) => `<option ${p.year === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div></div>
      <label class="f">${esc(tx('Short bio', '简介'))}</label><textarea class="input" id="pf_bio" rows="2" maxlength="300">${resc(p.bio)}</textarea>
      <label class="f">${esc(tx('Skills and level', '技能与熟练度'))}</label>
      <div class="col-flex" style="gap:6px">${p.skills.map((k) => `<div class="row" style="gap:8px"><span class="tag" style="margin:0;min-width:130px">${esc(tagL(k.tag))}</span><div class="seg">${[1, 2, 3].map((n) => `<button class="${k.level === n ? 'on' : ''}" data-c="pf-level" data-t="${k.tag}" data-n="${n}">${esc([tx('Beginner', '入门'), tx('Good', '熟练'), tx('Strong', '精通')][n - 1])}</button>`).join('')}</div><button class="btn sm ghost" data-c="pf-rm" data-t="${k.tag}" aria-label="Remove">${I('x', 'sm')}</button></div>`).join('')}
        <select class="input" data-c-change="pf-add" style="max-width:260px"><option value="">${esc(tx('+ Add a skill', '+ 添加技能'))}</option>${all.filter((t) => !have.has(t)).map((t) => `<option value="${t}">${esc(tagL(t))}</option>`).join('')}</select></div>
      <label class="f">${esc(tx('Goals (what you want to gain)', '目标（想获得什么）'))}</label>${chipset('goals', p.goals)}
      <label class="f">${esc(tx('Interests', '兴趣'))}</label>${chipset('interests', p.interests)}
      <label class="f">${esc(tx('Usually free', '通常空闲'))}</label><div class="row wrap" style="gap:16px">${[['weekday_day', tx('Weekday daytime', '工作日白天')], ['weekday_evening', tx('Weekday evenings', '工作日晚上')], ['weekend', tx('Weekends', '周末')]].map(([k, l]) => `<label class="check"><input type="checkbox" data-pf-av value="${k}" ${p.availability.includes(k) ? 'checked' : ''}>${esc(l)}</label>`).join('')}</div>
      <label class="check" style="margin-top:14px"><input type="checkbox" id="pf_open" ${p.openToShortTerm ? 'checked' : ''}>${esc(tx('Clubs may invite me for short-term help (through the platform only)', '允许社团通过平台邀请我参与短期任务'))}</label>
      <div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="pf-save">${esc(p.mode === 'new' ? tx('Create and see my matches', '创建并查看推荐') : tx('Save', '保存'))}</button></div>`;
  }

  /* ================================================================ */
  /* CLUB HUB (organiser side)                                         */
  /* ================================================================ */
  function barChart(rows) {
    if (!rows.length) return `<p class="small muted">${esc(tx('No events yet.', '暂无活动。'))}</p>`;
    const W = 560, H = 220, pl = 34, pb = 44, pt = 10;
    const max = Math.max(...rows.map((r) => Math.max(r.capacity || 0, r.registered || 0)), 10);
    const step = (W - pl - 10) / rows.length; const bw = Math.min(38, step * 0.6);
    const y = (v) => pt + (H - pt - pb) * (1 - v / max);
    const ticks = [0, 0.5, 1].map((k) => Math.round(max * k));
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tx('Registrations against capacity per event', '各活动报名与名额'))}">
      ${ticks.map((t) => `<line x1="${pl}" x2="${W - 6}" y1="${y(t)}" y2="${y(t)}" stroke="#eef0f3"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join('')}
      ${rows.map((r, i) => { const x = pl + step * i + (step - bw) / 2; const tt = zt(r.title); const cut = zh() ? 8 : LG() === 'en' ? 14 : 12; const lab = tt.length > cut ? tt.slice(0, cut - 1) + '…' : tt; return `<g><title>${esc(r.title)}: ${r.registered}/${r.capacity || '—'}</title>${r.capacity ? `<rect x="${x}" y="${y(r.capacity)}" width="${bw}" height="${H - pb - y(r.capacity)}" rx="4" fill="#e0e7ff"/>` : ''}<rect x="${x}" y="${y(r.registered)}" width="${bw}" height="${H - pb - y(r.registered)}" rx="4" fill="${r.date < today() ? '#4f46e5' : '#818cf8'}"/><text x="${x + bw / 2}" y="${H - pb + 14}" text-anchor="middle">${esc(lab)}</text><text x="${x + bw / 2}" y="${H - pb + 28}" text-anchor="middle" style="fill:#9ca3af">${esc(r.date.slice(5))}</text></g>`; }).join('')}
    </svg><div class="legend" style="margin-top:6px"><span><i style="background:#4f46e5"></i>${esc(tx('registered (past)', '已报名（已举办）'))}</span><span><i style="background:#818cf8"></i>${esc(tx('registered (upcoming)', '已报名（即将举办）'))}</span><span><i style="background:#e0e7ff"></i>${esc(tx('capacity', '名额'))}</span></div>`;
  }
  function donut(parts) {
    const total = parts.reduce((s, p) => s + p.v, 0);
    if (!total) return `<p class="small muted">${esc(tx('No applications yet.', '还没有申请。'))}</p>`;
    let acc = 0; const R = 42, L = 2 * Math.PI * R;
    return `<div class="row" style="gap:18px"><svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="${esc(tx('Applications by status', '申请状态分布'))}"><circle cx="60" cy="60" r="${R}" fill="none" stroke="#f3f4f6" stroke-width="14"/>${parts.filter((p) => p.v).map((p) => { const len = (p.v / total) * L; const s = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${p.c}" stroke-width="14" stroke-dasharray="${len} ${L - len}" stroke-dashoffset="${-acc}" transform="rotate(-90 60 60)"/>`; acc += len; return s; }).join('')}<text x="60" y="58" text-anchor="middle" style="font-size:22px;font-weight:700;fill:#111827">${total}</text><text x="60" y="76" text-anchor="middle" style="font-size:11px;fill:#6b7280">${esc(tx('applicants', '申请'))}</text></svg>
      <div class="col-flex" style="gap:6px">${parts.map((p) => `<span class="small row" style="gap:8px"><i style="width:10px;height:10px;border-radius:3px;background:${p.c};display:inline-block"></i>${esc(p.l)} <b>${p.v}</b></span>`).join('')}</div></div>`;
  }
  async function pageHub() {
    const c = myClub(); const T = C.hubTab;
    const apps = D().applications.filter((x) => x.clubId === c.id);
    let body = '';
    if (T === 'overview') {
      const KC = { users: '#eef0ff', calendar: '#ecfeff', ticket: '#fdf2f8', chart: '#f0fdf4', star: '#fffbeb', heart: '#fff1f2', briefcase: '#f5f3ff', merge: '#eff6ff' };
      const KCI = { users: '#4f46e5', calendar: '#0891b2', ticket: '#db2777', chart: '#16a34a', star: '#d97706', heart: '#e11d48', briefcase: '#7c3aed', merge: '#2563eb' };
      const a = await api('GET', '/api/campus/analytics/' + c.id);
      const wishes = C.wishes || (C.wishes = (await api('GET', '/api/campus/wishes')).clusters);
      const mineW = wishes.filter((w) => w.responders.some((r) => r.clubId === c.id));
      const cnt = (sts) => apps.filter((x) => sts.includes(x.status)).length;
      body = `<div class="grid g4">${[[a.members, tx('members', '成员'), 'users'], [a.upcoming, tx('upcoming events', '即将举办'), 'calendar'], [a.registrations, tx('registrations', '报名人次'), 'ticket'], [a.avgFill === null ? '—' : a.avgFill + '%', tx('average fill', '平均上座率'), 'chart'], [a.avgRating ?? '—', tx('average rating', '平均评分'), 'star'], [a.interest, tx('students interested', '感兴趣人数'), 'heart'], [apps.length, tx('applications', '收到申请'), 'briefcase'], [D().collabs.filter((x) => x.from === c.id || x.to === c.id).length, tx('collaborations', '合作'), 'merge']].map(([v, l, ic]) => `<div class="card kpi" style="--kc:${KC[ic] || '#eef0ff'}"><span class="ic" style="background:${KC[ic] || '#eef0ff'};color:${KCI[ic] || '#4f46e5'}">${I(ic)}</span><b data-count="${esc(v)}">${esc(v)}</b><span class="d">${esc(l)}</span></div>`).join('')}</div>
        <div class="split" style="margin-top:16px"><div class="card pad"><h3>${esc(tx('Registrations per event', '各活动报名'))}</h3>${barChart([...a.perEvent].sort((x, y) => x.date.localeCompare(y.date)))}</div>
          <div class="grid" style="gap:16px"><div class="card pad"><div class="row between"><h3 style="margin:0">${esc(tx('Recruitment', '招新'))}</h3><a class="small" style="color:var(--accent)" href="#/hub?tab=recruit">${esc(tx('Manage', '管理'))} →</a></div><div style="margin-top:12px">${donut([{ l: tx('Applied', '已申请'), v: cnt(['applied']), c: '#c7d2fe' }, { l: tx('Interview', '面试'), v: cnt(['interview']), c: '#818cf8' }, { l: tx('Offer / joined', '录取 / 加入'), v: cnt(['offer', 'accepted']), c: '#4f46e5' }, { l: tx('Closed', '已结束'), v: cnt(['rejected', 'withdrawn']), c: '#e5e7eb' }])}</div></div>
          <div class="card pad"><h3>${esc(tx('Demand you could answer', '你们可以回应的需求'))}</h3>${mineW.slice(0, 4).map((w) => `<a class="li" href="#/wishes"><span class="li-t">${esc(tagL(w.tag))}</span><span class="pill violet">${w.count} ${esc(tx('students', '人'))}</span></a>`).join('') || `<p class="small muted" style="margin:0">—</p>`}</div></div></div>
        <div class="grid g3" style="margin-top:16px">${[['talent', '#/talent', tx('Find helpers', '找帮手'), tx('Photographers, MCs, designers who opted in', '已开放合作的摄影、主持、设计')], ['network', '#/network', tx('Swap resources', '资源互换'), tx('Equipment, venues and sponsors with other clubs', '与其他社团交换设备、场地、赞助')], ['history', '#/hub?tab=memory', tx('Club memory', '社团记忆'), tx('Ask what past committees did', '问往届怎么做的')]].map(([ic, h, t, d]) => `<a class="card pad-s mcard" href="${h}"><div class="row" style="gap:12px"><span class="tile sm" style="background:var(--accent-soft);color:var(--accent)">${I(ic)}</span><div><div class="b">${esc(t)}</div><div class="tiny muted">${esc(d)}</div></div></div></a>`).join('')}</div>`;
    }
    if (T === 'recruit') {
      const list = await api('GET', '/api/campus/clubs/' + c.id + '/applicants');
      body = `<div class="card pad"><div class="row between wrap"><h3 style="margin:0">${esc(tx('Recruitment window', '招新时间'))}</h3><label class="check"><input type="checkbox" id="rc_open" ${c.recruitment.open ? 'checked' : ''}>${esc(tx('Open for applications', '开放申请'))}</label></div>
          <div class="grid g3" style="gap:0 12px"><div><label class="f">${esc(tx('From', '开始'))}</label><input class="input" type="date" id="rc_from" value="${esc(c.recruitment.from)}"></div><div><label class="f">${esc(tx('To', '截止'))}</label><input class="input" type="date" id="rc_to" value="${esc(c.recruitment.to)}"></div><div><label class="f">${esc(tx('Process (use -> between steps)', '流程（步骤之间用 ->）'))}</label><input class="input" id="rc_proc" value="${resc(c.recruitment.process)}"></div></div>
          <button class="btn" style="margin-top:12px" data-c="rec-save">${esc(tx('Save recruitment settings', '保存招新设置'))}</button></div>
        <div class="card" style="margin-top:16px;overflow:hidden"><div class="pad-s row between" style="border-bottom:1px solid var(--line)"><b>${esc(tx('Applicants', '申请者'))} · ${list.length}</b><span class="tiny muted">${esc(tx('Fit is computed from skills, goals, past work and organiser ratings. You decide.', '匹配度依据技能、目标、过往经历和组织者评分计算，最终由你决定。'))}</span></div>
          ${list.length ? `<div style="overflow:auto"><table class="t"><tr><th>${esc(tx('Applicant', '申请者'))}</th><th>${esc(tx('Role', '职位'))}</th><th style="min-width:200px">${esc(tx('Fit', '匹配度'))}</th><th>${esc(tx('Status', '状态'))}</th><th></th></tr>
          ${list.map((a) => `<tr><td><div class="row" style="gap:8px">${avatar(a.student, 30)}<div><div class="b">${esc(a.student ? a.student.name : '')}</div><div class="tiny muted">${esc(progL(a.student && a.student.programme))} · Y${a.student ? a.student.year : ''}</div></div></div>${a.note ? `<div class="tiny muted" style="margin-top:4px">“${esc(a.note)}”</div>` : ''}</td><td class="small">${esc(a.roleTitle)}</td>
            <td>${a.fit ? `<div class="row" style="gap:8px"><div class="meter" style="flex:1"><span style="width:${a.fit.pct}%"></span></div><b class="small">${a.fit.pct}%</b></div>${reasons(a.fit.reasons, 3)}` : '—'}</td>
            <td>${stPill(a.status)}${a.next ? `<div class="tiny muted" style="margin-top:4px;max-width:180px">${esc(a.next)}</div>` : ''}</td>
            <td><div class="row" style="gap:4px;justify-content:flex-end">${['applied'].includes(a.status) ? `<button class="btn sm" data-c="ap-set" data-id="${a.id}" data-v="interview">${esc(tx('Interview', '面试'))}</button>` : ''}${['applied', 'interview'].includes(a.status) ? `<button class="btn sm primary" data-c="ap-set" data-id="${a.id}" data-v="offer">${esc(tx('Offer', '录取'))}</button><button class="btn sm ghost danger" data-c="ap-set" data-id="${a.id}" data-v="rejected">${esc(tx('Decline', '婉拒'))}</button>` : ''}</div></td></tr>`).join('')}</table></div>` : `<div class="empty small">${esc(c.recruitment.open ? tx('No applications yet.', '还没有申请。') : tx('Recruitment is closed.', '未在招新。'))}</div>`}</div>`;
    }
    if (T === 'page') body = `<div class="grid g2" style="align-items:start"><div class="card pad"><h3>${esc(tx('Public club page', '社团公开主页'))}</h3>
        <label class="f">${esc(tx('Introduction', '介绍'))}</label><textarea class="input" id="cp_intro" rows="4" maxlength="500">${resc(c.intro)}</textarea>
        <div class="grid g3" style="gap:0 12px"><div><label class="f">${esc(tx('Hours / week', '每周小时'))}</label><input class="input" type="number" id="cp_hours" value="${c.commitment.hoursPerWeek}"></div><div><label class="f">${esc(tx('Fee (RM)', '会费 (RM)'))}</label><input class="input" type="number" id="cp_fee" value="${c.commitment.fee}"></div><div><label class="f">${esc(tx('Peak season', '忙季'))}</label><input class="input" id="cp_peak" value="${resc(c.commitment.peak)}"></div></div>
        <div class="row" style="margin-top:12px"><button class="btn primary" data-c="club-save">${esc(tx('Save page', '保存主页'))}</button><a class="btn ghost" href="#/club/${c.id}">${I('eye', 'sm')}${esc(tx('View public page', '查看公开主页'))}</a></div>
        <hr class="sep"><h3>${esc(tx('Open roles', '招新职位'))}</h3>${c.recruitment.roles.map((r) => `<div class="li"><span><span class="li-t">${esc(r.title)}</span><div class="tiny muted">${esc(r.dept)} · ${esc(r.commitment)}</div></span><button class="btn sm ghost danger" data-c="role-del" data-rid="${r.id}" aria-label="Remove">${I('trash', 'sm')}</button></div>`).join('') || `<p class="small muted">—</p>`}
        <div class="grid g2" style="gap:0 12px;margin-top:6px"><div><label class="f">${esc(tx('Role title', '职位名称'))}</label><input class="input" id="rl_title"></div><div><label class="f">${esc(tx('Department', '部门'))}</label><select class="input" id="rl_dept">${c.structure.map((d) => `<option>${esc(d.dept)}</option>`).join('')}</select></div></div>
        <label class="f">${esc(tx('Requirements', '要求'))}</label><input class="input" id="rl_req"><label class="f">${esc(tx('Commitment', '时间投入'))}</label><input class="input" id="rl_com" placeholder="2–3 h/week">
        <button class="btn" style="margin-top:12px" data-c="role-add">${I('plus', 'sm')}${esc(tx('Add role', '添加职位'))}</button></div>
      <div class="card pad"><h3>${esc(tx('Resources: what you offer and need', '资源：能提供与需要'))}</h3>${[...c.offers.map((o) => ['gift', o, tx('Offer', '提供')]), ...c.needs.map((o) => ['help', o, tx('Need', '需要')])].map(([ic, o, l]) => `<div class="li"><span class="row" style="gap:8px;min-width:0">${I(ic, 'sm')}<span style="min-width:0"><span class="li-t">${esc(o.title)}</span><div class="tiny muted">${esc(l)} · ${esc(o.type)}</div></span></span><button class="btn sm ghost danger" data-c="offer-del" data-oid="${o.id}" aria-label="Remove">${I('trash', 'sm')}</button></div>`).join('') || `<p class="small muted">—</p>`}
        ${resourceForm()}</div></div>`;
    if (T === 'plan') {
      const evs = (X().S.state && X().S.state.events) || [];
      body = `<div class="card pad row wrap between"><div style="flex:1;min-width:260px"><h3 style="margin:0">${esc(tx('AI event planner', 'AI 活动策划'))}</h3><p class="muted small" style="margin:6px 0 0">${esc(tx('Describe an event in one sentence. The planning agent works back deadlines from the rules, builds a budget, assigns tasks and drafts the paperwork. Then publish it to the campus calendar.', '一句话描述活动，策划智能体会按规则倒推截止日、做预算、分配任务并起草文书，然后发布到校园日历。'))}</p></div><a class="btn primary" href="#/planner">${I('clipboard', 'sm')}${esc(tx('Open planner', '打开策划'))}</a></div>
        <div class="sh"><h2>${esc(tx('Events in the planner', '策划中的活动'))}</h2></div>${evs.map((e) => `<a class="card pad-s li" style="margin-bottom:8px;border-bottom:1px solid var(--line)" href="#/e/${e.id}"><span><span class="li-t">${esc(e.title)}</span><div class="tiny muted">${esc(e.date ? fmt(e.date) : tx('date TBC', '日期待定'))}</div></span><span class="row" style="gap:6px">${pill(e.status)}${e.health !== undefined && e.health !== null ? pill(tx('health ', '健康度 ') + e.health, e.health >= 80 ? 'ok' : 'warn') : ''}${e.status === 'approved' ? `<button class="btn sm" data-c="publish-planned" data-id="${e.id}">${I('send', 'sm')}${esc(tx('Publish to campus', '发布到校园'))}</button>` : ''}</span></a>`).join('') || empty('clipboard', tx('No planned events yet.', '还没有策划中的活动。'))}`;
    }
    if (T === 'memory') {
      const arch = D().archive.filter((a) => a.clubId === c.id);
      const pastEv = D().events.filter((e) => e.clubId === c.id && e.date < today()).sort((a, b) => b.date.localeCompare(a.date));
      const KN = { event_report: tx('Event report', '活动报告'), sponsor: tx('Sponsor note', '赞助经验'), vendor: tx('Vendor', '供应商'), lesson: tx('Lesson', '教训'), handover: tx('Handover', '交接'), template: tx('Template', '模板') };
      body = `<div class="grid g2" style="align-items:start"><div class="grid" style="gap:16px"><div class="card pad"><h3>${esc(tx('Ask the club memory', '问社团记忆'))}</h3>
          <div class="row"><input class="input" id="memQ" placeholder="${esc(tx('e.g. How did we get the jersey sponsor?', '例如：我们之前怎么拿到球衣赞助？'))}"><button class="btn primary" data-c="memask">${esc(tx('Ask', '提问'))}</button></div>
          <label class="check" style="margin-top:10px"><input type="checkbox" id="memAll">${esc(tx('Search all clubs (shared knowledge)', '搜索全部社团（共享知识）'))}</label>
          <div id="memOut" style="margin-top:12px">${C.memory ? memoryCard(C.memory) : ''}</div></div>
          <div class="card pad"><h3>${esc(tx('Past events → reports', '往期活动 → 报告'))}</h3>${pastEv.map((e) => { const done = arch.some((x) => x.eventId === e.id); return `<div class="li"><span><span class="li-t">${esc(e.title)}</span><div class="tiny muted">${esc(fmt(e.date))} · ${e.reviews.length} ${esc(tx('reviews', '条评价'))}</div></span>${done ? pill(tx('In archive', '已存档'), 'ok', 'check') : `<button class="btn sm" data-c="report" data-id="${e.id}">${I('file', 'sm')}${esc(tx('Draft report', '生成报告'))}</button>`}</div>`; }).join('') || `<p class="small muted" style="margin:0">${esc(tx('No past events yet.', '还没有往期活动。'))}</p>`}</div>
          <div class="card pad"><h3>${esc(tx('Record something for the next committee', '为下一届留下记录'))}</h3>
            <label class="f">${esc(tx('Kind', '类型'))}</label><select class="input" id="ar_kind">${Object.entries(KN).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>
            <label class="f">${esc(tx('Title', '标题'))}</label><input class="input" id="ar_title">
            <label class="f">${esc(tx('What happened / what to do next time', '发生了什么 / 下次怎么做'))}</label><textarea class="input" id="ar_body" rows="4"></textarea>
            <button class="btn primary" style="margin-top:12px" data-c="archive-add">${esc(tx('Save to archive', '存入档案'))}</button></div></div>
        <div class="card pad"><h3>${esc(tx('Archive', '档案'))} · ${arch.length}</h3>${arch.map((a) => `<details class="arch"><summary>${pill(KN[a.kind] || a.kind, 'outline')}<b class="small" style="flex:1">${esc(a.title)}</b><span class="tiny soft">${a.year}</span></summary><p class="small" style="white-space:pre-wrap;margin:10px 0 0;color:var(--text-2)">${esc(a.body)}</p></details>`).join('') || `<p class="small muted">${esc(tx('Nothing recorded yet. Start now so the next committee does not start from zero.', '还没有记录。现在开始，让下一届不用从零开始。'))}</p>`}</div></div>`;
    }
    if (T === 'handover') {
      if (!C.handover || C.handover.clubId !== c.id || C.handover.lang !== X().S.lang) { C.handover = await api('GET', '/api/campus/handover/' + c.id); C.handover.lang = X().S.lang; }
      const h = C.handover;
      body = `<div class="card pad"><div class="row between wrap"><h3 style="margin:0">${esc(h.title)}</h3><span class="row" style="gap:6px"><button class="btn sm" data-c="copy" data-target="hoText">${I('copy', 'sm')}${esc(tx('Copy', '复制'))}</button><button class="btn sm" data-c="download" data-target="hoText" data-name="${esc(h.title)}.md">${I('download', 'sm')}${esc(tx('Download .md', '下载 .md'))}</button></span></div>
        <p class="small muted">${esc(tx(`Compiled from ${h.counts.reports} reports, ${h.counts.lessons} lessons, ${h.counts.sponsors} sponsor notes and ${h.counts.vendors} vendors, plus open needs, offers and collaborations.`, `由 ${h.counts.reports} 份报告、${h.counts.lessons} 条教训、${h.counts.sponsors} 条赞助经验、${h.counts.vendors} 个供应商，以及当前的需求、资源和合作整理而成。`))}</p>
        <pre class="doc" id="hoText">${esc(h.body)}</pre></div>`;
    }
    return `
      <div class="cover short" style="margin-top:16px">${art(c.id + '-hub', c.color)}<span class="emo" style="width:60px;height:60px;font-size:30px">${esc(c.emoji)}</span><div class="ct"><div class="k">${esc(tx('Club Hub · organiser view', '社团后台 · 干部视角'))}</div><div class="h" style="font-size:26px">${esc(cname(c))}</div></div></div>
      <p class="tiny soft" style="margin:8px 0 0">${esc(tx('Switch club from your avatar menu (top right) to manage another one.', '可在右上角头像菜单中切换要管理的社团。'))}</p>
      ${tabs('hub', [['overview', tx('Analytics', '运营分析'), '', 'chart'], ['recruit', tx('Recruitment', '招新管理'), apps.filter((a) => ['applied', 'interview'].includes(a.status)).length, 'briefcase'], ['page', tx('Club page', '社团主页'), '', 'edit'], ['plan', tx('Plan events', '活动策划'), '', 'clipboard'], ['memory', tx('Club memory', '社团记忆'), D().archive.filter((a) => a.clubId === c.id).length, 'history'], ['handover', tx('Handover', '换届交接'), '', 'archive']], T)}${body}`;
  }
  function memoryCard(m) {
    return `<div class="quote"><div style="white-space:pre-wrap;line-height:1.6">${esc(m.answer)}</div>${m.sources.length ? `<div class="row wrap" style="gap:6px;margin-top:10px">${m.sources.map((s) => `<span class="pill info">[${s.n}] ${esc(s.title)} · ${s.year}</span>`).join('')}</div>` : ''}</div>`;
  }
  const resourceForm = () => `<div style="margin-top:6px"><div class="grid g2" style="gap:0 12px"><div><label class="f">${esc(tx('Offer or need', '提供或需求'))}</label><select class="input" id="rs_list"><option value="offers">${esc(tx('We can offer', '我们能提供'))}</option><option value="needs">${esc(tx('We need', '我们需要'))}</option></select></div>
      <div><label class="f">${esc(tx('Type', '类型'))}</label><select class="input" id="rs_type"><option value="equipment">${esc(tx('Equipment', '设备'))}</option><option value="venue">${esc(tx('Venue', '场地'))}</option><option value="people">${esc(tx('People / skills', '人力 / 技能'))}</option><option value="sponsor">${esc(tx('Sponsor contacts', '赞助资源'))}</option></select></div></div>
      <label class="f">${esc(tx('Title', '标题'))}</label><input class="input" id="rs_title" placeholder="${esc(tx('e.g. Lend our PA system and 2 mics', '例如：出借音响和 2 支话筒'))}">
      <label class="f">${esc(tx('Details', '详情'))}</label><input class="input" id="rs_detail">
      <button class="btn" style="margin-top:12px" data-c="post-resource">${I('plus', 'sm')}${esc(tx('Post', '发布'))}</button></div>`;

  /* ================================================================ */
  /* TALENT · NETWORK · WISHES (organiser side)                         */
  /* ================================================================ */
  const TALENT_EX = { en: ['2 photographers and an MC for Saturday', 'A designer for a poster by next week', 'Someone to edit a 2-minute video', 'A Python coder for a data project'], zh: ['周六需要 2 个摄影和 1 个主持', '下周前需要一个设计做海报', '需要人剪一个 2 分钟视频', '数据项目需要会 Python 的同学'] };
  function talentResult(r, compact) {
    if (!r.roles.length) return `<div class="card pad small muted">${esc(tx('Say which skills you need, e.g. photographer, MC, designer.', '请说明需要什么技能，比如摄影、主持、设计。'))}</div>`;
    return `<div class="grid" style="gap:12px">${r.need && r.need.date ? `<div class="small muted row">${I('calendar', 'sm')}${esc(fmt(r.need.date))}${r.need.start ? ' ' + esc(r.need.start) : ''}</div>` : ''}${r.roles.map((role) => `<div class="card pad"><div class="row between"><h3 style="margin:0">${esc(tagL(role.tag))} × ${role.count}</h3><span class="tiny muted">${esc(tx('top picks highlighted', '高亮为首选'))}</span></div>
      <div style="margin-top:8px">${role.candidates.slice(0, compact ? 3 : 6).map((c, i) => `<div class="cand ${i < role.count ? 'top' : ''}">${avatar(student(c.id), 34)}<div style="flex:1;min-width:0"><span class="nm">${esc(c.name)}</span> <span class="tiny muted">${esc(progL(c.programme))}</span>${reasons(c.reasons, compact ? 2 : 5)}</div><span class="score">${esc(c.score)}</span><button class="btn sm" data-c="invite" data-sid="${c.id}" data-tag="${role.tag}">${I('mail', 'sm')}${esc(tx('Invite', '邀请'))}</button></div>`).join('')}</div>
      ${role.clubs.length ? `<div class="small" style="margin-top:10px">${esc(tx('Or ask a club: ', '也可以找社团：'))}${role.clubs.map((x) => `<a href="#/club/${x.clubId}?tab=resources" style="color:var(--accent)"><b>${esc(x.name)}</b></a> — ${esc(x.offer)}`).join('; ')}</div>` : ''}</div>`).join('')}</div>`;
  }
  function pageTalent() {
    const c = myClub();
    const sent = (D().invites || []).filter((v) => v.from === c.id);
    return `
      ${ph(tx('Talent network', '人才网络'), tx(`Find helpers for ${cname(c)}. Only students who opted in to short-term help are ranked: by skill level, past work, organiser ratings and availability. Contact stays on the platform.`, `为「${cname(c)}」找帮手。只在愿意接短期任务的同学中，按技能等级、过往作品、组织者评分和时间排序，联系全程在平台内进行。`))}
      <div class="split"><div>
        <div class="card pad"><div class="row"><input class="input" id="needIn" placeholder="${esc((TALENT_EX[X().S.lang] || TALENT_EX.en)[0])}" value="${esc(C.talent ? C.talent.text : '')}"><button class="btn primary" data-c="talent">${I('search', 'sm')}${esc(tx('Search', '搜索'))}</button></div>
          <div class="chips" style="margin-top:10px">${(TALENT_EX[X().S.lang] || TALENT_EX.en).map((e) => `<button class="chip" data-c="talent-ex" data-text="${esc(e)}">${esc(e)}</button>`).join('')}</div></div>
        <div id="talentOut" style="margin-top:16px">${C.talent ? talentResult(C.talent.r) : ''}</div></div>
        <div class="card pad"><h3>${esc(tx('Invites sent', '已发邀请'))} · ${sent.length}</h3>${sent.map((v) => `<div class="block"><div class="row between"><span class="row" style="gap:8px">${avatar(student(v.to), 26)}<span class="small b">${esc((student(v.to) || {}).name || '')}</span></span>${stPill(v.status)}</div><div class="tiny muted" style="margin-top:4px">${esc(tagL(v.tag))} · ${esc(X().rel(v.at))}</div>${v.reply ? `<div class="quote small" style="margin-top:6px">${esc(v.reply)}</div>` : ''}</div>`).join('') || `<p class="small muted" style="margin:0">${esc(tx('No invites yet.', '还没有发出邀请。'))}</p>`}</div></div>`;
  }
  function resourceMatches(r) {
    const mc = club(r.clubId) || myClub();
    return `<div class="grid g2" style="gap:16px;align-items:start"><div class="card pad"><h3>${esc(tx(`${mc.short} needs → who can help`, `${mc.short} 的需求 → 谁能帮`))}</h3>
      ${r.forNeeds.map((n) => `<div class="block"><b class="small">${esc(n.need.title)}</b>${n.matches.length ? n.matches.map((m) => `<div class="row" style="align-items:flex-start;margin-top:8px"><span class="tile sm" style="background:${(club(m.clubId) || {}).color || '#4f46e5'}1f">${esc(m.emoji)}</span><div style="flex:1;min-width:0"><div class="small"><b>${esc(m.name)}</b>: ${esc(m.offer)} ${m.swap ? pill(tx('swap', '可互换'), 'violet', 'swap') : ''}</div>${reasons(m.reasons, 2)}</div><button class="btn sm" data-c="collab-open" data-to="${m.clubId}" data-offer="${m.offerId}" data-need="${n.need.id}" data-title="${esc(n.need.title + ' ⇄ ' + m.offer)}">${esc(tx('Propose', '发起'))}</button></div>`).join('') : `<div class="tiny muted" style="margin-top:4px">${esc(tx('No club offers this yet.', '暂时没有社团提供。'))}</div>`}</div>`).join('') || `<p class="small muted">—</p>`}</div>
      <div class="card pad"><h3>${esc(tx(`${mc.short} offers → who wants it`, `${mc.short} 能提供的 → 谁需要`))}</h3>${r.forOffers.map((o) => `<div class="block"><b class="small">${esc(o.offer.title)}</b>${o.wantedBy.map((w) => `<div class="small" style="margin-top:4px">→ <a href="#/club/${w.clubId}?tab=resources" style="color:var(--accent)">${esc(w.name)}</a>: ${esc(w.need)}</div>`).join('') || `<div class="tiny muted">—</div>`}</div>`).join('') || `<p class="small muted">—</p>`}</div></div>`;
  }
  async function pageNetwork() {
    const T = C.netTab; const my = D().persona.clubId;
    let body = '';
    if (T === 'resources') {
      const r = await api('GET', '/api/campus/resources/' + my);
      const all = D().clubs.flatMap((c) => [...c.offers.map((o) => ({ c, o, k: 'offer' })), ...c.needs.map((o) => ({ c, o, k: 'need' }))]);
      body = `${resourceMatches({ clubId: my, ...r })}
        <div class="split" style="margin-top:16px"><div class="card" style="overflow:hidden"><div class="pad-s" style="border-bottom:1px solid var(--line)"><b>${esc(tx('Campus resource board', '校园资源墙'))}</b> <span class="tiny muted">${all.length}</span></div><div style="max-height:460px;overflow:auto"><table class="t">${all.map(({ c, o, k }) => `<tr><td style="width:36px">${tile(c, 'sm')}</td><td><div class="small b">${esc(o.title)}</div><div class="tiny muted">${esc(cname(c))}</div></td><td>${pill(k === 'offer' ? tx('offers', '提供') : tx('needs', '需要'), k === 'offer' ? 'ok' : 'warn')}</td><td class="tiny muted">${esc(o.type)}</td></tr>`).join('')}</table></div></div>
          <div class="card pad"><h3>${esc(tx(`Post for ${cname(myClub())}`, `为「${cname(myClub())}」发布`))}</h3>${resourceForm()}</div></div>`;
    }
    if (T === 'collabs') {
      body = `<div class="card" style="overflow:hidden"><div class="pad-s row between" style="border-bottom:1px solid var(--line)"><b>${esc(tx('Cross-club collaborations', '跨社团合作'))}</b><button class="btn sm primary" data-c="collab-new">${I('plus', 'sm')}${esc(tx('Propose a collaboration', '发起合作'))}</button></div>
        ${D().collabs.map((x) => { const a = club(x.from), b = club(x.to); const canAnswer = (x.to === my || (!x.to && x.from !== my)) && ['proposed', 'open'].includes(x.status); const canFinish = (x.to === my || x.from === my) && ['accepted', 'agreed'].includes(x.status); return `<div class="pad-s row wrap" style="border-bottom:1px solid var(--line-2);gap:12px"><span class="row" style="gap:6px">${tile(a, 'sm')}${I('arrow-r', 'sm')}${b ? tile(b, 'sm') : `<span class="tile sm" style="background:var(--warn-soft);color:var(--warn)">${I('megaphone', 'sm')}</span>`}</span>
          <div style="flex:1;min-width:200px"><div class="small b">${esc(x.title)}</div><div class="tiny muted">${esc(a.short)} → ${esc(b ? b.short : tx('open call to all clubs', '向所有社团公开征集'))} · ${esc(x.date)}</div></div>
          ${stPill(x.status)}${canAnswer ? `<button class="btn sm primary" data-c="collab-set" data-id="${x.id}" data-v="accepted">${esc(tx('Accept', '接受'))}</button><button class="btn sm" data-c="collab-set" data-id="${x.id}" data-v="declined">${esc(tx('Decline', '拒绝'))}</button>` : ''}${canFinish ? `<button class="btn sm" data-c="collab-set" data-id="${x.id}" data-v="done">${esc(tx('Mark done', '标记完成'))}</button>` : ''}</div>`; }).join('')}</div>`;
    }
    return `${ph(tx('Resources and collaborations', '资源与合作'), tx('The inter-club network: match what your club needs with what others offer, swap equipment and venues, and run joint events.', '社团之间的资源网络：把你们的需求和其他社团能提供的匹配起来，交换设备和场地，联合办活动。'))}
      ${tabs('net', [['resources', tx('Resource matching', '资源匹配'), '', 'swap'], ['collabs', tx('Collaborations', '合作'), D().collabs.filter((x) => x.to === D().persona.clubId && x.status === 'proposed').length, 'merge']], T)}${body}`;
  }
  function wishClusters(cl, actions = true) {
    const max = Math.max(...cl.map((c) => c.count), 1); const sid = D().persona.studentId;
    return `<div class="grid" style="gap:12px">${cl.map((c) => `<div class="card pad"><div class="row between"><b>${esc(c.tag ? tagL(c.tag) : c.samples[0])}</b><span class="row" style="gap:6px">${c.strong ? pill(tx('Strong demand', '强需求'), 'violet') : ''}<span class="pill">${c.count} ${esc(tx('students', '人'))}</span></span></div>
      <div class="meter" style="margin:10px 0"><span style="width:${(c.count / max) * 100}%"></span></div>
      <div class="small muted">${c.samples.slice(0, 3).map((s) => '“' + esc(s) + '”').join(' · ')}</div>
      ${c.responders.length ? `<div class="small" style="margin-top:8px">${esc(tx('Could respond: ', '可以回应：'))}${c.responders.map((r) => `<a href="#/club/${r.clubId}" style="color:var(--accent)">${esc(r.name)}</a>`).join(', ')}</div>` : ''}
      ${c.related.length ? `<div class="small" style="margin-top:4px">${esc(tx('Already on: ', '已有活动：'))}${c.related.map((e) => `<a href="#/ev/${e.id}" style="color:var(--accent)">${esc(e.title)}</a>`).join(', ')}</div>` : ''}
      ${actions ? `<div class="row wrap" style="margin-top:12px">${c.people.includes(sid) ? pill(tx('You asked for this', '你也想要'), 'ok', 'check') : `<button class="btn sm" data-c="wish-plus" data-key="${esc(c.key)}">${I('arrow-up', 'sm')}${esc(tx('Me too', '我也想要'))}</button>`}<div class="spacer"></div><button class="btn sm primary" data-c="wish-respond" data-key="${esc(c.key)}">${I('megaphone', 'sm')}${esc(tx(`Respond as ${myClub().short}`, `以 ${myClub().short} 回应`))}</button><button class="btn sm" data-c="wish-project" data-key="${esc(c.key)}">${I('rocket', 'sm')}${esc(tx('Start a student project', '发起学生项目'))}</button></div>` : ''}</div>`).join('')}</div>`;
  }
  async function pageWishes() {
    const cl = C.wishes || (C.wishes = (await api('GET', '/api/campus/wishes')).clusters);
    return `${ph(tx('Wish board', '需求墙'), tx('Reverse demand discovery: students say what they wish existed, wishes are grouped automatically, and clubs that could run it are suggested.', '反向需求发现：同学说出希望有的活动，系统自动归类，并推荐能承办的社团。'))}
      <div class="card pad"><div class="row"><input class="input" id="wishIn" placeholder="${esc(tx('I wish there was… e.g. a beginner Excel modelling workshop', '我希望学校有……例如：零基础 Excel 建模工作坊'))}"><button class="btn primary" data-c="wish">${esc(tx('Post wish', '发布'))}</button></div>
        <p class="help">${esc(tx('Posted as you, shown anonymously in the samples. When enough students want the same thing it is marked as strong demand.', '以你的身份发布，展示时匿名。当足够多同学想要同一件事，会标记为强需求。'))}</p></div>
      <div style="margin-top:16px">${wishClusters(cl)}</div>`;
  }

  /* ================================================================ */
  /* modals                                                            */
  /* ================================================================ */
  function modal(html, wide) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog">${html}</div>`;
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) bg.remove(); });
    document.body.appendChild(bg); return bg;
  }
  const closeModal = () => { const m = $('.modal-bg'); if (m) m.remove(); };
  function inviteModal(sid, tag) {
    const s = student(sid); const c = myClub();
    const when = C.talent && C.talent.r.need.date ? `${C.talent.r.need.date}${C.talent.r.need.start ? ' ' + C.talent.r.need.start : ''}` : tx('(date TBC)', '（日期待定）');
    const msg = zh() ? `你好 ${s.name}！我们是${cname(c)}，${when} 需要${tagL(tag)}方面的帮手。在平台上看到你的经历，觉得很合适。大概 2–3 小时，提供证书和署名。有兴趣的话在平台上回复就好。` : `Hi ${s.name}! ${c.name} needs help with ${tagL(tag).toLowerCase()} on ${when}. Your experience on the platform looks like a great fit. About 2–3 hours, with a certificate and credit. Interested? Just reply on the platform.`;
    modal(`<h2>${esc(tx('Invite', '邀请'))} ${esc(s.name)}</h2><p class="small muted">${esc(tx('Sent to their platform inbox. Edit before sending.', '发送到对方的平台收件箱，发送前可修改。'))}</p><textarea class="input" id="invText" rows="6">${esc(msg)}</textarea><div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="invite-send" data-sid="${sid}" data-tag="${tag}">${I('send', 'sm')}${esc(tx('Send invite', '发送邀请'))}</button></div>`);
  }
  function collabModal(el) {
    const to = el.dataset.to ? club(el.dataset.to) : null; const my = D().persona.clubId;
    modal(`<h2>${esc(tx('Propose a collaboration', '发起合作'))}</h2><p class="small muted">${esc(tx('From ', '发起方：'))}${esc(cname(myClub()))}</p>
      ${to ? '' : `<label class="f">${esc(tx('To club', '合作社团'))}</label><select class="input" id="cbTo">${D().clubs.filter((x) => x.id !== my).map((x) => `<option value="${x.id}">${esc(cname(x))}</option>`).join('')}</select>`}
      <label class="f">${esc(tx('Proposal', '合作内容'))}</label><textarea class="input" id="cbText" rows="4">${esc(el.dataset.title || (to ? tx(`Joint event or resource swap with ${to.name}`, `与${cname(to)}联合办活动或资源互换`) : ''))}</textarea>
      <div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="collab-send" data-to="${to ? to.id : ''}" data-offer="${esc(el.dataset.offer || '')}" data-need="${esc(el.dataset.need || '')}">${I('send', 'sm')}${esc(tx('Send proposal', '发送'))}</button></div>`);
  }
  function applyModal(kind, attrs, title) {
    modal(`<h2>${esc(title)}</h2><p class="small muted">${esc(tx('Add a short note for the organiser (optional). Do not include phone numbers or emails; they reply on the platform.', '给组织者留一句话（可选）。请勿填写电话或邮箱，对方会在平台上回复。'))}</p>
      <textarea class="input" id="apNote" rows="3" maxlength="300" placeholder="${esc(tx('e.g. I shot the futsal final and can share my portfolio.', '例如：我拍过 futsal 决赛，可以分享作品集。'))}"></textarea>
      <div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="${kind}" ${attrs}>${I('send', 'sm')}${esc(tx('Submit', '提交'))}</button></div>`);
  }
  async function reportModal(id) {
    const r = await api('GET', `/api/campus/events/${id}/report`);
    modal(`<h2>${esc(tx('Event report for the archive', '存档用的活动报告'))}</h2><p class="small muted">${esc(tx('Drafted from registrations, ratings and anonymous feedback. Edit it, then save it to your club memory.', '根据报名、评分和匿名反馈起草。修改后存入社团记忆。'))}</p>
      <div class="row wrap" style="gap:6px;margin:8px 0">${pill(tx('registered ', '报名 ') + r.stats.registered)}${r.stats.fill !== null ? pill(tx('fill ', '上座率 ') + r.stats.fill + '%') : ''}${r.stats.avg !== null ? pill('★ ' + r.stats.avg) : ''}${pill(r.stats.reviews + tx(' reviews', ' 条评价'))}</div>
      <label class="f">${esc(tx('Title', '标题'))}</label><input class="input" id="rp_title" value="${esc(r.title)}">
      <label class="f">${esc(tx('Report', '报告'))}</label><textarea class="input" id="rp_body" rows="12" style="font-family:var(--mono);font-size:12.5px">${esc(r.body)}</textarea>
      <div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="report-save" data-id="${id}" data-club="${esc(r.clubId || '')}">${I('archive', 'sm')}${esc(tx('Save to club memory', '存入社团记忆'))}</button></div>`, true);
  }
  function statusModal(id, v) {
    const soon = (n) => { const d = new Date(today() + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const NEXT = { interview: tx(`Interview on ${soon(3)} 18:00 at the club room`, `${soon(3)} 18:00 在社团活动室面试`), offer: tx('Welcome! First team meeting next week, details to follow.', '欢迎加入！下周第一次部门会议，细节稍后通知。'), rejected: tx('Thank you for applying. We hope to see you at our events and next intake.', '感谢申请，欢迎来参加我们的活动和下次招新。') };
    const L = { interview: tx('Invite to interview', '邀请面试'), offer: tx('Make an offer', '发出录取'), rejected: tx('Decline politely', '礼貌婉拒') };
    modal(`<h2>${esc(L[v])}</h2><p class="small muted">${esc(tx('The applicant gets a notification with this note.', '申请者会收到带这条说明的通知。'))}</p><label class="f">${esc(tx('Next step / note', '下一步 / 说明'))}</label><textarea class="input" id="apNext" rows="3">${esc(NEXT[v])}</textarea>
      <div class="acts"><button class="btn ghost" data-c="close">${esc(tx('Cancel', '取消'))}</button><button class="btn primary" data-c="ap-send" data-id="${id}" data-v="${v}">${esc(tx('Send', '发送'))}</button></div>`);
  }
  function icsFor(e) {
    const dt = (d, t) => d.replace(/-/g, '') + 'T' + (t || '00:00').replace(':', '') + '00';
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClubPilot Campus//EN', 'BEGIN:VEVENT', `UID:${e.id}@clubpilot.demo`, `DTSTART:${dt(e.date, e.start)}`, `DTEND:${dt(e.date, e.end || e.start)}`, `SUMMARY:${e.title}`, `LOCATION:${e.venue}`, `DESCRIPTION:${(e.description || '').replace(/\n/g, ' ')}`, 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' })); a.download = e.title.replace(/[^\w]+/g, '_') + '.ics'; a.click();
  }

  /* ================================================================ */
  /* actions                                                           */
  /* ================================================================ */
  const after2 = async (msg, opts = {}) => { await load(true); if (opts.inv !== false) invalidate(); if (opts.confetti) X().confetti(); await rerender(); loadNotif(); if (msg) toast(msg); };
  document.addEventListener('change', async (e) => {
    const el = e.target.closest('[data-c-change]'); if (!el) return;
    try {
      const k = el.dataset.cChange;
      if (k === 'persona-student' || k === 'persona-club') {
        await api('POST', '/api/campus/persona', k === 'persona-student' ? { studentId: el.value } : { clubId: el.value });
        invalidate(); C.cv = null; C.talent = null; C.memory = null; C.handover = null; C.pjSuggest = null;
        await load(true); renderWho(); await X().route();
      }
      if (k === 'cmp') { C.compare = el.checked ? [...new Set([...C.compare, el.value])].slice(-4) : C.compare.filter((x) => x !== el.value); rerender(); }
      if (k === 'pf-add' && el.value) { readPf(); C.pf.skills.push({ tag: el.value, level: 2 }); paintPf(); }
    } catch (err) { X().fail(err); }
  });

  document.addEventListener('click', async (e) => {
    if (e.target === document.body && document.body.classList.contains('side-open')) { document.body.classList.remove('side-open'); return; }
    if ($('#npop') && !e.target.closest('#npop') && !e.target.closest('[data-c="notif"]')) closePop();
    if (!e.target.closest('.dd')) document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
    if (document.body.classList.contains('side-open') && !e.target.closest('.tn-links') && !e.target.closest('[data-c="menu"]')) document.body.classList.remove('side-open');
    const card = e.target.closest('[data-href]');
    if (card && !e.target.closest('a, button, input, label, select, textarea')) { location.hash = card.dataset.href; return; }
    const el = e.target.closest('[data-c]'); if (!el) return;
    const a = el.dataset.c;
    const val = (id) => { const x = document.getElementById(id); return x ? x.value.trim() : ''; };
    const busy = () => { el.disabled = true; el.dataset.html = el.innerHTML; el.innerHTML = thinking(); };
    try {
      switch (a) {
        /* shell */
        case 'menu': document.body.classList.toggle('side-open'); break;
        case 'dd': { const d = document.getElementById(el.dataset.v); const was = d.classList.contains('open'); document.querySelectorAll('.dd.open').forEach((x) => x.classList.remove('open')); if (!was) d.classList.add('open'); closePop(); break; }
        case 'palette': openPalette(); break;
        case 'pal-go': palGo(Number(el.dataset.ix)); break;
        case 'cpanel': if ($('#cpanel').classList.contains('open')) closePanel(); else openPanel(); break;
        case 'cpanel-close': closePanel(); break;
        case 'chat-clear': C.chat = []; paintChat(); paintPanel(); break;
        case 'notif': openNotif(); break;
        case 'nread-all': await api('POST', '/api/campus/notifications/read', {}); closePop(); await loadNotif(); if (navKey(location.hash.slice(1)) === 'me') rerender(); break;
        case 'nopen': { await api('POST', '/api/campus/notifications/read', { ids: [el.dataset.id] }); closePop(); if (el.dataset.link) { if (location.hash === el.dataset.link) rerender(); else location.hash = el.dataset.link; } loadNotif(); break; }
        case 'close': closeModal(); break;
        case 'tab': { const map = { club: 'clubTab', me: 'meTab', hub: 'hubTab', net: 'netTab' }; C[map[el.dataset.k]] = el.dataset.v; if (location.hash.includes('?')) history.replaceState(null, '', location.hash.split('?')[0]); rerender(); break; }
        /* concierge */
        case 'example': { const t = $('#cpanel').classList.contains('open') ? $('#cIn') : $('#askIn'); if (t) t.value = el.dataset.text; ask(el.dataset.text); break; }
        case 'ask': ask(); break;
        case 'extract-open': C.extract = JSON.parse(el.dataset.json); C.extract.text = C.extract.text || ''; closePanel(); location.hash = '#/add'; break;
        /* profile */
        case 'profile-edit': profileModal('edit'); break;
        case 'profile-new': profileModal('new'); break;
        case 'pf-tog': { readPf(); const list = C.pf[el.dataset.k]; const t = el.dataset.t; C.pf[el.dataset.k] = list.includes(t) ? list.filter((x) => x !== t) : [...list, t]; paintPf(); break; }
        case 'pf-level': readPf(); C.pf.skills.find((x) => x.tag === el.dataset.t).level = Number(el.dataset.n); paintPf(); break;
        case 'pf-rm': readPf(); C.pf.skills = C.pf.skills.filter((x) => x.tag !== el.dataset.t); paintPf(); break;
        case 'pf-save': {
          readPf(); const p = C.pf;
          if (!p.name.trim()) { toast(tx('Add a display name', '请填写显示名')); break; }
          const body = { name: p.name, bio: p.bio, programme: p.programme, year: p.year, skills: p.skills, goals: p.goals, interests: p.interests, availability: p.availability, openToShortTerm: p.openToShortTerm };
          busy(); await api(p.mode === 'new' ? 'POST' : 'PATCH', p.mode === 'new' ? '/api/campus/students' : '/api/campus/me', body);
          closeModal(); invalidate(); C.cv = null; await load(true); renderWho();
          if (p.mode === 'new') { X().confetti(); location.hash = '#/'; await X().route(); toast(tx('Welcome! Your matches are ready.', '欢迎！你的推荐已准备好。')); } else { await rerender(); loadNotif(); toast(tx('Profile saved. Matches updated.', '资料已保存，推荐已更新。')); }
          break;
        }
        /* events */
        case 'evcat': C.evCat = el.dataset.v; rerender(); break;
        case 'evflag': C.evFlag = C.evFlag === el.dataset.v ? '' : el.dataset.v; rerender(); break;
        case 'evview': C.evView = el.dataset.v; rerender(); break;
        case 'cal': C.calOffset = Number(el.dataset.v) === 0 ? 0 : C.calOffset + Number(el.dataset.v); rerender(); break;
        case 'register': { e.preventDefault(); const r = await api('POST', `/api/campus/events/${el.dataset.id}/register`, {}); await after2(r.mine ? tx('Registered. A reminder is set for the day before.', '报名成功！已设置前一天提醒。') : tx('Registration cancelled', '已取消报名'), { confetti: r.mine }); break; }
        case 'interest': await api('POST', `/api/campus/events/${el.dataset.id}/interest`, {}); await after2(); break;
        case 'ics': icsFor(byId(D().events, el.dataset.id)); break;
        case 'star': C.star = Number(el.dataset.n); document.querySelectorAll('[data-c="star"]').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) <= C.star)); break;
        case 'evreview': { if (!C.star) { toast(tx('Pick a rating first', '先选择评分')); break; } await api('POST', `/api/campus/events/${el.dataset.id}/review`, { rating: C.star, text: val('revText') }); C.star = 0; await after2(tx('Thanks for the review!', '感谢评价！'), { inv: false }); break; }
        case 'report': await reportModal(el.dataset.id); break;
        case 'report-save': await api('POST', '/api/campus/archive', { clubId: el.dataset.club || D().persona.clubId, kind: 'event_report', title: val('rp_title'), body: $('#rp_body').value, eventId: el.dataset.id }); closeModal(); C.handover = null; await after2(tx('Saved to club memory. The next committee can search it.', '已存入社团记忆，下一届可以检索到。'), { inv: false }); break;
        case 'sample-poster': $('#posterText').value = SAMPLE_POSTER; break;
        case 'extract': {
          busy(); const text = val('posterText');
          const r = await api('POST', '/api/campus/extract', text ? { text } : { imageDataUrl: C.posterImage && C.posterImage.url });
          C.extract = r.needText ? { text: '', note: r.note, draft: null, missing: [], duplicates: [] } : r;
          rerender(); break;
        }
        case 'publish': {
          const draft = { title: val('x_title'), clubId: val('x_club'), category: val('x_cat'), date: val('x_date'), start: val('x_start'), end: val('x_end'), venue: val('x_venue'), capacity: val('x_cap'), deadline: val('x_dl'), fee: val('x_fee'), link: val('x_link'), tags: C.extract.draft.tags, description: C.extract.draft.description };
          const ev = await api('POST', '/api/campus/events', { draft, sourceType: val('x_src'), posterText: C.extract.text, imageName: C.posterImage && C.posterImage.name });
          C.extract = null; C.posterImage = null; await load(true); invalidate(); X().confetti(); location.hash = '#/ev/' + ev.id; break;
        }
        /* clubs */
        case 'clubq': C.clubQ = val('clubQ'); rerender(); break;
        case 'clubcat': C.clubCat = el.dataset.v; rerender(); break;
        case 'clubfollow': C.clubFollow = !C.clubFollow; rerender(); break;
        case 'cmp-clear': C.compare = []; C.compareOut = null; rerender(); break;
        case 'cmp-run': C.compareOut = await api('POST', '/api/campus/compare', { ids: C.compare }); await rerender(); setTimeout(() => { const o = $('#cmpOut'); if (o) o.scrollIntoView({ behavior: 'smooth' }); }, 50); break;
        case 'nc-emo': case 'nc-col': { const f = ncSync(); if (a === 'nc-emo') f.emoji = el.dataset.v; else f.color = el.dataset.v; el.parentElement.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); el.classList.add('on'); $('#ncPrev').innerHTML = ncPreview(); break; }
        case 'nc-tag': { const f = ncSync(); const t = el.dataset.v; if (f.tags.includes(t)) f.tags = f.tags.filter((x) => x !== t); else if (f.tags.length < 5) f.tags.push(t); else { toast(tx('Up to 5 interests', '最多选 5 个标签')); break; } el.classList.toggle('on', f.tags.includes(t)); $('#ncPrev').innerHTML = ncPreview(); break; }
        case 'nc-create': { const f = ncSync(); busy(); const r = await api('POST', '/api/campus/clubs', { name: f.name, short: f.short, emoji: f.emoji, color: f.color, category: f.category, tags: f.tags, intro: f.intro, hoursPerWeek: f.hours, fee: f.fee, recruiting: f.recruiting }); C.nc = null; C.clubTab = 'news'; C.lastClub = r.id; await load(true); invalidate(); location.hash = '#/club/' + r.id; X().confetti(); toast(tx('Club created. You are its president.', '社团已创建，你是社长。')); break; }
        case 'an-post': { busy(); const r = await api('POST', `/api/campus/clubs/${el.dataset.id}/announcements`, { title: val('an_title'), body: val('an_body'), audience: val('an_aud'), pinned: !!($('#an_pin') && $('#an_pin').checked), notify: $('#an_notify').checked }); await after2(r.notified ? tx(`Posted. ${r.notified} people were notified.`, `已发布，已通知 ${r.notified} 人。`) : tx('Announcement posted', '公告已发布'), { inv: false }); break; }
        case 'an-pin': await api('PATCH', `/api/campus/clubs/${el.dataset.id}/announcements/${el.dataset.v}`, { pinned: !!el.dataset.p }); await after2(el.dataset.p ? tx('Pinned to top', '已置顶') : tx('Unpinned', '已取消置顶'), { inv: false }); break;
        case 'an-del': if (!confirm(tx('Delete this announcement?', '删除这条公告？'))) break; await api('DELETE', `/api/campus/clubs/${el.dataset.id}/announcements/${el.dataset.v}`); await after2(tx('Announcement deleted', '公告已删除'), { inv: false }); break;
        case 'mem-post': await api('POST', `/api/campus/clubs/${el.dataset.id}/members/${el.dataset.v}/post`, { canPost: !!el.dataset.p }); await after2(el.dataset.p ? tx('Posting allowed', '已允许发布公告') : tx('Posting removed', '已取消发布权'), { inv: false }); break;
        case 'club-join': busy(); await api('POST', `/api/campus/clubs/${el.dataset.id}/join`, {}); await after2(tx('Welcome to the club!', '欢迎加入社团！'), { confetti: true }); break;
        case 'club-leave': if (!confirm(tx('Leave this club?', '确定退出这个社团？'))) break; await api('POST', `/api/campus/clubs/${el.dataset.id}/leave`, {}); await after2(tx('You left the club', '已退出社团')); break;
        case 'follow': { const r = await api('POST', `/api/campus/clubs/${el.dataset.id}/follow`, {}); await after2(r.follows.includes(el.dataset.id) ? tx('Following. Their new events will show up in your feed.', '已关注，他们的新活动会出现在你的推荐里。') : tx('Unfollowed', '已取消关注')); break; }
        case 'apply': applyModal('apply-send', `data-club="${el.dataset.club}" data-role="${el.dataset.role}"`, tx('Apply for ', '申请：') + (club(el.dataset.club).recruitment.roles.find((r) => r.id === el.dataset.role) || {}).title); break;
        case 'apply-send': await api('POST', '/api/campus/apply', { clubId: el.dataset.club, roleId: el.dataset.role, note: val('apNote') }); closeModal(); await after2(tx('Application sent. Track it under Me → Applications.', '已申请。可在「我的 → 申请进度」跟踪。'), { confetti: true }); break;
        case 'iv-share': await api('POST', `/api/campus/clubs/${el.dataset.id}/interview`, { dept: val('iv_dept'), questions: $('#iv_q').value, tips: val('iv_tips') }); await after2(tx('Shared anonymously. Thank you!', '已匿名分享，谢谢！'), { inv: false }); break;
        case 'clubreview': await api('POST', `/api/campus/clubs/${el.dataset.id}/review`, { dept: val('rv_dept'), rating: val('rv_rating'), workload: val('rv_work'), text: val('rv_text') }); await after2(tx('Posted anonymously', '已匿名发布'), { inv: false }); break;
        case 'clubqa': busy(); await api('POST', `/api/campus/clubs/${el.dataset.id}/qa`, { q: val('qa_q') }); await after2('', { inv: false }); break;
        case 'clubqa-ans': await api('POST', `/api/campus/clubs/${el.dataset.id}/qa/${el.dataset.n}/answer`, { a: val('qa_a' + el.dataset.n) }); await after2('', { inv: false }); break;
        /* opportunities + projects */
        case 'oppkind': C.oppKind = el.dataset.v; rerender(); break;
        case 'oppsaved': C.oppSaved = !C.oppSaved; rerender(); break;
        case 'saveopp': await api('POST', `/api/campus/opps/${el.dataset.id}/save`, {}); await after2('', { inv: false }); break;
        case 'opp-apply': applyModal('opp-apply-send', `data-id="${el.dataset.id}"`, tx('Sign up: ', '报名：') + byId(D().opportunities, el.dataset.id).title); break;
        case 'opp-apply-send': await api('POST', `/api/campus/opps/${el.dataset.id}/apply`, { note: val('apNote') }); closeModal(); await after2(tx('Signed up. Track it under Me → Applications.', '已报名。可在「我的 → 申请进度」跟踪。'), { confetti: true }); break;
        case 'opp-team': { busy(); const r = await api('POST', `/api/campus/opps/${el.dataset.id}/team`, {}); C.pjSuggest = r.suggestions ? { id: r.project.id, roles: r.suggestions.map((x) => ({ role: x.role, people: x.people })) } : null; await load(true); invalidate(); location.hash = '#/projects?p=' + r.project.id; toast(r.existing ? tx('You already have a team for this.', '你已经为它组过队了。') : tx('Team created. Invite the suggested teammates.', '队伍已创建，可以邀请推荐的队友。')); break; }
        case 'pjfilter': C.pjFilter = el.dataset.v; rerender(); break;
        case 'pj-new': projectModal(); break;
        case 'newproject': {
          busy();
          const r = await api('POST', '/api/campus/projects', { title: val('pj_title'), description: val('pj_desc'), needs: val('pj_roles').split(/[,，、]/).map((x) => x.trim()).filter(Boolean) });
          closeModal(); C.pjSuggest = { id: r.project.id, roles: r.suggestions.map((x) => ({ role: x.role, people: x.people })) }; C.pjFilter = 'all';
          await load(true); invalidate(); location.hash = '#/projects?p=' + r.project.id; break;
        }
        case 'pj-suggest': {
          busy(); const p = byId(D().projects, el.dataset.id);
          const roles = await Promise.all(p.needs.filter((n) => !n.filled).map(async (n) => { const r = await api('POST', '/api/campus/talent', { need: n.role }); const people = r.roles.flatMap((x) => x.candidates).filter((c) => !p.members.includes(c.id)).slice(0, 3); return { role: n.role, people }; }));
          C.pjSuggest = { id: p.id, roles }; rerender(); break;
        }
        case 'pj-invite': await api('POST', `/api/campus/projects/${el.dataset.id}/invite`, { studentId: el.dataset.sid }); el.disabled = true; el.innerHTML = I('check', 'sm') + esc(tx('Invited', '已邀请')); toast(tx('Invite sent to their inbox', '已发送到对方收件箱')); break;
        case 'join': await api('POST', `/api/campus/projects/${el.dataset.id}/join`, { need: el.dataset.n }); await after2(tx('You joined the team', '已加入队伍'), { confetti: true }); break;
        /* me */
        case 'inv-set': await api('PATCH', '/api/campus/invites/' + el.dataset.id, { status: el.dataset.v, reply: val('invr_' + el.dataset.id) }); await after2(el.dataset.v === 'accepted' ? tx('Accepted. It was added to your experience record.', '已接受，并记入你的经历档案。') : tx('Declined politely', '已婉拒'), { confetti: el.dataset.v === 'accepted' }); break;
        case 'app-student': await api('PATCH', '/api/campus/applications/' + el.dataset.id, { status: el.dataset.v, by: 'student' }); await after2(el.dataset.v === 'accepted' ? tx('Welcome to the club!', '欢迎加入社团！') : tx('Application withdrawn', '已撤回申请'), { confetti: el.dataset.v === 'accepted' }); break;
        case 'addexp': await api('POST', '/api/campus/me/experience', { type: val('xp_type'), hours: val('xp_hours'), title: val('xp_title'), outcome: val('xp_out') }); C.cv = null; await after2(tx('Added to your record', '已加入档案'), { inv: false }); break;
        case 'cv': case 'cv-ai': busy(); C.cv = await api('POST', '/api/campus/cv', { polish: a === 'cv-ai', target: val('cvTarget') }); rerender(); break;
        case 'copy': await navigator.clipboard.writeText(document.getElementById(el.dataset.target).textContent); toast(tx('Copied', '已复制')); break;
        case 'download': { const txt = document.getElementById(el.dataset.target).textContent; const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([txt], { type: 'text/markdown;charset=utf-8' })); l.download = el.dataset.name.replace(/[\\/:*?"<>|]/g, '_'); l.click(); break; }
        /* hub */
        case 'ap-set': statusModal(el.dataset.id, el.dataset.v); break;
        case 'ap-send': await api('PATCH', '/api/campus/applications/' + el.dataset.id, { status: el.dataset.v, next: val('apNext'), by: 'club' }); closeModal(); await after2(tx('Applicant notified', '已通知申请者'), { inv: false }); break;
        case 'rec-save': await api('PATCH', '/api/campus/clubs/' + D().persona.clubId, { recruitment: { open: $('#rc_open').checked, from: val('rc_from'), to: val('rc_to'), process: val('rc_proc') } }); await after2(tx('Recruitment settings saved', '招新设置已保存')); break;
        case 'club-save': await api('PATCH', '/api/campus/clubs/' + D().persona.clubId, { intro: val('cp_intro'), commitment: { hoursPerWeek: val('cp_hours'), fee: val('cp_fee'), peak: val('cp_peak') } }); await after2(tx('Club page saved', '社团主页已保存')); break;
        case 'role-add': await api('POST', `/api/campus/clubs/${D().persona.clubId}/roles`, { title: val('rl_title'), dept: val('rl_dept'), requirements: val('rl_req'), commitment: val('rl_com') }); await after2(tx('Role added', '职位已添加')); break;
        case 'role-del': await api('DELETE', `/api/campus/clubs/${D().persona.clubId}/roles/${el.dataset.rid}`); await after2(tx('Role removed', '职位已删除')); break;
        case 'offer-del': await api('DELETE', `/api/campus/clubs/${D().persona.clubId}/offers/${el.dataset.oid}`); await after2(tx('Removed', '已删除')); break;
        case 'post-resource': await api('POST', `/api/campus/clubs/${D().persona.clubId}/offers`, { list: val('rs_list'), type: val('rs_type'), title: val('rs_title'), detail: val('rs_detail') }); await after2(tx('Posted to the resource board', '已发布到资源墙')); break;
        case 'memask': { const q = val('memQ'); if (!q) break; busy(); C.memory = await api('POST', '/api/campus/memory/ask', { question: q, clubId: $('#memAll').checked ? null : D().persona.clubId }); el.disabled = false; el.innerHTML = el.dataset.html; $('#memOut').innerHTML = memoryCard(C.memory); break; }
        case 'archive-add': await api('POST', '/api/campus/archive', { clubId: D().persona.clubId, kind: val('ar_kind'), title: val('ar_title'), body: val('ar_body') }); C.handover = null; await after2(tx('Saved for the next committee', '已为下一届保存'), { inv: false }); break;
        case 'publish-planned': {
          e.preventDefault();
          const ev = (X().S.state.events || []).find((x) => x.id === el.dataset.id);
          const venues = (X().S.state.rules && X().S.state.rules.venues) || [];
          const venue = (venues.find((v) => v.id === ev.venueId) || {}).name || 'TBC';
          const r = await api('POST', '/api/campus/events', { draft: { title: ev.title, clubId: D().persona.clubId, category: 'workshop', date: ev.date, start: ev.startTime, end: ev.endTime, venue, capacity: ev.attendees, deadline: null, fee: 0 }, sourceType: 'official' });
          await load(true); invalidate(); X().confetti(); location.hash = '#/ev/' + r.id; break;
        }
        /* talent, network, wishes */
        case 'talent-ex': $('#needIn').value = el.dataset.text; // fall through
        case 'talent': { const text = val('needIn'); if (!text) break; const r = await api('POST', '/api/campus/talent', { need: text }); C.talent = { text, r }; $('#talentOut').innerHTML = talentResult(r); break; }
        case 'invite': inviteModal(el.dataset.sid, el.dataset.tag); break;
        case 'invite-send': await api('POST', '/api/campus/invite', { studentId: el.dataset.sid, tag: el.dataset.tag, text: val('invText'), need: C.talent ? C.talent.text : '' }); closeModal(); await after2(tx('Invite sent to their platform inbox', '已发送到对方的平台收件箱'), { inv: false }); break;
        case 'collab-open': collabModal(el); break;
        case 'collab-new': collabModal({ dataset: {} }); break;
        case 'collab-send': await api('POST', '/api/campus/collabs', { to: el.dataset.to || val('cbTo'), title: val('cbText'), offerId: el.dataset.offer, needId: el.dataset.need }); closeModal(); C.netTab = 'collabs'; await load(true); toast(tx('Proposal sent', '合作提议已发送')); location.hash = '#/network?tab=collabs'; break;
        case 'collab-set': await api('PATCH', '/api/campus/collabs/' + el.dataset.id, { status: el.dataset.v }); await after2('', { inv: false, confetti: el.dataset.v === 'accepted' }); break;
        case 'wish': { const r = await api('POST', '/api/campus/wishes', { text: val('wishIn') }); await load(true); C.wishes = r.clusters; await rerender(); toast(tx('Wish posted', '已发布')); break; }
        case 'wish-plus': { const r = await api('POST', `/api/campus/wishes/${encodeURIComponent(el.dataset.key)}/plus`, {}); await load(true); C.wishes = r.clusters; await rerender(); toast(tx('Added your vote', '已 +1')); break; }
        case 'wish-respond': { const r = await api('POST', '/api/campus/wishes/respond', { key: el.dataset.key }); await load(true); invalidate(); X().confetti(); toast(tx(`Proposed event created; ${r.notified} students who asked were notified.`, `已创建提议活动，并通知了 ${r.notified} 位提出需求的同学。`)); location.hash = '#/ev/' + r.event.id; break; }
        case 'wish-project': { const r = await api('POST', '/api/campus/wishes/respond', { key: el.dataset.key, as: 'project' }); await load(true); invalidate(); toast(tx('Project created', '项目已创建')); location.hash = '#/projects?p=' + r.project.id; break; }
      }
    } catch (err) { X().fail(err); if (el.dataset.html) { el.disabled = false; el.innerHTML = el.dataset.html; } }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('.palette-bg')) $('.palette-bg').remove(); else if (C.data) openPalette(); return; }
    if (e.key === 'Escape') { if ($('.palette-bg')) $('.palette-bg').remove(); else if ($('.modal-bg')) closeModal(); else if ($('#npop')) closePop(); else if ($('#cpanel').classList.contains('open')) closePanel(); return; }
    const id = e.target && e.target.id;
    if ((id === 'askIn' || id === 'cIn') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); return; }
    if (e.key !== 'Enter') return;
    const map = { needIn: 'talent', memQ: 'memask', wishIn: 'wish', clubQ: 'clubq', qa_q: 'clubqa' };
    if (map[id]) { const b = document.querySelector(`[data-c="${map[id]}"]`); if (b) b.click(); }
  });
  window.addEventListener('scroll', () => { const t = $('#topbar'); if (t) t.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  window.Campus = { render, navKey, chrome, reasonText, reset: async () => { await api('POST', '/api/campus/reset', {}); invalidate(); C.chat = []; C.pjSuggest = null; await load(true); renderWho(); loadNotif(); } };
})();
