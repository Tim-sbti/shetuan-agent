'use strict';
// Shared skill / interest taxonomy (English + Chinese synonyms). Turning free text into tags is
// what lets every matcher on the platform (opportunities, talent, resources, wishes) speak one language.

const TAGS = {
  finance: ['finance', 'financial', 'banking', 'bank', '金融', '财务', '银行'],
  investment: ['investment', 'investing', 'invest', 'stock', 'stocks', 'equity research', 'valuation', 'portfolio', 'trading', 'fund', '投资', '估值', '股票', '基金', '投研'],
  accounting: ['accounting', 'accountant', 'audit', 'auditing', 'tax', 'acca', '会计', '审计', '税务'],
  consulting: ['consulting', 'consultant', 'case competition', 'case study', 'case comp', 'strategy', '咨询', '案例', '商赛'],
  marketing: ['marketing', 'branding', 'brand', 'social media', 'promotion', 'publicity', 'content', '营销', '市场', '宣传', '品牌', '新媒体'],
  entrepreneurship: ['startup', 'start-up', 'entrepreneur', 'entrepreneurship', 'venture', 'pitch', 'founder', 'incubator', '创业', '创投', '路演'],
  photography: ['photography', 'photographer', 'photo', 'photos', 'camera', 'photowalk', '摄影', '拍照', '摄影师', '相机'],
  video: ['video', 'videography', 'videographer', 'editing', 'editor', 'filming', 'film', 'documentary', 'livestream', 'live stream', 'live-stream', 'streaming', 'premiere', '视频', '剪辑', '拍摄', '纪录片', '直播', '影视'],
  design: ['design', 'designer', 'graphic', 'poster', 'ui', 'ux', 'illustration', 'figma', 'canva', 'logo', '设计', '海报', '平面', '插画', '美工'],
  coding: ['coding', 'code', 'programming', 'programmer', 'developer', 'software', 'python', 'javascript', 'web', 'app', 'hackathon', 'computer science', '编程', '程序', '开发', '计算机', '代码', '软件'],
  ai: ['ai', 'machine learning', 'artificial intelligence', 'llm', 'deep learning', '人工智能', '机器学习', '大模型'],
  data: ['data', 'analytics', 'excel', 'financial modelling', 'financial modeling', 'modelling', 'modeling', 'spreadsheet', 'sql', 'power bi', '数据', '建模', '数据分析', '表格'],
  public_speaking: ['public speaking', 'speech', 'presentation', 'speaker', 'toastmasters', '演讲', '口才', '发言'],
  hosting: ['mc', 'emcee', 'host', 'hosting', 'master of ceremonies', '主持', '主持人'],
  event_planning: ['event planning', 'event management', 'organising', 'organizing', 'logistics', 'planning', '策划', '活动策划', '组织', '后勤'],
  writing: ['writing', 'writer', 'copywriting', 'journalism', 'journalist', 'editorial', 'newsletter', 'blog', '写作', '文案', '新闻', '编辑', '采访'],
  music: ['music', 'band', 'singing', 'singer', 'choir', 'guitar', 'piano', 'concert', 'sound', 'audio', '音乐', '唱歌', '乐队', '合唱', '吉他', '音响'],
  dance: ['dance', 'dancer', 'k-pop', 'kpop', 'choreography', '舞蹈', '跳舞', '街舞'],
  sports: ['sports', 'sport', 'futsal', 'football', 'badminton', 'basketball', 'volleyball', 'running', 'tournament', 'fitness', 'gym', '运动', '体育', '足球', '羽毛球', '篮球', '排球', '跑步', '健身'],
  outdoor: ['hiking', 'hike', 'outdoor', 'camping', 'trekking', 'nature', 'waterfall', '徒步', '户外', '露营', '爬山'],
  volunteering: ['volunteer', 'volunteering', 'community service', 'charity', 'ngo', 'donation', 'fundraising', '志愿', '公益', '义工', '慈善', '募捐'],
  research: ['research', 'academic', 'paper', 'lab', 'publication', 'survey', 'research assistant', '科研', '研究', '论文', '实验室'],
  law: ['law', 'legal', 'moot', 'lawyer', '法律', '法学'],
  debate: ['debate', 'debating', 'mun', 'model united nations', 'diplomacy', '辩论', '模联', '模拟联合国'],
  language: ['language', 'english', 'mandarin', 'malay', 'japanese', 'korean', 'translation', 'interpreting', '语言', '英语', '中文', '翻译', '口译'],
  culture: ['culture', 'cultural', 'festival', 'heritage', 'tradition', 'mid-autumn', 'lantern', 'chinese new year', 'cny', 'deepavali', 'hari raya', '文化', '节日', '传统', '中秋', '春节', '灯笼'],
  environment: ['environment', 'sustainability', 'sustainable', 'green', 'climate', 'recycling', 'clean-up', 'cleanup', '环保', '可持续', '环境', '回收'],
  gaming: ['gaming', 'esports', 'e-sports', 'game', 'board game', 'boardgame', '电竞', '游戏', '桌游'],
  robotics: ['robotics', 'robot', 'hardware', 'arduino', 'raspberry pi', '3d printing', '3d printer', 'maker', 'iot', '机器人', '硬件', '创客', '3d打印'],
  career: ['career', 'internship', 'intern', 'job', 'industry', 'company visit', 'networking', 'recruiter', 'cv', 'resume', 'alumni', '职业', '实习', '求职', '企业参访', '校友', '简历', '行业']
};

const LABEL = {
  en: { finance: 'Finance', investment: 'Investment', accounting: 'Accounting', consulting: 'Consulting', marketing: 'Marketing', entrepreneurship: 'Entrepreneurship', photography: 'Photography', video: 'Video & livestream', design: 'Design', coding: 'Coding', ai: 'AI', data: 'Data & Excel', public_speaking: 'Public speaking', hosting: 'Hosting / MC', event_planning: 'Event planning', writing: 'Writing', music: 'Music', dance: 'Dance', sports: 'Sports', outdoor: 'Outdoor', volunteering: 'Volunteering', research: 'Research', law: 'Law', debate: 'Debate / MUN', language: 'Languages', culture: 'Culture', environment: 'Environment', gaming: 'Gaming', robotics: 'Robotics & making', career: 'Career' },
  zh: { finance: '金融', investment: '投资', accounting: '会计', consulting: '咨询', marketing: '营销', entrepreneurship: '创业', photography: '摄影', video: '视频与直播', design: '设计', coding: '编程', ai: '人工智能', data: '数据与 Excel', public_speaking: '演讲', hosting: '主持', event_planning: '活动策划', writing: '写作', music: '音乐', dance: '舞蹈', sports: '体育', outdoor: '户外', volunteering: '志愿服务', research: '科研', law: '法律', debate: '辩论 / 模联', language: '语言', culture: '文化', environment: '环保', gaming: '游戏', robotics: '机器人与创客', career: '职业发展' },
  ms: {"finance":"Kewangan","investment":"Pelaburan","accounting":"Perakaunan","consulting":"Perundingan","marketing":"Pemasaran","entrepreneurship":"Keusahawanan","photography":"Fotografi","video":"Video & siaran langsung","design":"Reka bentuk","coding":"Pengaturcaraan","ai":"AI","data":"Data & Excel","public_speaking":"Pengucapan awam","hosting":"Pengacaraan / MC","event_planning":"Perancangan acara","writing":"Penulisan","music":"Muzik","dance":"Tarian","sports":"Sukan","outdoor":"Aktiviti luar","volunteering":"Kesukarelawanan","research":"Penyelidikan","law":"Undang-undang","debate":"Debat / MUN","language":"Bahasa","culture":"Budaya","environment":"Alam sekitar","gaming":"Permainan","robotics":"Robotik & rekaan","career":"Kerjaya"},
  ru: {"finance":"Финансы","investment":"Инвестиции","accounting":"Бухучёт","consulting":"Консалтинг","marketing":"Маркетинг","entrepreneurship":"Предпринимательство","photography":"Фотография","video":"Видео и стримы","design":"Дизайн","coding":"Программирование","ai":"ИИ","data":"Данные и Excel","public_speaking":"Публичные выступления","hosting":"Ведущий / MC","event_planning":"Организация мероприятий","writing":"Тексты","music":"Музыка","dance":"Танцы","sports":"Спорт","outdoor":"Походы","volunteering":"Волонтёрство","research":"Исследования","law":"Право","debate":"Дебаты / MUN","language":"Языки","culture":"Культура","environment":"Экология","gaming":"Игры","robotics":"Робототехника","career":"Карьера"}
};

const PROGRAMMES = {
  accounting: ['accounting', 'accountancy', '会计'], finance: ['finance', '金融'], business: ['business', 'management', 'marketing', '工商', '管理', '商科'],
  cs: ['computer science', 'software engineering', 'cs', 'it', 'information technology', '计算机', '软件工程'], communication: ['communication', 'journalism', 'media', 'new media', '传播', '新闻', '新媒体'],
  design: ['design', 'digital media', '设计'], engineering: ['engineering', 'electrical', 'mechanical', 'chemical', '工程'], chinese: ['chinese studies', 'chinese language', '中文', '汉语'],
  economics: ['economics', '经济'], law: ['law', '法学']
};

function norm(s) { return String(s || '').toLowerCase(); }

function hasWord(lower, w) {
  if (/[一-鿿]/.test(w)) return lower.includes(w);
  const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es|ing)?([^a-z0-9]|$)`);
  return re.test(lower);
}

/** Free text -> sorted list of canonical tags. */
function tagsOf(text) {
  const lower = norm(text);
  const out = [];
  for (const [tag, words] of Object.entries(TAGS)) if (words.some((w) => hasWord(lower, w))) out.push(tag);
  return out;
}

function programmeOf(text) {
  const lower = norm(text);
  for (const [p, words] of Object.entries(PROGRAMMES)) if (words.some((w) => hasWord(lower, w))) return p;
  return null;
}

/** Tokens for search: English words + Chinese character bigrams. */
const STOP = new Set('a an the and or of to in on for with at by from is are was were be been it this that we our you your i how what when who which did do does has have had can could should last year'.split(' '));
function tokens(text) {
  const lower = norm(text);
  const words = (lower.match(/[a-z0-9]+/g) || []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.replace(/(ing|es|s)$/, (m) => (w.length > 5 ? '' : m)));
  const cjk = lower.match(/[一-鿿]+/g) || [];
  const bi = [];
  for (const run of cjk) { if (run.length === 1) bi.push(run); for (let i = 0; i < run.length - 1; i++) bi.push(run.slice(i, i + 2)); }
  return [...words, ...bi];
}

const CLUB_ZH = { fis: '金融投资协会', bcc: '商业案例社', cs: '计算机协会', photo: '摄影协会', film: '影视传媒社', sports: '体育俱乐部', design: '设计社', debate: '辩论与模联社', music: '音乐社', volunteer: '社区服务社', entre: '创业社', outdoor: '户外徒步社', csa: '中华文化社', makers: '创客社' };

module.exports = { CLUB_ZH, TAGS, LABEL, PROGRAMMES, tagsOf, programmeOf, tokens, hasWord };
