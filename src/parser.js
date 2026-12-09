'use strict';
// Deterministic English / Chinese event-request parser.
// Used (1) as the offline planner when no LLM is configured and (2) as a cross-check on LLM output.

const D = require('./dates');

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const WEEKDAYS_EN = { sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
const WEEKDAYS_ZH = { '日': 0, '天': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };

const TYPES = [
  // order matters: more specific first
  { id: 'trip',        en: ['field trip', 'trip', 'outing', 'excursion', 'hike', 'hiking', 'company visit', 'visit to'], zh: ['出游', '郊游', '参观', '徒步', '外出', '旅行'] },
  { id: 'sports',      en: ['futsal', 'badminton', 'basketball', 'football', 'volleyball', 'table tennis', 'ping pong', 'fun run', 'marathon', 'sports day', 'sports'], zh: ['运动会', '羽毛球', '篮球', '足球', '排球', '乒乓', '跑步', '马拉松'] },
  { id: 'competition', en: ['hackathon', 'competition', 'contest', 'tournament', 'quiz', 'challenge', 'debate'], zh: ['黑客松', '比赛', '竞赛', '大赛', '辩论', '挑战赛'] },
  { id: 'workshop',    en: ['workshop', 'hands-on', 'training', 'bootcamp', 'masterclass', 'class'], zh: ['工作坊', '培训', '训练营', '实操'] },
  { id: 'talk',        en: ['talk', 'seminar', 'sharing session', 'lecture', 'forum', 'panel', 'webinar', 'career talk'], zh: ['讲座', '分享会', '论坛', '座谈', '宣讲'] },
  { id: 'cultural',    en: ['festival', 'cultural night', 'mid-autumn', 'chinese new year', 'cny', 'deepavali', 'hari raya', 'celebration', 'cultural'], zh: ['中秋', '春节', '新年', '文化节', '文化', '节日', '庆祝'] },
  { id: 'performance', en: ['concert', 'performance', 'showcase', 'open mic', 'gala', 'recital', 'dance show'], zh: ['演出', '晚会', '音乐会', '表演', '汇演'] },
  { id: 'recruitment', en: ['recruitment', 'orientation', 'open day', 'booth', 'membership drive'], zh: ['招新', '迎新', '摆摊'] },
  { id: 'charity',     en: ['charity', 'volunteer', 'fundraising', 'fundraiser', 'donation', 'blood drive'], zh: ['义卖', '公益', '志愿', '募捐', '献血'] },
  { id: 'social',      en: ['party', 'gathering', 'mixer', 'networking', 'movie night', 'game night', 'potluck', 'bbq', 'barbecue', 'social'], zh: ['聚会', '联谊', '观影', '桌游', '烧烤', '交流会'] }
];

const TYPE_LABEL = {
  en: { trip: 'Trip', sports: 'Sports Event', competition: 'Competition', workshop: 'Workshop', talk: 'Talk', performance: 'Performance', recruitment: 'Recruitment Day', charity: 'Charity Event', cultural: 'Cultural Event', social: 'Social Night', other: 'Club Event' },
  zh: { trip: '出游活动', sports: '体育活动', competition: '比赛', workshop: '工作坊', talk: '讲座', performance: '演出', recruitment: '招新活动', charity: '公益活动', cultural: '文化活动', social: '联谊活动', other: '社团活动' }
};

const FLAG_WORDS = {
  offCampus: ['off-campus', 'off campus', 'outside campus', 'field trip', 'trip', 'outing', 'excursion', 'hike', 'beach', 'kuala lumpur', 'company visit', 'visit to', '校外', '出游', '郊游', '参观', '徒步', '外出', '吉隆坡'],
  externalGuests: ['guest speaker', 'speaker from', 'invited speaker', 'invite a', 'invite an', 'inviting', 'alumni', 'industry', 'from company', 'external', 'ceo', 'founder', 'judges from', '嘉宾', '讲者', '校友', '企业', '外部', '邀请', '评委'],
  food: ['food', 'snack', 'refreshment', 'dinner', 'lunch', 'breakfast', 'pizza', 'buffet', 'catering', 'drinks', 'bubble tea', 'mooncake', 'potluck', 'bbq', 'barbecue', 'meal', '餐', '零食', '茶点', '晚饭', '午饭', '自助', '奶茶', '饮料', '小吃', '月饼', '烧烤', '吃'],
  sponsorship: ['sponsor', 'sponsorship', 'sponsored', '赞助', '冠名']
};

const NUM_WORDS_EN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1 };

function cnToNum(s) {
  if (!s) return null;
  if (/^\d+$/.test(s)) return Number(s);
  const digit = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const unit = { 十: 10, 百: 100, 千: 1000 };
  let total = 0, cur = 0, seen = false;
  for (const ch of s) {
    if (ch in digit) { cur = digit[ch]; seen = true; }
    else if (ch in unit) { total += (cur || (ch === '十' ? 1 : 0)) * unit[ch]; cur = 0; seen = true; }
    else return null;
  }
  return seen ? total + cur : null;
}

function detectLanguage(text) {
  const cjk = (text.match(/[一-鿿]/g) || []).length;
  const latin = (text.match(/[a-zA-Z]/g) || []).length;
  return cjk > latin / 3 ? 'zh' : 'en';
}

function includesWord(lower, word) {
  if (/[一-鿿]/.test(word)) return lower.includes(word);
  // allow simple English plurals: snack -> snacks, sponsor -> sponsors
  const re = new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es)?([^a-z]|$)`);
  return re.test(lower);
}

function detectType(lower) {
  for (const t of TYPES) {
    for (const w of [...t.en, ...t.zh]) if (includesWord(lower, w)) return { id: t.id, word: w };
  }
  return { id: 'other', word: null };
}

/* ---------------- dates ---------------- */

function rollYear(y, m, d, todayStr, explicitYear) {
  let date = D.makeDate(y, m, d);
  if (!date) return null;
  if (!explicitYear && D.diffDays(date, todayStr) < 0) date = D.makeDate(y + 1, m, d);
  return date;
}

function nextWeekday(todayStr, wd, mode) {
  // mode: 'this' (this coming one, today counts), 'next' (in the following week), 'bare'
  const cur = D.weekday(todayStr);
  let delta = (wd - cur + 7) % 7;
  if (mode === 'next') {
    // "next Friday" = the Friday of next week (Mon-start week)
    const curMon = (cur + 6) % 7; // Monday = 0
    const tgtMon = (wd + 6) % 7;
    delta = 7 - curMon + tgtMon;
  } else if (mode === 'bare' && delta === 0) {
    delta = 7;
  }
  return D.addDays(todayStr, delta);
}

function parseDate(text, lower, todayStr) {
  const y0 = Number(todayStr.slice(0, 4));
  let m;
  const res = (date, note, ambiguous = false) => ({ date, note, ambiguous });

  // ISO 2026-12-20 / 2026/12/20
  if ((m = text.match(/(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})/))) return res(D.makeDate(+m[1], +m[2], +m[3]));
  // Chinese 2026年12月20日 / 12月20日 / 12月20号
  if ((m = text.match(/(?:(20\d{2})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/))) return res(rollYear(m[1] ? +m[1] : y0, +m[2], +m[3], todayStr, !!m[1]));
  // 20 Dec (2026) / 20th December
  if ((m = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?(?:,?\s+(20\d{2}))?/))) return res(rollYear(m[3] ? +m[3] : y0, MONTHS[m[2]], +m[1], todayStr, !!m[3]));
  // Dec 20 (2026)
  if ((m = lower.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/))) return res(rollYear(m[3] ? +m[3] : y0, MONTHS[m[1]], +m[2], todayStr, !!m[3]));
  // dd/mm(/yyyy) - Malaysian order
  if ((m = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/))) return res(rollYear(m[3] ? +m[3] : y0, +m[2], +m[1], todayStr, !!m[3]), 'dd/mm');

  // relative words
  if (/\bday after tomorrow\b/.test(lower) || text.includes('后天')) return res(D.addDays(todayStr, 2));
  if (/\btomorrow\b/.test(lower) || text.includes('明天')) return res(D.addDays(todayStr, 1));
  if (/\btonight\b|\btoday\b/.test(lower) || /今天|今晚/.test(text)) return res(todayStr);

  // in N days/weeks, N weeks later, 两周后, 3天后
  if ((m = lower.match(/\bin\s+(\d+|[a-z]+)\s+(day|week|month)s?\b/)) || (m = lower.match(/\b(\d+|[a-z]+)\s+(day|week|month)s?\s+(?:later|from now)\b/))) {
    const n = /^\d+$/.test(m[1]) ? +m[1] : NUM_WORDS_EN[m[1]];
    if (n) return res(D.addDays(todayStr, m[2] === 'day' ? n : m[2] === 'week' ? n * 7 : n * 30), m[2] === 'month' ? 'approx-month' : null, m[2] === 'month');
  }
  if ((m = text.match(/([\d一二两三四五六七八九十]+)\s*(天|周|个?星期|个?礼拜|个月)\s*[以之]?后/))) {
    const n = cnToNum(m[1]);
    if (n) {
      const u = m[2];
      const days = u === '天' ? n : u.includes('月') ? n * 30 : n * 7;
      return res(D.addDays(todayStr, days), u.includes('月') ? 'approx-month' : null, u.includes('月'));
    }
  }

  // next/this <weekday>
  if ((m = lower.match(/\b(next|this|coming|on)?\s*(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)(?:day|nesday|urday|sday)?\b/))) {
    const key = m[2].startsWith('thu') ? 'thu' : m[2].startsWith('tue') ? 'tue' : m[2];
    const wd = WEEKDAYS_EN[key];
    if (wd !== undefined) {
      const mode = m[1] === 'next' ? 'next' : (m[1] === 'this' || m[1] === 'coming') ? 'this' : 'bare';
      return res(nextWeekday(todayStr, wd, mode));
    }
  }
  if ((m = text.match(/(下下|下个?|这个?|本)?\s*(?:周|星期|礼拜)([一二三四五六日天])/))) {
    const wd = WEEKDAYS_ZH[m[2]];
    let mode = 'bare';
    if (m[1] && m[1].startsWith('下下')) return res(D.addDays(nextWeekday(todayStr, wd, 'next'), 7));
    if (m[1] && m[1].startsWith('下')) mode = 'next';
    else if (m[1]) mode = 'this';
    return res(nextWeekday(todayStr, wd, mode));
  }

  // vague: "next week", "next month", "end of the month", 下周, 下个月, 月底
  if (/\bnext week\b|\bnext month\b|\bend of (?:the )?month\b|\bsoon\b|\bsometime\b/.test(lower) || /下周|下个月|月底|近期|过段时间/.test(text)) return res(null, 'vague', true);
  return res(null, null, false);
}

/* ---------------- time ---------------- */

function to24(h, min, ap) {
  h = +h; min = +(min || 0);
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

function parseTime(text, lower) {
  let m;
  // ranges with am/pm: 7-9pm, 7pm-9pm, 2:30pm to 5pm, from 2 to 5pm
  if ((m = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/))) {
    const ap2 = m[6];
    let ap1 = m[3] || ap2;
    let s = to24(m[1], m[2], ap1), e = to24(m[4], m[5], ap2);
    if (!m[3] && s > e) s = to24(m[1], m[2], 'am');
    return { start: D.minToTime(s), end: D.minToTime(e) };
  }
  // 24h range 19:00-21:00
  if ((m = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|–|~|to|至|到)\s*([01]?\d|2[0-3]):([0-5]\d)\b/))) {
    return { start: `${D.pad(+m[1])}:${m[2]}`, end: `${D.pad(+m[3])}:${m[4]}` };
  }
  // Chinese: 晚上7点到9点 / 下午3点半 / 上午10点-12点
  if (/[一-鿿]/.test(text) && (m = text.match(/(早上|上午|中午|下午|晚上|傍晚)?\s*([\d一二两三四五六七八九十]+)\s*[点:：]\s*(半|[0-5]\d|[一二三四五]十分?)?\s*(?:分)?\s*(?:(?:到|至|-|~|–)\s*(早上|上午|中午|下午|晚上)?\s*([\d一二两三四五六七八九十]+)\s*[点:：]?\s*(半|[0-5]\d)?)?/))) {
    const pmWords = ['下午', '晚上', '傍晚'];
    const conv = (period, h, mm, fallbackPm) => {
      let hh = cnToNum(h);
      if (hh == null) return null;
      let mi = 0;
      if (mm === '半') mi = 30; else if (mm && /^\d+$/.test(mm)) mi = +mm; else if (mm) mi = cnToNum(mm.replace('分', '')) || 0;
      const pm = period ? pmWords.includes(period) || (period === '中午' && hh < 3) : fallbackPm;
      if (pm && hh < 12) hh += 12;
      return hh * 60 + mi;
    };
    const s = conv(m[1], m[2], m[3], false);
    if (s != null) {
      const startPm = s >= 12 * 60;
      const e = m[5] ? conv(m[4] || m[1], m[5], m[6], startPm) : null;
      return { start: D.minToTime(s), end: e != null ? D.minToTime(e) : null };
    }
  }
  // single: 7pm, 7:30 pm, at 19:00
  if ((m = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/))) return { start: D.minToTime(to24(m[1], m[2], m[3])), end: null };
  if ((m = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/))) return { start: `${D.pad(+m[1])}:${m[2]}`, end: null };
  // vague periods
  if (/\bevening\b|\bnight\b/.test(lower) || /晚上|傍晚/.test(text)) return { start: '19:00', end: null, assumed: true };
  if (/\bafternoon\b/.test(lower) || text.includes('下午')) return { start: '14:00', end: null, assumed: true };
  if (/\bmorning\b/.test(lower) || /上午|早上/.test(text)) return { start: '09:00', end: null, assumed: true };
  return { start: null, end: null };
}

function parseDuration(text, lower) {
  let m;
  if ((m = lower.match(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six)\s*(?:-|\s)?(hours?|hrs?|h)\b/))) {
    const n = /^\d/.test(m[1]) ? parseFloat(m[1]) : NUM_WORDS_EN[m[1]];
    return Math.round(n * 60);
  }
  if ((m = text.match(/([\d一二两三四五六七八九十]+(?:\.\d+)?)\s*(?:个)?(?:小时|钟头)/))) {
    const n = /^\d/.test(m[1]) ? parseFloat(m[1]) : cnToNum(m[1]);
    if (n) return Math.round(n * 60);
  }
  if (/half[- ]day|半天/.test(lower)) return 240;
  if (/full[- ]day|whole day|一整天|全天/.test(lower)) return 480;
  return null;
}

/* ---------------- numbers ---------------- */

function parseBudget(text, lower) {
  let m;
  const num = (s, k) => {
    const n = parseFloat(String(s).replace(/,/g, ''));
    return k ? n * 1000 : n;
  };
  if ((m = lower.match(/\brm\s?(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/))) return num(m[1], m[2]);
  if ((m = lower.match(/\b(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:ringgit|myr|rm)\b/))) return num(m[1], m[2]);
  if ((m = lower.match(/\bbudget(?:\s+(?:of|is|around|about|is about|~))?\s*(?:rm)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/))) return num(m[1], m[2]);
  if ((m = text.match(/预算\s*(?:是|为|大概|约|有|在)?\s*(?:rm|RM)?\s*(\d[\d,]*(?:\.\d+)?)\s*(千|k)?/))) return num(m[1], m[2]);
  if ((m = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(千)?\s*(?:令吉|马币|林吉特|块钱|块)/))) return num(m[1], m[2]);
  if ((m = text.match(/预算\s*([一二两三四五六七八九十百千]+)\s*(?:令吉|马币|块)?/))) return cnToNum(m[1]);
  return null;
}

function parseAttendees(text, lower) {
  let m;
  const words = '(?:people|pax|participants|students|attendees|guests|members|persons|ppl|players|teams?|runners|volunteers|audience|donors|kids|children|visitors|delegates)';
  if ((m = lower.match(new RegExp(`\\b(?:about|around|roughly|approximately|approx\\.?|up to|max(?:imum)?|~)?\\s*(\\d{1,5})\\s*\\+?\\s*${words}\\b`)))) return +m[1];
  if ((m = lower.match(/\bfor\s+(\d{1,5})\b(?!\s*(?:hours?|hrs?|days?|weeks?|minutes?|mins?|pm|am|rm))/))) return +m[1];
  if ((m = lower.match(/\b(?:capacity|headcount|attendance)\s*(?:of|is|:)?\s*(\d{1,5})\b/))) return +m[1];
  if ((m = text.match(/(\d{1,5})\s*(?:多|余)?\s*(?:个)?\s*(?:人|名|位|个同学|个学生)/))) return +m[1];
  if ((m = text.match(/([一二两三四五六七八九十百千]+)\s*(?:多|余)?\s*(?:个)?\s*(?:人|名|位)/))) return cnToNum(m[1]);
  return null;
}

function parseVenue(lower, rules) {
  let best = null;
  for (const v of rules.venues) {
    for (const a of v.aliases) {
      if (includesWord(lower, a) && (!best || a.length > best.alias.length)) best = { id: v.id, alias: a };
    }
  }
  return best ? best.id : null;
}

/* ---------------- title ---------------- */

function cleanTitle(s) { return s.replace(/\s+/g, ' ').trim().replace(/^(a|an|the|our|my)\s+/i, ''); }

function parseTitle(text, lower, type, lang) {
  let m;
  if ((m = text.match(/["“《「]([^"”》」]{2,60})["”》」]/))) return cleanTitle(m[1]);
  if ((m = text.match(/\b(?:called|named|titled)\s+([A-Z][\w&'+#\- ]{2,50}?)(?=[,.;!?]|\s+(?:on|at|for|in|with|next|this)\b|$)/))) return cleanTitle(m[1]);
  if (type.word) {
    if (lang === 'zh' || /[一-鿿]/.test(type.word)) {
      const idx = text.indexOf(type.word);
      if (idx >= 0) {
        let before = text.slice(0, idx);
        before = before.split(/[，,。；;！!？?\s]|办|举办|组织|搞|开|个|一场|一次|场|次|的/).pop() || '';
        before = before.replace(/^(我们|社团|想|要|准备|计划)+/, '');
        const afterZh = (text.slice(idx + type.word.length).match(/^(晚会|节|活动|比赛|大赛|派对|聚会|之夜|嘉年华|交流会|分享会)/) || [''])[0];
        const t = (before + type.word + afterZh).trim();
        if (t.length >= 2 && t.length <= 20) return t;
      }
    } else {
      const re = new RegExp(`((?:[A-Za-z0-9+#&'\\-]+\\s+){0,3})${type.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
      if ((m = text.match(re))) {
        const stop = /^(a|an|the|our|my|to|organise|organize|host|hosting|run|plan|planning|want|we|i|need|for|on|of|club|society|next|this|big|small|new|annual|fun|hold|holding|having|have|let's|lets|please|help|me|us|an)$/i;
        const words = m[1].trim().split(/\s+/).filter(Boolean);
        while (words.length && stop.test(words[0])) words.shift();
        const head = words.join(' ');
        let tail = '';
        const after = text.slice((m.index || 0) + m[0].length).match(/^\s+(tournament|competition|match|cup|league|day|night|session|party|festival|run|trip|showcase|challenge|meetup)(?![a-z])/i);
        if (after && after[1].toLowerCase() !== type.word.toLowerCase()) tail = ' ' + after[1];
        const t = (head ? `${head} ${type.word}` : type.word) + tail;
        return t.replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }
  }
  return TYPE_LABEL[lang][type.id];
}

/* ---------------- main ---------------- */

function parseRequest(text, opts = {}) {
  const rules = opts.rules;
  const todayStr = opts.today || D.today();
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const lang = detectLanguage(raw);
  // venue names ("seminar room", "lecture hall") must not decide the event type
  let typeText = lower;
  for (const v of rules.venues) for (const a of v.aliases) if (a.length > 3) typeText = typeText.split(a).join(' ');
  const type = detectType(typeText);
  const dateR = parseDate(raw, lower, todayStr);
  const time = parseTime(raw, lower);
  const dur = parseDuration(raw, lower);
  let endTime = time.end;
  if (!endTime && time.start) endTime = D.minToTime(D.timeToMin(time.start) + (dur || 120));

  const flags = {};
  for (const [k, words] of Object.entries(FLAG_WORDS)) flags[k] = words.some((w) => includesWord(lower, w));
  if (type.id === 'trip') flags.offCampus = true;

  const venueId = flags.offCampus ? null : parseVenue(lower, rules);
  const out = {
    title: parseTitle(raw, lower, type, lang),
    type: type.id,
    date: dateR.date,
    startTime: time.start,
    endTime,
    venueId,
    attendees: parseAttendees(raw, lower),
    budget: parseBudget(raw, lower),
    offCampus: flags.offCampus,
    externalGuests: flags.externalGuests,
    food: flags.food,
    sponsorship: flags.sponsorship,
    language: lang,
    assumptions: [],
    ambiguities: []
  };
  // "RM 15 per person" / "每人 15" -> total = per-person amount x headcount
  if (out.budget && out.attendees && (/\brm\s?\d+(?:\.\d+)?\s*(?:per (?:person|pax|head|student|participant)|each|\/\s*(?:pax|person|head))/.test(lower) || /(每人|人均)\s*(?:rm|RM)?\s*\d/.test(raw))) {
    out.budget = Math.round(out.budget * out.attendees * 100) / 100;
    out.assumptions.push('budget_per_person');
  }
  if (dateR.ambiguous) out.ambiguities.push(dateR.note === 'approx-month' ? 'date_approx' : 'date_vague');
  if (dateR.note === 'dd/mm') out.assumptions.push('date_ddmm');
  if (time.assumed) out.assumptions.push('time_assumed');
  return out;
}

module.exports = { parseRequest, detectLanguage, cnToNum, TYPE_LABEL, TYPES };
