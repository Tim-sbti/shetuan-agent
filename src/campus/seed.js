'use strict';
// Fictional demo campus. Every club, person, event, review and archive entry here is invented.
// Dates are relative to "today" so the demo always looks current.

const VERSION = 3; // 3: club announcements, member ranks and posting rights
const D = require('../dates');

function build(today = D.today()) {
  const d = (n) => D.addDays(today, n);
  const wd = (n) => D.weekday(d(n));
  // next given weekday at least `min` days out
  const next = (weekday, min = 1) => { for (let i = min; i < min + 8; i++) if (wd(i) === weekday) return i; return min; };

  /* ---------------- clubs ---------------- */
  const clubs = [
    { id: 'fis', name: 'Finance & Investment Society', short: 'FIS', emoji: '📈', color: '#0f766e', category: 'academic', tags: ['finance', 'investment', 'accounting', 'data', 'career'], members: 86, founded: 2016,
      intro: 'Student-run society for markets, investing and corporate finance. Runs a research analyst programme, a stock-pitch competition and industry talks every semester.',
      structure: [{ dept: 'Research', duties: 'Weekly market notes, equity research reports, stock-pitch coaching', size: 18 }, { dept: 'Events', duties: 'Talks, competitions, company visits', size: 12 }, { dept: 'Corporate Relations', duties: 'Sponsors, alumni and bank contacts', size: 6 }, { dept: 'Media', duties: 'Posters, Instagram, photos', size: 5 }],
      recruitment: { open: true, from: d(-10), to: d(9), process: 'Online form -> 15-min interview -> 2-week trial task', roles: [
        { id: 'fis_ra', title: 'Research Analyst (junior)', dept: 'Research', tags: ['investment', 'finance', 'data', 'writing'], requirements: 'Interest in markets; Excel basics; no finance major required', commitment: '4–6 h/week' },
        { id: 'fis_ev', title: 'Events Executive', dept: 'Events', tags: ['event_planning', 'hosting'], requirements: 'Organised, comfortable talking to speakers', commitment: '3–5 h/week, peaks before events' },
        { id: 'fis_media', title: 'Media & Design', dept: 'Media', tags: ['design', 'photography'], requirements: 'Portfolio of 3 posters or photo sets', commitment: '2–3 h/week' }] },
      commitment: { hoursPerWeek: 5, fee: 20, peak: 'Weeks 5–9 (stock-pitch season)', eventsPerSem: 6 },
      achievements: ['Top 8 in a national university stock-pitch challenge (2025)', '42 research notes published in 2025', '3 bank visits organised last year'],
      reviews: [{ year: 2026, dept: 'Research', rating: 5, workload: 4, text: 'You learn more about valuation here than in most classes. The weekly note deadline is real, plan for it.' }, { year: 2025, dept: 'Events', rating: 4, workload: 3, text: 'Great network with alumni; event weeks get busy but the team is supportive.' }, { year: 2026, dept: 'Media', rating: 3, workload: 2, text: 'Media team is small, so you get freedom, but feedback on designs is slow.' }],
      qa: [{ q: 'Do I need to be a finance student to join Research?', a: 'No. About a third of our analysts are from accounting, CS or economics. We train you in the first 3 weeks.', by: 'Research lead' }],
      interviewTips: [{ dept: 'Research', questions: ['Pitch one stock in 2 minutes', 'What moves a bank\'s share price?', 'Walk me through a simple DCF'], tips: 'They care more about how you reason than about the right answer. Bring one company you actually follow.' }],
      offers: [{ id: 'o_fis_sponsor', type: 'sponsor', tags: ['finance', 'career'], title: 'Contacts at 3 banks and an audit firm for sponsorship', detail: 'Can introduce events with 100+ students to our corporate contacts.' }, { id: 'o_fis_judges', type: 'people', tags: ['investment', 'consulting'], title: 'Judges for business or finance competitions', detail: 'Senior analysts and alumni can judge.' }],
      needs: [{ id: 'n_fis_photo', type: 'people', tags: ['photography', 'video'], title: 'Photographer for our stock-pitch final', date: d(next(4, 12)), detail: 'Evening event, about 2 hours.' }, { id: 'n_fis_design', type: 'people', tags: ['design'], title: 'Designer for a research report template', detail: 'One-off project, 1–2 weeks.' }] },

    { id: 'bcc', name: 'Business Case Club', short: 'BCC', emoji: '💼', color: '#1d4ed8', category: 'academic', tags: ['consulting', 'business', 'marketing', 'data', 'career'], members: 54, founded: 2018,
      intro: 'Trains students for case competitions: frameworks, slide writing, mock interviews with consultants.',
      structure: [{ dept: 'Training', duties: 'Weekly case drills', size: 10 }, { dept: 'Competitions', duties: 'Team formation and coaching', size: 6 }, { dept: 'Partnerships', duties: 'Firms and judges', size: 4 }],
      recruitment: { open: false, from: d(30), to: d(44), process: 'Group case -> interview', roles: [{ id: 'bcc_tr', title: 'Training Associate', dept: 'Training', tags: ['consulting', 'public_speaking'], requirements: 'Pass the group case', commitment: '3 h/week' }] },
      commitment: { hoursPerWeek: 3, fee: 15, peak: 'Two weeks before each competition', eventsPerSem: 5 },
      achievements: ['Champion of a regional case competition (2025)', '120 students trained in 2025'],
      reviews: [{ year: 2026, dept: 'Training', rating: 5, workload: 3, text: 'Best place to learn structured thinking. Drills are tough but useful for internships.' }],
      qa: [{ q: 'Is there a fee for competition travel?', a: 'The club covers registration; travel is usually sponsored.', by: 'President' }],
      interviewTips: [{ dept: 'Training', questions: ['Estimate the number of bubble tea cups sold on campus per week', 'Should a café open a second branch?'], tips: 'Say your structure out loud before you calculate.' }],
      offers: [{ id: 'o_bcc_judges', type: 'people', tags: ['consulting'], title: 'Case-competition coaching for any team', detail: '2 coaching sessions per team.' }],
      needs: [{ id: 'n_bcc_data', type: 'people', tags: ['coding', 'data'], title: 'Someone who can build a simple data dashboard for a case', detail: 'Short project.' }] },

    { id: 'cs', name: 'Computer Society', short: 'CompSoc', emoji: '💻', color: '#7c3aed', category: 'tech', tags: ['coding', 'ai', 'data', 'robotics'], members: 140, founded: 2014,
      intro: 'Coding workshops, the annual hackathon and a tech-support crew that helps other clubs with livestreams and websites.',
      structure: [{ dept: 'Workshops', duties: 'Python, web, AI workshops', size: 14 }, { dept: 'Hackathon', duties: 'Annual 24-hour hackathon', size: 10 }, { dept: 'Tech Crew', duties: 'Livestreams, websites, AV support for other clubs', size: 8 }],
      recruitment: { open: true, from: d(-3), to: d(12), process: 'Form + small coding task (any language)', roles: [{ id: 'cs_crew', title: 'Tech Crew member', dept: 'Tech Crew', tags: ['video', 'coding'], requirements: 'Curious about AV or web; we train you', commitment: '2–4 h/week + some events' }, { id: 'cs_ws', title: 'Workshop Instructor', dept: 'Workshops', tags: ['coding', 'public_speaking'], requirements: 'Comfortable teaching basics', commitment: '2 h/week' }] },
      commitment: { hoursPerWeek: 3, fee: 10, peak: 'Hackathon month', eventsPerSem: 8 },
      achievements: ['Hackathon with 180 participants (2025)', 'Built the livestream kit used by 6 clubs'],
      reviews: [{ year: 2026, dept: 'Tech Crew', rating: 5, workload: 3, text: 'You get to see every big event on campus from behind the camera.' }, { year: 2025, dept: 'Workshops', rating: 4, workload: 2, text: 'Teaching made me a better programmer.' }],
      qa: [{ q: 'Can non-CS students join Tech Crew?', a: 'Yes, half the crew are from other programmes.', by: 'Tech Crew lead' }],
      interviewTips: [{ dept: 'Tech Crew', questions: ['A livestream drops mid-event. What do you check first?'], tips: 'Honesty about what you do not know is valued.' }],
      offers: [{ id: 'o_cs_stream', type: 'equipment', tags: ['video'], title: 'Livestream kit (2 cameras, switcher, encoder) with crew', detail: 'Book 10 days ahead.' }, { id: 'o_cs_web', type: 'people', tags: ['coding'], title: 'Simple event websites and registration forms', detail: 'Free for student clubs.' }],
      needs: [{ id: 'n_cs_sponsor', type: 'sponsor', tags: ['career', 'finance'], title: 'Sponsors for the hackathon prize pool', detail: 'Target RM 3,000.' }, { id: 'n_cs_design', type: 'people', tags: ['design'], title: 'Designer for hackathon branding', detail: 'Logo, poster, T-shirt.' }] },

    { id: 'photo', name: 'Photography Society', short: 'PhotoSoc', emoji: '📸', color: '#db2777', category: 'arts', tags: ['photography', 'video', 'design'], members: 72, founded: 2015,
      intro: 'Photowalks, editing classes and an end-of-year exhibition. Members want real assignments to build portfolios.',
      structure: [{ dept: 'Assignments', duties: 'Sends photographers to campus events', size: 20 }, { dept: 'Education', duties: 'Editing and lighting classes', size: 6 }, { dept: 'Exhibition', duties: 'Annual exhibition', size: 6 }],
      recruitment: { open: true, from: d(-20), to: d(20), process: 'Send 5 photos -> short chat', roles: [{ id: 'ph_ass', title: 'Assignment Photographer', dept: 'Assignments', tags: ['photography'], requirements: 'Any camera, including a good phone', commitment: '1–2 events/month' }] },
      commitment: { hoursPerWeek: 2, fee: 15, peak: 'Exhibition month', eventsPerSem: 6 },
      achievements: ['Covered 31 campus events in 2025', 'Exhibition with 600 visitors'],
      reviews: [{ year: 2026, dept: 'Assignments', rating: 4, workload: 2, text: 'Flexible. You pick the events you want to shoot.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_ph_shoot', type: 'people', tags: ['photography'], title: 'Photographers for campus events (portfolio practice)', detail: 'Free in exchange for photo credit.' }, { id: 'o_ph_gear', type: 'equipment', tags: ['photography'], title: 'Lend 2 cameras and a lighting kit', detail: 'Deposit required.' }],
      needs: [{ id: 'n_ph_venue', type: 'venue', tags: ['photography', 'culture'], title: 'Exhibition space for 1 week', detail: 'Any hall or foyer.' }, { id: 'n_ph_events', type: 'people', tags: ['sports', 'music', 'culture'], title: 'Events that need photographers', detail: 'Sports and stage events are popular with members.' }] },

    { id: 'film', name: 'Film & Media Club', short: 'Film', emoji: '🎬', color: '#b45309', category: 'arts', tags: ['video', 'writing', 'photography'], members: 48, founded: 2019,
      intro: 'Short films, documentaries and the campus news channel. Has an editing room and a small crew.',
      structure: [{ dept: 'Production', duties: 'Shoots and edits', size: 12 }, { dept: 'Stories', duties: 'Scripts and interviews', size: 6 }],
      recruitment: { open: true, from: d(-5), to: d(15), process: 'Portfolio or a 1-minute phone video', roles: [{ id: 'fm_ed', title: 'Video Editor', dept: 'Production', tags: ['video'], requirements: 'Any editing software', commitment: '3 h/week' }] },
      commitment: { hoursPerWeek: 3, fee: 10, peak: 'Film festival', eventsPerSem: 4 },
      achievements: ['Campus documentary shortlisted at a student film festival (2025)'],
      reviews: [{ year: 2025, dept: 'Production', rating: 4, workload: 4, text: 'Shoots can run late but the films are worth it.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_fm_edit', type: 'equipment', tags: ['video'], title: 'Editing room with 2 workstations', detail: 'Bookable in 3-hour slots.' }],
      needs: [{ id: 'n_fm_story', type: 'people', tags: ['writing', 'culture'], title: 'Interviewees with a story about campus life', detail: 'For a documentary.' }] },

    { id: 'sports', name: 'Sports Club', short: 'Sports', emoji: '⚽', color: '#16a34a', category: 'sports', tags: ['sports', 'event_planning'], members: 210, founded: 2013,
      intro: 'Futsal, badminton and basketball leagues, plus the inter-faculty tournament. Biggest club on campus.',
      structure: [{ dept: 'Futsal', duties: 'League and tournament', size: 15 }, { dept: 'Badminton', duties: 'Weekly sessions and cup', size: 12 }, { dept: 'Operations', duties: 'Courts, equipment, referees', size: 8 }, { dept: 'Media', duties: 'Photos and livestream (understaffed)', size: 2 }],
      recruitment: { open: true, from: d(-7), to: d(7), process: 'Walk-in sign-up', roles: [{ id: 'sp_ops', title: 'Operations Crew', dept: 'Operations', tags: ['event_planning', 'sports'], requirements: 'Reliable on match days', commitment: '2–4 h on match weekends' }, { id: 'sp_media', title: 'Media Crew', dept: 'Media', tags: ['photography', 'video'], requirements: 'Photos or livestream', commitment: 'Match days only' }] },
      commitment: { hoursPerWeek: 3, fee: 25, peak: 'Tournament weeks', eventsPerSem: 10 },
      achievements: ['Inter-faculty futsal tournament with 24 teams (2025)', 'Badminton cup with 96 players'],
      reviews: [{ year: 2026, dept: 'Operations', rating: 4, workload: 3, text: 'Fun, but match days are long. Good if you like the energy.' }, { year: 2025, dept: 'Futsal', rating: 5, workload: 3, text: 'Met half my friends here.' }],
      qa: [{ q: 'Do I need to play to join Operations?', a: 'Not at all, we need organisers more than players.', by: 'Operations head' }],
      interviewTips: [],
      offers: [{ id: 'o_sp_equip', type: 'equipment', tags: ['sports'], title: 'Sports equipment, cones, scoreboards, first-aid kits', detail: 'Lend to any club event.' }, { id: 'o_sp_vol', type: 'people', tags: ['event_planning'], title: 'Ushers and marshals for big events', detail: 'Up to 15 people.' }],
      needs: [{ id: 'n_sp_media', type: 'people', tags: ['photography', 'video'], title: 'Photographers and a livestream crew for the futsal final', date: d(next(6, 10)), detail: 'Saturday evening, 3 hours.' }, { id: 'n_sp_sponsor', type: 'sponsor', tags: ['sports', 'finance'], title: 'Sponsor for tournament jerseys and prizes', detail: 'About RM 1,500.' }] },

    { id: 'design', name: 'Design Collective', short: 'Design', emoji: '🎨', color: '#ea580c', category: 'arts', tags: ['design', 'marketing'], members: 39, founded: 2020,
      intro: 'Designers who take real briefs from campus organisations to build portfolios.',
      structure: [{ dept: 'Studio', duties: 'Takes design briefs', size: 14 }, { dept: 'Workshops', duties: 'Figma and branding classes', size: 4 }],
      recruitment: { open: true, from: d(-2), to: d(25), process: 'Portfolio review', roles: [{ id: 'ds_studio', title: 'Studio Designer', dept: 'Studio', tags: ['design'], requirements: '3 pieces of any design work', commitment: '1 brief/month' }] },
      commitment: { hoursPerWeek: 2, fee: 0, peak: 'None', eventsPerSem: 3 },
      achievements: ['Delivered 40 briefs for 12 clubs in 2025'],
      reviews: [{ year: 2026, dept: 'Studio', rating: 5, workload: 2, text: 'Real clients, real deadlines, great for a portfolio.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_ds_brief', type: 'people', tags: ['design', 'marketing'], title: 'Posters, logos and social templates for clubs', detail: 'Book 2 weeks ahead.' }],
      needs: [{ id: 'n_ds_brief', type: 'people', tags: ['design'], title: 'Real design briefs from clubs', detail: 'Members want portfolio work.' }] },

    { id: 'debate', name: 'Debate & MUN Society', short: 'Debate', emoji: '🎙️', color: '#0369a1', category: 'academic', tags: ['debate', 'public_speaking', 'law', 'hosting'], members: 45, founded: 2017,
      intro: 'British Parliamentary debate, Model United Nations and public-speaking training.',
      structure: [{ dept: 'Debate', duties: 'Training and tournaments', size: 15 }, { dept: 'MUN', duties: 'Conference delegations', size: 10 }],
      recruitment: { open: false, from: d(40), to: d(50), process: 'Short speech', roles: [{ id: 'db_deb', title: 'Debater', dept: 'Debate', tags: ['debate', 'public_speaking'], requirements: 'Willing to speak', commitment: '2 sessions/week' }] },
      commitment: { hoursPerWeek: 4, fee: 20, peak: 'Tournament season', eventsPerSem: 4 },
      achievements: ['Quarter-finalists at a national debate championship (2025)'],
      reviews: [{ year: 2026, dept: 'Debate', rating: 5, workload: 4, text: 'Changed how I think and speak. Very time-consuming in tournament season.' }],
      qa: [], interviewTips: [{ dept: 'Debate', questions: ['Give a 2-minute speech for or against homework'], tips: 'Structure: claim, reason, example.' }],
      offers: [{ id: 'o_db_mc', type: 'people', tags: ['hosting', 'public_speaking'], title: 'Trained MCs and moderators for events', detail: 'English and Mandarin.' }],
      needs: [{ id: 'n_db_venue', type: 'venue', tags: ['debate'], title: 'Rooms for a 16-team tournament', detail: '8 rooms on one Saturday.' }] },

    { id: 'music', name: 'Music Club', short: 'Music', emoji: '🎸', color: '#9333ea', category: 'arts', tags: ['music', 'culture'], members: 66, founded: 2014,
      intro: 'Bands, choir and the twice-yearly concert. Owns a sound system.',
      structure: [{ dept: 'Bands', duties: 'Rehearsals and gigs', size: 20 }, { dept: 'Production', duties: 'Sound, stage, lights', size: 5 }],
      recruitment: { open: true, from: d(-1), to: d(14), process: 'Audition or crew interview', roles: [{ id: 'mu_crew', title: 'Stage & Sound Crew', dept: 'Production', tags: ['music', 'event_planning'], requirements: 'No experience needed', commitment: 'Concert weeks' }] },
      commitment: { hoursPerWeek: 4, fee: 30, peak: 'Concert month', eventsPerSem: 3 },
      achievements: ['Concert with 450 audience (2025)'],
      reviews: [{ year: 2025, dept: 'Bands', rating: 4, workload: 3, text: 'Rehearsal rooms are always busy; book early.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_mu_sound', type: 'equipment', tags: ['music'], title: 'PA sound system with an operator', detail: 'For events up to 400 people.' }, { id: 'o_mu_perf', type: 'people', tags: ['music', 'culture'], title: 'Live performers for opening acts', detail: '15-minute sets.' }],
      needs: [{ id: 'n_mu_pub', type: 'people', tags: ['design', 'marketing'], title: 'Publicity help for the concert', detail: 'Poster and reels.' }, { id: 'n_mu_photo', type: 'people', tags: ['photography', 'video'], title: 'Concert photographer and videographer', date: d(next(5, 16)), detail: 'Friday night.' }] },

    { id: 'volunteer', name: 'Community Service Club', short: 'CSC', emoji: '🤝', color: '#e11d48', category: 'service', tags: ['volunteering', 'environment'], members: 120, founded: 2013,
      intro: 'Weekly volunteering: tutoring, food banks, beach clean-ups. Tracks volunteer hours for certificates.',
      structure: [{ dept: 'Projects', duties: 'Runs volunteer projects', size: 16 }, { dept: 'Partners', duties: 'NGO relations', size: 5 }],
      recruitment: { open: true, from: d(-30), to: d(30), process: 'Sign up any time', roles: [{ id: 'vo_vol', title: 'Volunteer', dept: 'Projects', tags: ['volunteering'], requirements: 'None', commitment: 'Flexible' }] },
      commitment: { hoursPerWeek: 2, fee: 0, peak: 'None', eventsPerSem: 12 },
      achievements: ['3,100 volunteer hours logged in 2025'],
      reviews: [{ year: 2026, dept: 'Projects', rating: 5, workload: 2, text: 'Totally flexible, and the hours certificate helped my scholarship application.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_vo_pool', type: 'people', tags: ['volunteering', 'event_planning'], title: 'Volunteer pool of 60+ students', detail: 'For charity events.' }],
      needs: [{ id: 'n_vo_transport', type: 'equipment', tags: ['volunteering'], title: 'Van or bus for a beach clean-up', detail: '30 people.' }] },

    { id: 'entre', name: 'Entrepreneurship Club', short: 'E-Club', emoji: '🚀', color: '#f59e0b', category: 'academic', tags: ['entrepreneurship', 'marketing', 'coding', 'career'], members: 58, founded: 2019,
      intro: 'Pitch nights, founder talks and incubator visits. Helps students turn ideas into teams.',
      structure: [{ dept: 'Programmes', duties: 'Pitch nights and bootcamps', size: 8 }, { dept: 'Network', duties: 'Founders and investors', size: 4 }],
      recruitment: { open: true, from: d(-4), to: d(18), process: 'Form + chat', roles: [{ id: 'en_prog', title: 'Programme Executive', dept: 'Programmes', tags: ['entrepreneurship', 'event_planning'], requirements: 'Interest in startups', commitment: '3 h/week' }] },
      commitment: { hoursPerWeek: 3, fee: 10, peak: 'Pitch night', eventsPerSem: 5 },
      achievements: ['2 student startups incubated (2025)'],
      reviews: [{ year: 2026, dept: 'Programmes', rating: 4, workload: 3, text: 'Good founder network, still a young club so processes change often.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_en_founders', type: 'people', tags: ['entrepreneurship', 'career'], title: 'Founder mentors and incubator contacts', detail: 'Intro to 4 incubators.' }],
      needs: [{ id: 'n_en_dev', type: 'people', tags: ['coding', 'design'], title: 'Developers and designers for student startup teams', detail: 'Equity-free, portfolio projects.' }] },

    { id: 'outdoor', name: 'Hiking & Outdoor Club', short: 'Outdoor', emoji: '🥾', color: '#15803d', category: 'sports', tags: ['outdoor', 'sports', 'environment'], members: 64, founded: 2018,
      intro: 'Monthly hikes and camping trips around the region. Safety-first, beginners welcome.',
      structure: [{ dept: 'Trips', duties: 'Routes and safety', size: 8 }, { dept: 'Gear', duties: 'Equipment loans', size: 3 }],
      recruitment: { open: true, from: d(-15), to: d(15), process: 'Join a beginner hike', roles: [{ id: 'od_lead', title: 'Trip Assistant', dept: 'Trips', tags: ['outdoor', 'event_planning'], requirements: 'Done 2 hikes with us', commitment: '1 trip/month' }] },
      commitment: { hoursPerWeek: 1, fee: 20, peak: 'Semester break', eventsPerSem: 5 },
      achievements: ['14 trips with zero incidents (2025)'],
      reviews: [{ year: 2026, dept: 'Trips', rating: 5, workload: 1, text: 'Low commitment, high reward. Start early on hike days!' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_od_gear', type: 'equipment', tags: ['outdoor'], title: 'Tents, stoves and first-aid kits for loan', detail: 'For any outdoor event.' }],
      needs: [{ id: 'n_od_firstaid', type: 'people', tags: ['volunteering'], title: 'First-aid trainer for trip leaders', detail: '1 session.' }] },

    { id: 'csa', name: 'Chinese Culture Society', short: 'CCS', emoji: '🏮', color: '#dc2626', category: 'culture', tags: ['culture', 'music', 'dance', 'language'], members: 150, founded: 2014,
      intro: 'Festivals, calligraphy and cultural performances. Runs the Mid-Autumn and Lunar New Year nights.',
      structure: [{ dept: 'Festivals', duties: 'Big cultural nights', size: 20 }, { dept: 'Arts', duties: 'Calligraphy, dance, lion dance', size: 15 }],
      recruitment: { open: false, from: d(60), to: d(70), process: 'Form', roles: [{ id: 'cs_fest', title: 'Festival Crew', dept: 'Festivals', tags: ['culture', 'event_planning'], requirements: 'None', commitment: 'Festival months' }] },
      commitment: { hoursPerWeek: 3, fee: 15, peak: 'Festival months', eventsPerSem: 4 },
      achievements: ['Mid-Autumn night with 800 guests (2025)'],
      reviews: [{ year: 2025, dept: 'Festivals', rating: 4, workload: 4, text: 'Festival month is intense, the rest of the year is relaxed.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_cc_perf', type: 'people', tags: ['culture', 'dance', 'music'], title: 'Cultural performances (lion dance, guzheng, dance)', detail: 'For opening ceremonies.' }, { id: 'o_cc_deco', type: 'equipment', tags: ['culture'], title: 'Lanterns and festival decorations', detail: 'Lend for free.' }],
      needs: [{ id: 'n_cc_sponsor', type: 'sponsor', tags: ['culture', 'finance'], title: 'Sponsor for Lunar New Year night', detail: 'RM 2,500.' }] },

    { id: 'makers', name: 'Campus Makers Club', short: 'Makers', emoji: '🛠️', color: '#7c5cff', category: 'tech', tags: ['robotics', 'coding', 'design'], members: 41, founded: 2021,
      intro: 'Makerspace club: 3D printing, robotics kits and repair cafés.',
      structure: [{ dept: 'Lab', duties: 'Runs the makerspace', size: 6 }, { dept: 'Projects', duties: 'Robotics and builds', size: 10 }],
      recruitment: { open: true, from: d(-6), to: d(20), process: 'Visit the lab', roles: [{ id: 'mk_lab', title: 'Lab Assistant', dept: 'Lab', tags: ['robotics'], requirements: 'Curious, careful', commitment: '2 h/week' }] },
      commitment: { hoursPerWeek: 2, fee: 10, peak: 'Robotics demo day', eventsPerSem: 4 },
      achievements: ['Repair café fixed 70 items (2025)'],
      reviews: [{ year: 2026, dept: 'Lab', rating: 5, workload: 2, text: 'Small, friendly, hands-on.' }],
      qa: [], interviewTips: [],
      offers: [{ id: 'o_mk_print', type: 'equipment', tags: ['robotics', 'design'], title: '3D printing for trophies, props and prototypes', detail: 'Material cost only.' }],
      needs: [{ id: 'n_mk_sponsor', type: 'sponsor', tags: ['robotics', 'career'], title: 'Sponsor for robotics kits', detail: 'RM 1,200.' }] }
  ];

  /* ---------------- students ---------------- */
  const S = (id, name, avatar, programme, year, skills, interests, goals, extra = {}) => ({ id, name, avatar, programme, year, skills: skills.map(([tag, level]) => ({ tag, level })), interests, goals, availability: extra.availability || ['weekday_evening', 'weekend'], openToShortTerm: extra.open !== false, bio: extra.bio || '', clubs: extra.clubs || [], experiences: extra.experiences || [], portfolio: extra.portfolio || [], friends: extra.friends || [], rating: extra.rating || null, hoursVolunteered: extra.hours || 0 });
  const students = [
    S('s_aisha', 'Aisha Rahman', '🦊', 'accounting', 2, [['photography', 3], ['data', 2], ['accounting', 2], ['writing', 1]], ['investment', 'photography', 'outdoor'], ['investment', 'research', 'career'], {
      bio: 'Accounting student who wants to move into investment research. Shoots street photography on weekends.',
      clubs: [{ clubId: 'photo', role: 'Assignment Photographer', from: '2025-09', to: null }, { clubId: 'volunteer', role: 'Volunteer', from: '2025-02', to: null }],
      experiences: [{ type: 'event', title: 'Photographed the inter-faculty futsal final', org: 'sports', date: d(-60), outcome: '180 photos delivered, 12 used on the club Instagram', hours: 4 },
        { type: 'competition', title: 'Accounting quiz challenge', org: null, date: d(-120), outcome: 'Top 10 of 64 teams', hours: 6 },
        { type: 'volunteer', title: 'Tutoring at a community learning centre', org: 'volunteer', date: d(-30), outcome: 'Tutored 6 primary students in maths', hours: 24 },
        { type: 'project', title: 'Exhibition photo series "Campus at 6am"', org: 'photo', date: d(-45), outcome: '8 prints shown at the PhotoSoc exhibition', hours: 15 }],
      portfolio: [{ title: 'Campus at 6am (photo series)', kind: 'photography' }, { title: 'Excel model: café break-even', kind: 'data' }],
      friends: ['s_wei', 's_priya', 's_daniel', 's_mei'], hours: 24, rating: 4.8 }),
    S('s_wei', 'Lim Wei Jie', '🐼', 'cs', 3, [['coding', 3], ['ai', 2], ['video', 2]], ['ai', 'entrepreneurship', 'gaming'], ['career', 'entrepreneurship'], { clubs: [{ clubId: 'cs', role: 'Tech Crew lead', from: '2024-09', to: null }], experiences: [{ type: 'event', title: 'Ran the livestream for the Music Club concert', org: 'music', date: d(-50), outcome: '1,200 live viewers', hours: 6 }], friends: ['s_aisha', 's_jun'], rating: 4.9 }),
    S('s_priya', 'Priya Nair', '🐙', 'communication', 2, [['video', 3], ['photography', 2], ['writing', 2]], ['video', 'culture', 'music'], ['career'], { clubs: [{ clubId: 'film', role: 'Editor', from: '2025-09', to: null }], experiences: [{ type: 'project', title: 'Edited the campus news episode 4', org: 'film', date: d(-20), outcome: '3,400 views', hours: 10 }], friends: ['s_aisha'], rating: 4.7 }),
    S('s_daniel', 'Daniel Ong', '🦉', 'finance', 3, [['investment', 3], ['data', 3], ['public_speaking', 2]], ['investment', 'consulting'], ['career', 'investment'], { clubs: [{ clubId: 'fis', role: 'Head of Research', from: '2025-03', to: null }], friends: ['s_aisha', 's_sofia'], rating: 4.6, availability: ['weekday_evening'] }),
    S('s_mei', 'Chen Mei', '🐰', 'design', 2, [['design', 3], ['marketing', 2], ['photography', 1]], ['design', 'culture'], ['career'], { clubs: [{ clubId: 'design', role: 'Studio Designer', from: '2025-09', to: null }], experiences: [{ type: 'project', title: 'Branding for the Music Club concert', org: 'music', date: d(-55), outcome: 'Poster + 6 social templates', hours: 12 }], friends: ['s_aisha'], rating: 4.9 }),
    S('s_jun', 'Tan Jun Hao', '🐻', 'engineering', 2, [['robotics', 3], ['coding', 2], ['event_planning', 1]], ['robotics', 'sports'], ['research'], { clubs: [{ clubId: 'makers', role: 'Lab Assistant', from: '2025-09', to: null }], friends: ['s_wei'], rating: 4.5 }),
    S('s_sofia', 'Sofia Hassan', '🦄', 'business', 3, [['consulting', 3], ['public_speaking', 3], ['marketing', 2]], ['consulting', 'entrepreneurship'], ['career'], { clubs: [{ clubId: 'bcc', role: 'President', from: '2025-03', to: null }], friends: ['s_daniel'], rating: 4.8, availability: ['weekday_evening'] }),
    S('s_arjun', 'Arjun Pillai', '🐯', 'cs', 1, [['coding', 2], ['photography', 2], ['video', 1]], ['coding', 'photography', 'sports'], ['career'], { friends: ['s_wei'], rating: null, availability: ['weekend'] }),
    S('s_nurul', 'Nurul Izzah', '🐨', 'communication', 3, [['hosting', 3], ['public_speaking', 3], ['writing', 2]], ['debate', 'culture'], ['career'], { clubs: [{ clubId: 'debate', role: 'MC team lead', from: '2024-09', to: null }], experiences: [{ type: 'event', title: 'MC for the Chinese Culture Society Mid-Autumn night', org: 'csa', date: d(-70), outcome: '800 guests, bilingual hosting', hours: 5 }], rating: 4.9 }),
    S('s_kai', 'Kai Yong', '🐧', 'economics', 2, [['data', 2], ['investment', 2], ['writing', 2]], ['investment', 'research'], ['research', 'career'], { clubs: [{ clubId: 'fis', role: 'Research Analyst', from: '2025-09', to: null }], friends: ['s_daniel'], rating: 4.4 }),
    S('s_hana', 'Hana Lee', '🐱', 'design', 1, [['design', 2], ['photography', 2], ['video', 2]], ['design', 'video', 'music'], ['career'], { availability: ['weekend', 'weekday_evening'], rating: null }),
    S('s_omar', 'Omar Farid', '🦁', 'business', 2, [['event_planning', 3], ['marketing', 2], ['sports', 2]], ['sports', 'entrepreneurship'], ['career'], { clubs: [{ clubId: 'sports', role: 'Operations Head', from: '2025-09', to: null }], rating: 4.6 }),
    S('s_lina', 'Lina Wong', '🐝', 'chinese', 2, [['writing', 3], ['language', 3], ['culture', 2]], ['culture', 'writing'], ['research'], { clubs: [{ clubId: 'csa', role: 'Arts Secretary', from: '2025-09', to: null }], rating: 4.5 }),
    S('s_ravi', 'Ravi Kumar', '🐺', 'accounting', 3, [['accounting', 3], ['data', 3], ['finance', 2]], ['investment', 'consulting'], ['career'], { clubs: [{ clubId: 'bcc', role: 'Competition Lead', from: '2025-09', to: null }], rating: 4.7, availability: ['weekday_evening', 'weekend'] }),
    S('s_zara', 'Zara Ahmad', '🦋', 'communication', 1, [['photography', 2], ['writing', 1], ['hosting', 1]], ['photography', 'volunteering'], ['career'], { availability: ['weekend'], rating: null }),
    S('s_ming', 'Ho Ming', '🐲', 'cs', 2, [['coding', 3], ['data', 2], ['design', 1]], ['ai', 'gaming', 'entrepreneurship'], ['entrepreneurship'], { rating: 4.3 }),
    S('s_amir', 'Amir Hakim', '🐆', 'engineering', 3, [['video', 3], ['photography', 3], ['music', 1]], ['video', 'sports', 'outdoor'], ['career'], { clubs: [{ clubId: 'film', role: 'Director of Photography', from: '2024-09', to: null }], experiences: [{ type: 'event', title: 'Livestreamed the badminton cup final', org: 'sports', date: d(-90), outcome: '900 live viewers', hours: 5 }], rating: 4.8, availability: ['weekend', 'weekday_evening'] }),
    S('s_grace', 'Grace Teo', '🐣', 'finance', 1, [['data', 1], ['writing', 1]], ['investment', 'volunteering'], ['investment', 'career'], { rating: null })
  ];

  /* ---------------- events ---------------- */
  let eid = 0;
  const E = (o) => ({ id: `ev${++eid}`, interested: [], registered: 0, reviews: [], source: { type: 'official' }, fee: 0, ...o });
  const events = [
    E({ title: 'Stock-Pitch Challenge: Final', clubId: 'fis', category: 'competition', date: d(next(4, 12)), start: '19:00', end: '21:30', venue: 'Lecture Theatre', capacity: 180, registered: 96, deadline: d(next(4, 12) - 3), tags: ['investment', 'finance', 'public_speaking'], description: 'Eight teams pitch one stock each to a panel of analysts. Audience vote included.', interested: ['s_daniel', 's_kai'] }),
    E({ title: 'Valuation Bootcamp (3 evenings)', clubId: 'fis', category: 'workshop', date: d(next(2, 5)), start: '19:00', end: '21:00', venue: 'Seminar Room', capacity: 40, registered: 31, deadline: d(next(2, 5) - 2), tags: ['investment', 'data', 'finance'], description: 'DCF, comparables and a real company case. Bring a laptop with Excel.', interested: ['s_kai', 's_grace'] }),
    E({ title: 'Inside an Investment Bank – alumni talk', clubId: 'fis', category: 'career', date: d(next(3, 9)), start: '18:30', end: '20:00', venue: 'Lecture Theatre', capacity: 150, registered: 77, deadline: d(next(3, 9) - 1), tags: ['career', 'finance', 'investment'], description: 'Two alumni analysts on what the job is really like and how they got in.', source: { type: 'public', by: 'FIS Instagram', note: 'Aggregated from a public post with permission' }, interested: ['s_daniel'] }),
    E({ title: 'Case Competition Practice Round', clubId: 'bcc', category: 'competition', date: d(next(6, 3)), start: '10:00', end: '16:00', venue: 'Seminar Room', capacity: 36, registered: 28, deadline: d(next(6, 3) - 2), tags: ['consulting', 'data', 'public_speaking'], description: 'Teams of 4 solve a retail case, judged by alumni consultants.' }),
    E({ title: 'Campus Hackathon 2026', clubId: 'cs', category: 'competition', date: d(next(6, 24)), start: '09:00', end: '21:00', venue: 'Multipurpose Hall', capacity: 200, registered: 132, deadline: d(next(6, 24) - 7), tags: ['coding', 'ai', 'design', 'entrepreneurship'], description: '24 hours to build something useful for campus. Mixed teams of coders, designers and business students.', interested: ['s_wei', 's_ming', 's_jun'] }),
    E({ title: 'Intro to AI Agents workshop', clubId: 'cs', category: 'workshop', date: d(next(3, 2)), start: '19:00', end: '21:00', venue: 'Seminar Room', capacity: 40, registered: 38, deadline: d(next(3, 2) - 1), tags: ['ai', 'coding'], description: 'Build a tiny agent that calls tools. No experience needed.', interested: ['s_ming'] }),
    E({ title: 'Golden-hour Photowalk', clubId: 'photo', category: 'workshop', date: d(next(0, 4)), start: '17:30', end: '19:30', venue: 'Outdoor Plaza', capacity: 30, registered: 19, deadline: d(next(0, 4) - 1), tags: ['photography'], description: 'Walk the campus at sunset with mentors. Phones welcome.', interested: ['s_zara', 's_hana'] }),
    E({ title: 'Lightroom Editing Night', clubId: 'photo', category: 'workshop', date: d(next(2, 13)), start: '19:30', end: '21:30', venue: 'Library Discussion Area', capacity: 25, registered: 12, deadline: d(next(2, 13) - 1), tags: ['photography', 'design'], description: 'Bring 5 RAW or phone photos and learn a full edit.' }),
    E({ title: 'Futsal Inter-Faculty Final', clubId: 'sports', category: 'sports', date: d(next(6, 10)), start: '18:00', end: '21:00', venue: 'Sports Complex', capacity: 300, registered: 0, deadline: null, tags: ['sports'], description: 'The final of the 24-team tournament. Free entry, livestream planned (crew still needed).', interested: ['s_omar', 's_arjun', 's_amir'] }),
    E({ title: 'Badminton Doubles Cup', clubId: 'sports', category: 'sports', date: d(next(0, 17)), start: '09:00', end: '17:00', venue: 'Sports Complex', capacity: 96, registered: 74, deadline: d(next(0, 17) - 5), fee: 10, tags: ['sports'], description: 'Doubles, three skill brackets.' }),
    E({ title: 'Winter Concert: Unplugged', clubId: 'music', category: 'performance', date: d(next(5, 16)), start: '20:00', end: '22:00', venue: 'Multipurpose Hall', capacity: 400, registered: 210, deadline: d(next(5, 16) - 1), tags: ['music'], description: 'Acoustic sets by 7 campus bands.', interested: ['s_priya', 's_hana'] }),
    E({ title: 'Beach Clean-up Day', clubId: 'volunteer', category: 'volunteer', date: d(next(6, 18)), start: '07:00', end: '12:00', venue: 'Off-campus (bus from main gate)', capacity: 40, registered: 22, deadline: d(next(6, 18) - 4), tags: ['volunteering', 'environment', 'outdoor'], description: 'Bus provided. Counts as 5 volunteer hours.', interested: ['s_aisha', 's_zara'] }),
    E({ title: 'Weekend Tutoring Programme', clubId: 'volunteer', category: 'volunteer', date: d(next(6, 2)), start: '09:00', end: '12:00', venue: 'Off-campus learning centre', capacity: 20, registered: 14, deadline: d(next(6, 2) - 1), tags: ['volunteering', 'language'], description: 'Tutor primary students in English or maths. Weekly.' }),
    E({ title: 'Startup Pitch Night', clubId: 'entre', category: 'competition', date: d(next(3, 20)), start: '19:00', end: '22:00', venue: 'Lecture Theatre', capacity: 150, registered: 61, deadline: d(next(3, 20) - 5), tags: ['entrepreneurship', 'marketing'], description: '10 student teams pitch to founders. Teams still recruiting developers and designers.', interested: ['s_ming', 's_sofia'] }),
    E({ title: 'Sunrise Hike to the Waterfall', clubId: 'outdoor', category: 'social', date: d(next(0, 11)), start: '06:30', end: '13:00', venue: 'Off-campus trail', capacity: 25, registered: 25, deadline: d(next(0, 11) - 3), fee: 15, tags: ['outdoor', 'sports'], description: 'Beginner-friendly 6 km trail. Full – waitlist open.', interested: ['s_aisha', 's_amir'] }),
    E({ title: 'Lunar New Year Night', clubId: 'csa', category: 'culture', date: d(next(5, 38)), start: '19:00', end: '22:00', venue: 'Outdoor Plaza', capacity: 800, registered: 180, deadline: d(next(5, 38) - 3), tags: ['culture', 'music', 'dance'], description: 'Lion dance, food stalls, lantern riddles.', interested: ['s_lina', 's_mei'] }),
    E({ title: 'Calligraphy for Beginners', clubId: 'csa', category: 'workshop', date: d(next(1, 6)), start: '19:00', end: '21:00', venue: 'Seminar Room', capacity: 24, registered: 9, deadline: d(next(1, 6) - 1), tags: ['culture', 'design'], description: 'All materials provided.' }),
    E({ title: 'Model UN Training Day', clubId: 'debate', category: 'workshop', date: d(next(6, 9)), start: '10:00', end: '16:00', venue: 'Seminar Room', capacity: 40, registered: 18, deadline: d(next(6, 9) - 2), tags: ['debate', 'public_speaking'], description: 'Rules of procedure, position papers and a mini-simulation.' }),
    E({ title: 'Repair Café', clubId: 'makers', category: 'volunteer', date: d(next(3, 7)), start: '14:00', end: '17:00', venue: 'Multipurpose Hall', capacity: 60, registered: 20, deadline: null, tags: ['robotics', 'environment', 'volunteering'], description: 'Bring broken gadgets, we fix them together.' }),
    E({ title: 'Career Fair: Finance & Consulting', clubId: null, org: 'Career Centre', category: 'career', date: d(next(2, 15)), start: '10:00', end: '16:00', venue: 'Multipurpose Hall', capacity: 600, registered: 240, deadline: d(next(2, 15) - 2), tags: ['career', 'finance', 'consulting', 'accounting'], description: '20 employers, CV clinic, internship interviews on the spot.', interested: ['s_daniel', 's_ravi', 's_sofia'] }),
    E({ title: 'Documentary Screening + Q&A', clubId: 'film', category: 'performance', date: d(next(4, 8)), start: '19:30', end: '21:30', venue: 'Lecture Theatre', capacity: 180, registered: 44, deadline: null, tags: ['video', 'writing'], description: 'Our shortlisted documentary, followed by a Q&A with the crew.', source: { type: 'student', by: 'Priya Nair', note: 'Added from a poster by a student, verified by the club' } }),
    E({ title: 'Design Sprint: Rebrand a Club', clubId: 'design', category: 'workshop', date: d(next(6, 14)), start: '10:00', end: '15:00', venue: 'Library Discussion Area', capacity: 20, registered: 11, deadline: d(next(6, 14) - 2), tags: ['design', 'marketing'], description: 'Teams redesign a real club\'s identity in one day.' }),
    E({ title: 'Mock Investment Competition (student-proposed)', clubId: null, org: 'Student wishes → FIS', category: 'competition', date: d(next(6, 31)), start: '10:00', end: '17:00', venue: 'Seminar Room', capacity: 40, registered: 0, deadline: d(next(6, 31) - 7), tags: ['investment', 'finance'], description: 'Proposed because 6 students asked for it on the wish board. FIS is considering hosting.', source: { type: 'wish', by: 'Wish board', note: 'Created from a demand signal' }, status: 'proposed' }),
    // past events with reviews
    E({ title: 'Mid-Autumn Lantern Night', clubId: 'csa', category: 'culture', date: d(-70), start: '19:00', end: '22:00', venue: 'Outdoor Plaza', capacity: 800, registered: 760, tags: ['culture'], description: 'Lanterns, mooncakes and performances.', reviews: [{ rating: 5, text: 'Best night of the semester.' }, { rating: 4, text: 'Queues for food were long.' }], photos: ['🏮', '🥮', '🎆', '💃'] }),
    E({ title: 'Futsal Group Stage Weekend', clubId: 'sports', category: 'sports', date: d(-60), start: '09:00', end: '18:00', venue: 'Sports Complex', capacity: 300, registered: 220, tags: ['sports'], reviews: [{ rating: 4, text: 'Well run, but no livestream for parents.' }], photos: ['⚽', '🥅', '🏆'] }),
    E({ title: 'Autumn Concert', clubId: 'music', category: 'performance', date: d(-50), start: '20:00', end: '22:00', venue: 'Multipurpose Hall', capacity: 450, registered: 450, tags: ['music'], reviews: [{ rating: 5, text: 'The livestream was great for friends at home.' }], photos: ['🎸', '🎤', '🎶'] }),
    E({ title: 'Coding Night', clubId: 'makers', category: 'workshop', date: d(-5), start: '19:00', end: '22:00', venue: 'Seminar Room', capacity: 30, registered: 28, tags: ['coding'], reviews: [{ rating: 5, text: 'Loved the pair programming.' }, { rating: 3, text: 'Started 15 minutes late.' }], photos: ['💻', '🍕'] })
  ];

  /* ---------------- opportunities ---------------- */
  let oid = 0;
  const O = (o) => ({ id: `op${++oid}`, source: { type: 'official' }, ...o });
  const opportunities = [
    O({ kind: 'competition', title: 'Company Valuation Case Competition', org: 'An audit firm (demo) with FIS', deadline: d(16), commitment: '3 weeks, teams of 3–4', tags: ['investment', 'accounting', 'finance', 'data'], programmes: ['accounting', 'finance', 'economics'], reward: 'RM 3,000 prize + internship interviews', description: 'Value a listed company and present to partners.' }),
    O({ kind: 'role', title: 'Junior Research Analyst – FIS research programme', org: 'Finance & Investment Society', clubId: 'fis', roleId: 'fis_ra', deadline: d(9), commitment: '4–6 h/week, 1 semester', tags: ['investment', 'research', 'data', 'writing'], programmes: [], reward: 'Published research notes, mentor', description: 'Write weekly market notes and one full equity report.' }),
    O({ kind: 'crew', title: 'Photographer for the Stock-Pitch Final', org: 'Finance & Investment Society', clubId: 'fis', needId: 'n_fis_photo', deadline: d(8), commitment: 'One evening, 2.5 h', tags: ['photography'], programmes: [], reward: 'Photo credit + certificate', description: 'Stage and audience photos for the final.' }),
    O({ kind: 'crew', title: 'Livestream crew & photographers – Futsal Final', org: 'Sports Club', clubId: 'sports', needId: 'n_sp_media', deadline: d(6), commitment: 'Saturday evening, 3 h', tags: ['photography', 'video'], programmes: [], reward: 'RM 50 meal allowance + certificate', description: '2 photographers and 1–2 livestream operators.' }),
    O({ kind: 'crew', title: 'MC for the Winter Concert', org: 'Music Club', clubId: 'music', deadline: d(10), commitment: 'Rehearsal + concert night', tags: ['hosting', 'public_speaking', 'music'], programmes: [], reward: 'Certificate', description: 'Bilingual MC preferred.' }),
    O({ kind: 'visit', title: 'Visit to a fintech company', org: 'Career Centre', deadline: d(12), commitment: 'Half day', tags: ['career', 'finance', 'coding'], programmes: ['finance', 'cs', 'accounting'], reward: 'Networking with the product team', description: '30 seats, transport provided.' }),
    O({ kind: 'visit', title: 'Big-4 audit firm office tour', org: 'Career Centre', deadline: d(20), commitment: 'Half day', tags: ['career', 'accounting'], programmes: ['accounting'], reward: 'Talk with graduate recruiters', description: 'For year 2–3 accounting students.' }),
    O({ kind: 'ambassador', title: 'Campus Ambassador – investing app (demo)', org: 'A fintech startup (demo)', deadline: d(25), commitment: '3 h/week, 3 months', tags: ['marketing', 'investment', 'finance'], programmes: [], reward: 'RM 300/month', description: 'Run 2 financial-literacy events on campus.' }),
    O({ kind: 'research', title: 'Research assistant: student spending survey', org: 'School of Accounting & Finance (demo lecturer)', deadline: d(14), commitment: '5 h/week, 8 weeks', tags: ['research', 'data', 'accounting', 'finance'], programmes: ['accounting', 'finance', 'economics'], reward: 'Acknowledged in the paper + reference letter', description: 'Clean survey data in Excel and help write the descriptive section.' }),
    O({ kind: 'research', title: 'AI for sign-language translation – lab volunteers', org: 'Computing lab (demo)', deadline: d(30), commitment: '4 h/week', tags: ['ai', 'coding', 'research'], programmes: ['cs', 'engineering'], reward: 'Co-author opportunity', description: 'Collect and label data, run baselines.' }),
    O({ kind: 'volunteer', title: 'Volunteers for a food bank drive', org: 'Community Service Club', clubId: 'volunteer', deadline: d(5), commitment: 'Saturday morning', tags: ['volunteering'], programmes: [], reward: '4 volunteer hours', description: 'Sort and pack donations.' }),
    O({ kind: 'competition', title: 'Startup Pitch Night – teams need developers', org: 'Entrepreneurship Club', clubId: 'entre', deadline: d(15), commitment: '3 weeks', tags: ['entrepreneurship', 'coding', 'design'], programmes: [], reward: 'Incubator interview for the winner', description: 'Join an existing team as developer or designer.' }),
    O({ kind: 'crew', title: 'Designer for the hackathon brand', org: 'Computer Society', clubId: 'cs', needId: 'n_cs_design', deadline: d(11), commitment: '2 weeks, remote', tags: ['design'], programmes: [], reward: 'Portfolio piece + hackathon T-shirt', description: 'Logo, poster and T-shirt.' }),
    O({ kind: 'competition', title: 'Inter-university Debate Open', org: 'Debate & MUN Society', clubId: 'debate', deadline: d(19), commitment: '2 days', tags: ['debate', 'public_speaking'], programmes: [], reward: 'Travel covered', description: 'Teams of 2, training provided.' }),
    O({ kind: 'role', title: 'Tech Crew (livestream & AV)', org: 'Computer Society', clubId: 'cs', roleId: 'cs_crew', deadline: d(12), commitment: '2–4 h/week', tags: ['video', 'coding'], programmes: [], reward: 'Training on pro AV gear', description: 'Run livestreams for campus events.' }),
    O({ kind: 'ambassador', title: 'Sustainability ambassador', org: 'Campus green office (demo)', deadline: d(-3), commitment: '2 h/week', tags: ['environment', 'volunteering'], programmes: [], reward: 'Certificate', description: 'Closed: deadline passed (shown to test filtering).' })
  ];

  /* ---------------- projects (student-initiated) ---------------- */
  const projects = [
    { id: 'pj1', title: 'Team for the Company Valuation Case Competition', owner: 's_ravi', status: 'recruiting', deadline: d(14), tags: ['investment', 'accounting', 'data', 'design'], description: 'Two accounting students looking for a CS student (to automate data pulls) and a designer (for the deck).', needs: [{ role: 'Data / Python', tags: ['coding', 'data'], filled: null }, { role: 'Slide designer', tags: ['design'], filled: null }], members: ['s_ravi', 's_grace'] },
    { id: 'pj2', title: 'Campus documentary: "First-Year Nights"', owner: 's_priya', status: 'recruiting', deadline: d(30), tags: ['video', 'photography', 'writing'], description: 'A 10-minute documentary about first-year life. Need a camera operator, an editor and 5 interviewees.', needs: [{ role: 'Camera operator', tags: ['video', 'photography'], filled: null }, { role: 'Interviewees (5)', tags: ['writing'], filled: null }, { role: 'Second editor', tags: ['video'], filled: 's_amir' }], members: ['s_priya', 's_amir'] },
    { id: 'pj3', title: 'Lost & Found web app for campus', owner: 's_ming', status: 'recruiting', deadline: d(40), tags: ['coding', 'design'], description: 'Simple app to post found items. Need a UI designer.', needs: [{ role: 'UI designer', tags: ['design'], filled: null }], members: ['s_ming'] },
    { id: 'pj4', title: 'Survey: how students find campus events', owner: 's_kai', status: 'recruiting', deadline: d(21), tags: ['research', 'data', 'writing'], description: 'Short survey + report for the Student Council. Need 2 people to run interviews.', needs: [{ role: 'Interviewer', tags: ['writing', 'public_speaking'], filled: null }], members: ['s_kai'] },
    { id: 'pj5', title: 'Weekend hiking group (student-run)', owner: 's_amir', status: 'active', deadline: null, tags: ['outdoor'], description: 'Informal group for easy weekend hikes, started from the wish board.', needs: [], members: ['s_amir', 's_aisha'] }
  ];

  /* ---------------- wishes (demand discovery) ---------------- */
  let wid = 0;
  const W = (text, by, tag) => ({ id: `w${++wid}`, text, by, at: d(-((wid * 7) % 20)), tag });
  const wishes = [
    W('Excel financial modelling workshop please!', 's_grace'), W('I want to learn financial modelling in Excel', 's_kai'), W('Can someone teach Excel modelling for case comps?', 's_ravi'), W('Excel for finance beginners', 's_aisha'), W('Financial modelling bootcamp', 's_zara'), W('想学 Excel 财务建模', 's_lina'), W('Excel modelling + valuation basics', 's_daniel'), W('Spreadsheet modelling class for non-finance students', 's_hana'), W('financial modeling workshop on weekends', 's_omar'),
    W('Weekend hiking trips for beginners', 's_aisha'), W('Easy hikes on Saturdays', 's_zara'), W('周末想去徒步', 's_lina'), W('Group for waterfall hikes', 's_amir'), W('Sunrise hike please', 's_hana'), W('Hiking club with no fitness requirement', 's_grace'), W('Outdoor trips on weekends', 's_arjun'),
    W('Mock investment / trading competition', 's_kai'), W('Stock trading simulation competition', 's_daniel'), W('模拟投资比赛', 's_grace'), W('Paper-trading league for students', 's_aisha'), W('Investment competition for beginners', 's_ravi'), W('Mock portfolio challenge', 's_wei'),
    W('Learn video editing (Premiere / CapCut)', 's_zara'), W('Video editing class', 's_arjun'), W('Short-form video workshop', 's_omar'), W('想学剪辑', 's_mei'), W('Editing for reels', 's_hana'),
    W('Board game night', 's_wei'), W('Board games every Friday', 's_jun'), W('Tabletop games meetup', 's_ming'),
    W('Public speaking practice group', 's_grace')
  ];

  /* ---------------- applications for the demo student ---------------- */
  const applications = [
    { id: 'ap1', studentId: 's_aisha', clubId: 'fis', roleId: 'fis_ra', status: 'interview', updated: d(-2), next: `Interview on ${d(3)} 18:00 – prepare a 2-minute stock pitch` },
    { id: 'ap2', studentId: 's_aisha', clubId: 'cs', roleId: 'cs_crew', status: 'applied', updated: d(-1), next: 'Waiting for the coding task' }
  ];

  /* ---------------- collaborations ---------------- */
  const collabs = [
    { id: 'cb1', from: 'sports', to: 'photo', title: 'Futsal final: photography in exchange for photo credit and a showcase at the exhibition', status: 'proposed', date: d(-1) },
    { id: 'cb2', from: 'fis', to: 'bcc', title: 'Joint valuation + case workshop series', status: 'agreed', date: d(-12) },
    { id: 'cb3', from: 'cs', to: null, title: 'Looking for a club to co-host an "AI for business" panel', status: 'open', date: d(-4) }
  ];

  /* ---------------- club memory (archives) ---------------- */
  const archive = [
    { id: 'ar1', clubId: 'sports', year: 2025, kind: 'event_report', title: 'Futsal tournament 2025 – report', tags: ['sports', 'event_planning'], body: 'Ran 24 teams over 3 weekends. Budget RM 1,800, actual RM 1,640. Referees booked 4 weeks ahead through the state futsal association. Biggest problem: no media crew, so no livestream and few photos. Next year: ask Photography Society and the CompSoc Tech Crew at least 3 weeks before the final.' },
    { id: 'ar2', clubId: 'sports', year: 2025, kind: 'sponsor', title: 'Jersey sponsor – how we got it', tags: ['sponsor'], body: 'A local sports shop (demo) sponsored 24 sets of bibs worth RM 900 in exchange for a banner at the court and 3 Instagram posts. Contact was made through the shop owner whose son is an alumnus. Sponsorship letter template is in the handover folder. Send the letter 6 weeks before.' },
    { id: 'ar3', clubId: 'sports', year: 2024, kind: 'lesson', title: 'Lessons: match-day operations', tags: ['event_planning'], body: 'Always book first-aid 2 weeks ahead. Water ran out at 3pm in 2024 – budget 2 bottles per player. Check-in by team captain, not by player, cuts queues by half.' },
    { id: 'ar4', clubId: 'sports', year: 2025, kind: 'vendor', title: 'Vendors used', tags: ['vendor'], body: 'Trophies: Makers Club 3D-printed trophies (RM 8 each, cheaper than shop trophies at RM 35). Water: campus mart, order 3 days ahead. Referees: state association, RM 50 per match.' },
    { id: 'ar5', clubId: 'sports', year: 2025, kind: 'handover', title: '2025 committee handover note', tags: ['handover'], body: 'President 2025: (demo). Operations head: Omar. Court booking login is with the operations head. Unfinished: livestream kit – talk to CompSoc. Bank account signatories must be updated within 2 weeks of the new committee.' },
    { id: 'ar6', clubId: 'fis', year: 2025, kind: 'event_report', title: 'Stock-pitch challenge 2025 – report', tags: ['investment'], body: '16 teams registered, 8 reached the final. Judges: 2 alumni, 1 lecturer. Budget RM 1,200 (prizes RM 700). Sponsor: a bank (demo) paid the prize pool after we showed 2024 attendance numbers (150). Lesson: open registration 4 weeks before; 2 weeks was too short.' },
    { id: 'ar7', clubId: 'fis', year: 2024, kind: 'sponsor', title: 'How we pitch sponsors', tags: ['sponsor', 'finance'], body: 'Lead with audience numbers and past photos. Banks care about graduate recruitment, so offer a 10-minute recruitment slot. Never promise logo placement on certificates without checking university rules.' },
    { id: 'ar8', clubId: 'fis', year: 2025, kind: 'lesson', title: 'Research programme: what went wrong', tags: ['research'], body: 'Weekly notes slipped in exam weeks. Switch to bi-weekly in weeks 12–14. Pair every new analyst with a senior for the first 3 notes.' },
    { id: 'ar9', clubId: 'makers', year: 2025, kind: 'event_report', title: 'Coding night – post-event report', tags: ['coding'], body: '28 registered, 24 checked in. Pizza RM 180, posters RM 25. Feedback 4.3/5. Started 15 minutes late because the room was locked – get the key the day before.' },
    { id: 'ar10', clubId: 'csa', year: 2025, kind: 'event_report', title: 'Mid-Autumn night 2025', tags: ['culture'], body: '760 guests. Food stall queues were long: next year use 6 stalls instead of 4 and pre-sold tokens. MC from Debate Society was excellent (bilingual). Lantern supplier: wholesale market, order 5 weeks ahead.' },
    { id: 'ar11', clubId: 'music', year: 2025, kind: 'lesson', title: 'Concert livestream', tags: ['video', 'music'], body: 'CompSoc Tech Crew ran the livestream (1,200 viewers). Needed a wired network at the hall – request from IT office 10 days before.' }
  ];

  return { version: VERSION, generatedFor: today, persona: { studentId: 's_aisha', clubId: 'sports' }, clubs, students, events, opportunities, projects, wishes, applications, collabs, archive, contributions: [] };
}

module.exports = { build, VERSION };
