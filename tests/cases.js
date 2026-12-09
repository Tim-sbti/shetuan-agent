'use strict';
// Test cases. "today" is fixed at 2026-12-08 (a Tuesday) so relative dates are deterministic.
// All events, names and receipts are fictional.

const TODAY = '2026-12-08';

// Each parse case lists the fields to check. Flags not listed are expected to be false.
const PARSE = [
  { id: 'P01', text: 'Python workshop for 60 students on 15 Jan, 2-5pm in the lecture theatre, budget RM800, with snacks', exp: { type: 'workshop', date: '2027-01-15', startTime: '14:00', endTime: '17:00', attendees: 60, budget: 800, venueId: 'lt', food: true } },
  { id: 'P02', text: '下周五晚上7点在多功能厅办中秋晚会，大概200人，预算2000，有月饼', exp: { type: 'cultural', date: '2026-12-18', startTime: '19:00', attendees: 200, budget: 2000, venueId: 'hall', food: true } },
  { id: 'P03', text: 'Badminton tournament next Saturday at the sports complex, 64 players, RM 500, sponsor from a local shop', exp: { type: 'sports', date: '2026-12-19', attendees: 64, budget: 500, venueId: 'sport', sponsorship: true } },
  { id: 'P04', text: 'Field trip to a tech company in KL on 10/1 for 30 members', exp: { type: 'trip', date: '2027-01-10', attendees: 30, offCampus: true, venueId: null } },
  { id: 'P05', text: 'Career talk with an alumni guest speaker on 2026-12-30 at 3pm, 100 pax, lecture hall', exp: { type: 'talk', date: '2026-12-30', startTime: '15:00', attendees: 100, venueId: 'lt', externalGuests: true } },
  { id: 'P06', text: 'Hackathon on 20 February 2027 for 80 participants, budget RM 1.5k, pizza dinner, sponsored by a tech firm', exp: { type: 'competition', date: '2027-02-20', attendees: 80, budget: 1500, food: true, sponsorship: true } },
  { id: 'P07', text: '明天下午3点在图书馆办读书分享会，20人', exp: { type: 'talk', date: '2026-12-09', startTime: '15:00', attendees: 20, venueId: 'lib' } },
  { id: 'P08', text: 'Open mic night this Saturday 8pm at the outdoor plaza, around 150 people, RM 300', exp: { type: 'performance', date: '2026-12-12', startTime: '20:00', attendees: 150, budget: 300, venueId: 'plaza' } },
  { id: 'P09', text: '两周后办一场篮球赛，体育馆，48名球员，预算600马币', exp: { type: 'sports', date: '2026-12-22', attendees: 48, budget: 600, venueId: 'sport' } },
  { id: 'P10', text: 'Recruitment booth on 12 Jan 2027 10am-4pm at the plaza, RM 200 for flyers', exp: { type: 'recruitment', date: '2027-01-12', startTime: '10:00', endTime: '16:00', budget: 200, venueId: 'plaza' } },
  { id: 'P11', text: 'Charity bake sale fundraiser on Friday, 2pm, 50 volunteers, budget RM 250', exp: { type: 'charity', date: '2026-12-11', startTime: '14:00', attendees: 50, budget: 250 } },
  { id: 'P12', text: 'Movie night for 40 members in the seminar room on 18 Dec at 7:30pm with popcorn and drinks', exp: { type: 'social', date: '2026-12-18', startTime: '19:30', attendees: 40, venueId: 'room', food: true } },
  { id: 'P13', text: '下下周六上午9点到12点在研讨室办摄影工作坊，30人，预算400', exp: { type: 'workshop', date: '2026-12-26', startTime: '09:00', endTime: '12:00', attendees: 30, budget: 400, venueId: 'room' } },
  { id: 'P14', text: 'Mid-autumn festival celebration with mooncakes on 2027-09-25 evening, 300 people, main hall, RM 3000', exp: { type: 'cultural', date: '2027-09-25', startTime: '19:00', attendees: 300, budget: 3000, venueId: 'hall', food: true } },
  { id: 'P15', text: 'Futsal tournament in 3 weeks, 16 teams, RM 450', exp: { type: 'sports', date: '2026-12-29', attendees: 16, budget: 450 } },
  { id: 'P16', text: 'Company visit to a fintech startup on 22 Jan for 25 students, 9am', exp: { type: 'trip', date: '2027-01-22', startTime: '09:00', attendees: 25, offCampus: true, venueId: null } },
  { id: 'P17', text: 'Debate competition on 2027/03/05 from 2pm to 6pm in the lecture theatre for 120 audience, invite judges from law firms, budget 900', exp: { type: 'competition', date: '2027-03-05', startTime: '14:00', endTime: '18:00', attendees: 120, budget: 900, venueId: 'lt', externalGuests: true } },
  { id: 'P18', text: '本周六晚上在广场办烧烤联谊，80人左右，预算1000令吉', exp: { type: 'social', date: '2026-12-12', startTime: '19:00', attendees: 80, budget: 1000, venueId: 'plaza', food: true } },
  { id: 'P19', text: 'Blood donation drive on 15/12 at the multipurpose hall, 9am-3pm, expect 200 donors', exp: { type: 'charity', date: '2026-12-15', startTime: '09:00', endTime: '15:00', attendees: 200, venueId: 'hall' } },
  { id: 'P20', text: 'Game night next Friday 8-11pm, 30 people, seminar room', exp: { type: 'social', date: '2026-12-18', startTime: '20:00', endTime: '23:00', attendees: 30, venueId: 'room' } },
  { id: 'P21', text: 'Coding bootcamp on 2027-01-09, full day, 50 students, budget RM 1200, lunch provided', exp: { type: 'workshop', date: '2027-01-09', attendees: 50, budget: 1200, food: true } },
  { id: 'P22', text: 'Dance showcase on 28 Dec 7pm, main hall, 250 audience, RM 1800, sponsors welcome', exp: { type: 'performance', date: '2026-12-28', startTime: '19:00', attendees: 250, budget: 1800, venueId: 'hall', sponsorship: true } },
  { id: 'P23', text: '下周三中午12点办英语角交流会，教室，25人', exp: { type: 'social', date: '2026-12-16', startTime: '12:00', attendees: 25, venueId: 'room' } },
  { id: 'P24', text: 'Hiking trip to a waterfall on 2027-01-16 7am, 20 members, RM 15 per person for transport', exp: { type: 'trip', date: '2027-01-16', startTime: '07:00', attendees: 20, budget: 300, offCampus: true }, hard: 'per-person budget needs arithmetic (RM 15 x 20)' },
  { id: 'P25', text: 'Career talk sometime next week', exp: { type: 'talk', date: null, ambiguity: 'date_vague' } },
  { id: 'P26', text: 'We want to do something fun with the club', exp: { type: 'other', date: null } }
];

module.exports = { TODAY, PARSE };

// Held-out set: written after the parser was tuned and never used for tuning. Failures here are reported as-is.
const HELDOUT = [
  { id: 'H01', text: 'Chess tournament on Sat 9 Jan from 10am to 6pm, about 40 players, seminar room, RM 350 for prizes', exp: { type: 'competition', date: '2027-01-09', startTime: '10:00', endTime: '18:00', attendees: 40, budget: 350, venueId: 'room' } },
  { id: 'H02', text: 'Volunteer beach clean-up on 2027-01-23, 7:30am, 35 volunteers, transport budget RM 400', exp: { type: 'charity', date: '2027-01-23', startTime: '07:30', attendees: 35, budget: 400, offCampus: true } },
  { id: 'H03', text: '12月29日下午两点到五点在阶梯教室办简历工作坊，邀请企业HR做嘉宾，80人', exp: { type: 'workshop', date: '2026-12-29', startTime: '14:00', endTime: '17:00', attendees: 80, venueId: 'lt', externalGuests: true } },
  { id: 'H04', text: 'Freshers welcome party next Thursday at 6pm in the main hall for 180 students, budget RM 2,200 including dinner', exp: { type: 'social', date: '2026-12-17', startTime: '18:00', attendees: 180, budget: 2200, venueId: 'hall', food: true } },
  { id: 'H05', text: 'Photography walk around campus this Sunday morning for 15 members', exp: { type: 'other', date: '2026-12-13', startTime: '09:00', attendees: 15 } },
  { id: 'H06', text: '3天后晚上8点在体育馆办羽毛球友谊赛，32人', exp: { type: 'sports', date: '2026-12-11', startTime: '20:00', attendees: 32, venueId: 'sport' } },
  { id: 'H07', text: 'Public speaking masterclass with a TEDx speaker, 14 January 2027, 2:30pm, lecture theatre, 150 seats, RM 1,000', exp: { type: 'workshop', date: '2027-01-14', startTime: '14:30', attendees: 150, budget: 1000, venueId: 'lt', externalGuests: true } },
  { id: 'H08', text: 'Diwali cultural night on 2027-11-05 7pm at the plaza with food stalls, expect 400 visitors, sponsors needed', exp: { type: 'cultural', date: '2027-11-05', startTime: '19:00', attendees: 400, venueId: 'plaza', food: true, sponsorship: true } },
  { id: 'H09', text: 'Board game afternoon in the library on 19 Dec, 25 people, snacks RM 100', exp: { type: 'social', date: '2026-12-19', startTime: '14:00', attendees: 25, budget: 100, venueId: 'lib', food: true } },
  { id: 'H10', text: 'Hari Raya open house on 2027-04-10 at noon, 120 guests, catering RM 1,800', exp: { type: 'cultural', date: '2027-04-10', startTime: '12:00', attendees: 120, budget: 1800, food: true } },
  { id: 'H11', text: '下个月办一场歌唱比赛', exp: { type: 'competition', date: null, ambiguity: 'date_vague' } },
  { id: 'H12', text: 'Robotics demo day in two weeks, 2-6pm, multipurpose hall, 300 visitors, budget RM 2500, industry judges', exp: { type: 'other', date: '2026-12-22', startTime: '14:00', endTime: '18:00', attendees: 300, budget: 2500, venueId: 'hall', externalGuests: true } }
];

module.exports.HELDOUT = HELDOUT;
