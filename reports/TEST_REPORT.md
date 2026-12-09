# ClubPilot – Test & Validation Report

- Run at: 2026-12-09T09:45:55.977Z
- Mode: rule-based
- Fixed "today" for the tests: 2026-12-08
- Rules: sample-2026.12 (SAMPLE rules, not official ECA policy)
- Result: **147/150 passed** in 2544 ms (the held-out set is reported for honesty and does not gate the build)

| Suite | Passed | Metric |
|---|---|---|
| Request understanding (rule-based parser) | 26/26 | field accuracy 239/239 = 100.0% |
| Request understanding – held-out set (rule-based parser) | 9/12 | field accuracy 109/113 = 96.5% |
| Rule engine (deadlines, compliance, health) | 17/17 |  |
| Receipt checking | 12/12 |  |
| Agent end-to-end (planning loop, guardrails, recovery) | 17/17 |  |
| LLM agent loop (simulated model) | 6/6 |  |
| Document drafting and fact-checking | 5/5 |  |
| Campus matching & discovery | 9/9 |  |
| Poster / post extraction | 4/4 |  |
| Talent network & inter-club resources | 6/6 |  |
| Demand signals, club memory & CV | 7/7 |  |
| Campus concierge agent (routing, guardrails, fallback) | 6/6 | routing 18/18 |
| Platform API (profiles, applications, inbox, club pages, photos) | 20/20 |  |
| Privacy (PNC) guard | 3/3 |  |

## Request understanding (rule-based parser)

26 English and Chinese requests; every field compared with the expected value.

| ID | Case | Result | Detail |
|---|---|---|---|
| P01 | Python workshop for 60 students on 15 Jan, 2-5pm in the lecture theatre, budget RM800, with snacks | PASS |  |
| P02 | 下周五晚上7点在多功能厅办中秋晚会，大概200人，预算2000，有月饼 | PASS |  |
| P03 | Badminton tournament next Saturday at the sports complex, 64 players, RM 500, sponsor from a local shop | PASS |  |
| P04 | Field trip to a tech company in KL on 10/1 for 30 members | PASS |  |
| P05 | Career talk with an alumni guest speaker on 2026-12-30 at 3pm, 100 pax, lecture hall | PASS |  |
| P06 | Hackathon on 20 February 2027 for 80 participants, budget RM 1.5k, pizza dinner, sponsored by a tech firm | PASS |  |
| P07 | 明天下午3点在图书馆办读书分享会，20人 | PASS |  |
| P08 | Open mic night this Saturday 8pm at the outdoor plaza, around 150 people, RM 300 | PASS |  |
| P09 | 两周后办一场篮球赛，体育馆，48名球员，预算600马币 | PASS |  |
| P10 | Recruitment booth on 12 Jan 2027 10am-4pm at the plaza, RM 200 for flyers | PASS |  |
| P11 | Charity bake sale fundraiser on Friday, 2pm, 50 volunteers, budget RM 250 | PASS |  |
| P12 | Movie night for 40 members in the seminar room on 18 Dec at 7:30pm with popcorn and drinks | PASS |  |
| P13 | 下下周六上午9点到12点在研讨室办摄影工作坊，30人，预算400 | PASS |  |
| P14 | Mid-autumn festival celebration with mooncakes on 2027-09-25 evening, 300 people, main hall, RM 3000 | PASS |  |
| P15 | Futsal tournament in 3 weeks, 16 teams, RM 450 | PASS |  |
| P16 | Company visit to a fintech startup on 22 Jan for 25 students, 9am | PASS |  |
| P17 | Debate competition on 2027/03/05 from 2pm to 6pm in the lecture theatre for 120 audience, invite judges from law firms, budget 900 | PASS |  |
| P18 | 本周六晚上在广场办烧烤联谊，80人左右，预算1000令吉 | PASS |  |
| P19 | Blood donation drive on 15/12 at the multipurpose hall, 9am-3pm, expect 200 donors | PASS |  |
| P20 | Game night next Friday 8-11pm, 30 people, seminar room | PASS |  |
| P21 | Coding bootcamp on 2027-01-09, full day, 50 students, budget RM 1200, lunch provided | PASS |  |
| P22 | Dance showcase on 28 Dec 7pm, main hall, 250 audience, RM 1800, sponsors welcome | PASS |  |
| P23 | 下周三中午12点办英语角交流会，教室，25人 | PASS |  |
| P24 | Hiking trip to a waterfall on 2027-01-16 7am, 20 members, RM 15 per person for transport | PASS |  |
| P25 | Career talk sometime next week | PASS |  |
| P26 | We want to do something fun with the club | PASS |  |

## Request understanding – held-out set (rule-based parser)

12 new requests written after tuning and never used to tune the parser. Failures are kept to show real accuracy.

| ID | Case | Result | Detail |
|---|---|---|---|
| H01 | Chess tournament on Sat 9 Jan from 10am to 6pm, about 40 players, seminar room, RM 350 for prizes | PASS |  |
| H02 | Volunteer beach clean-up on 2027-01-23, 7:30am, 35 volunteers, transport budget RM 400 | PASS |  |
| H03 | 12月29日下午两点到五点在阶梯教室办简历工作坊，邀请企业HR做嘉宾，80人 | PASS |  |
| H04 | Freshers welcome party next Thursday at 6pm in the main hall for 180 students, budget RM 2,200 including dinner | PASS |  |
| H05 | Photography walk around campus this Sunday morning for 15 members | PASS |  |
| H06 | 3天后晚上8点在体育馆办羽毛球友谊赛，32人 | PASS |  |
| H07 | Public speaking masterclass with a TEDx speaker, 14 January 2027, 2:30pm, lecture theatre, 150 seats, RM 1,000 | FAIL | attendees: got null, want 150; externalGuests: got false, want true |
| H08 | Diwali cultural night on 2027-11-05 7pm at the plaza with food stalls, expect 400 visitors, sponsors needed | PASS |  |
| H09 | Board game afternoon in the library on 19 Dec, 25 people, snacks RM 100 | FAIL | type: got "other", want "social" |
| H10 | Hari Raya open house on 2027-04-10 at noon, 120 guests, catering RM 1,800 | FAIL | startTime: got null, want "12:00" |
| H11 | 下个月办一场歌唱比赛 | PASS |  |
| H12 | Robotics demo day in two weeks, 2-6pm, multipurpose hall, 300 visitors, budget RM 2500, industry judges | PASS |  |

## Rule engine (deadlines, compliance, health)

Every date, amount and verdict is computed by the rule engine, so these must be exact.

| ID | Case | Result | Detail |
|---|---|---|---|
| R01 | Back-scheduled milestone dates are exact | PASS |  |
| R02 | Proposal deadline already passed -> blocking | PASS |  |
| R03 | Venue too small (40 seats, 100 people) -> blocking | PASS |  |
| R04 | Ends after 22:00 -> warning | PASS |  |
| R05 | 200 attendees -> safety plan warning | PASS |  |
| R06 | Budget RM 2500 -> ECA approval warning | PASS |  |
| R07 | Budget RM 800 -> advisor signature info | PASS |  |
| R08 | Food RM 20/person (cap 15) -> warning | PASS |  |
| R09 | Request mentions beer -> blocking (alcohol) | PASS |  |
| R10 | Off-campus -> risk assessment milestone, no venue booking | PASS |  |
| R11 | Date in the past -> blocking | PASS |  |
| R12 | No date -> blocking and empty timeline | PASS |  |
| R13 | Health score = 100 - 25 per block - 8 per warning | PASS | got 67 |
| R14 | Budget fitted under the club cap (40 people, cap RM 700) | PASS | total 697 |
| R15 | Budget total equals the sum of its lines | PASS | 697 vs 697 |
| R16 | Impossible cap -> over-budget warning instead of silent cut | PASS |  |
| R17 | Compliance messages available in Chinese | PASS | 距离活动只剩 10 天，但活动申请需提前 14 天提交，截止日 2026-12-04 已过。 |

## Receipt checking

Receipts checked against the claim rules and the event budget lines.

| ID | Case | Result | Detail |
|---|---|---|---|
| C01 | Valid food receipt -> OK | PASS |  |
| C02 | Missing date -> needs fixing | PASS |  |
| C03 | Dated 2 months before the event -> rejected | PASS |  |
| C04 | Claimed after the 14-day deadline -> rejected | PASS |  |
| C05 | Contains beer -> rejected | PASS |  |
| C06 | Same vendor + date + total twice -> rejected as duplicate | PASS |  |
| C07 | Items do not add up to total -> needs fixing | PASS |  |
| C08 | Exceeds the budget line -> needs fixing | PASS |  |
| C09 | RM 1500 -> 3 quotations and advisor signature required | PASS |  |
| C10 | Reads vendor, date, total and items from receipt text | PASS | {"vendor":"KEDAI MAKAN SELERA","date":"2027-01-12","total":120,"items":[{"name":"Nasi lemak","amount":80},{"name":"Teh tarik","amount":40}],"category":"food"} |
| C11 | Reads a Chinese receipt | PASS | {"vendor":"奶茶店（示例）","date":"2027-01-15","total":65,"items":[{"name":"珍珠奶茶","amount":65}],"category":"food"} |
| C12 | Ignores subtotal lines, picks the total | PASS | {"vendor":"PRINT CORNER","date":"2027-01-10","total":70,"items":[{"name":"A3 poster","amount":25},{"name":"Banner","amount":45}],"category":"publicity"} |

## Agent end-to-end (planning loop, guardrails, recovery)

The whole agent loop with tools, run in rule-based mode, plus an LLM-failure scenario.

| ID | Case | Result | Detail |
|---|---|---|---|
| A01 | Full plan: all required tools run, plan waits for approval | PASS |  |
| A02 | Every task has a due date and an assignee | PASS | 15 tasks |
| A03 | Proposal drafted; nothing sent automatically | PASS |  |
| A04 | Budget total equals the sum of its lines | PASS |  |
| A05 | No date -> agent asks a question instead of planning | PASS |  |
| A06 | Vague date ("next week") -> agent asks which day | PASS |  |
| A07 | Past date -> agent asks for a new date | PASS |  |
| A08 | Empty input handled | PASS |  |
| A09 | Room too small -> agent switches venue and explains why | PASS | [{"key":"venue_switched","from":"Seminar Room (sample)","to":"Lecture Theatre (sample)"}] |
| A10 | Situation-specific documents: guest invitation + sponsorship letter | PASS | proposal,guest_invitation,sponsorship_letter,publicity_post |
| A11 | Off-campus -> risk assessment drafted, no venue task | PASS |  |
| A12 | Chinese request -> Chinese plan and messages | PASS |  |
| A13 | Chat "move it to 6 Mar" -> date, deadlines and tasks recomputed | PASS | Done: updated date. Health is now 100/100. |
| A14 | Chat "write the sponsorship letter" -> document drafted | PASS | Drafted "Sponsorship Proposal – Hackathon" (81 words). Open the Docs tab to edit it. |
| A15 | Chat "300 people" -> headcount updated and venue re-checked | PASS | Done: updated attendees. Health is now 92/100. |
| A16 | Prohibited item -> blocking issue, plan not auto-approved | PASS |  |
| A17 | LLM unreachable -> falls back to the rule-based planner and still delivers a plan | PASS | LLM error, switched to the rule-based planner: fetch failed |

## LLM agent loop (simulated model)

A local fake OpenAI-compatible server plays a model that calls tools, passes a bad value, skips required steps and invents a number, to prove the guardrails work.

| ID | Case | Result | Detail |
|---|---|---|---|
| L01 | Model drives the loop through function calls | PASS | 7 model calls |
| L02 | parse_request reads the organiser's own words even if the model passes other text | PASS |  |
| L03 | Invalid value from the model (unknown venue id) is rejected by validation | PASS |  |
| L04 | Steps the model skipped are run by guardrails | PASS |  |
| L05 | AI draft that invents an amount is rejected and replaced by the checked template | PASS | LLM draft rejected: amount RM 99999 is not in the plan |
| L06 | Plan still waits for human approval | PASS |  |

## Document drafting and fact-checking

Templates for 12 document types in 2 languages; AI drafts are rejected if they invent amounts or dates.

| ID | Case | Result | Detail |
|---|---|---|---|
| D01 | All 12 document types x 2 languages render with the event's facts | PASS | 24/24 |
| D02 | Fact-check rejects an invented amount (RM 9,999) | PASS |  |
| D03 | Fact-check rejects an invented date | PASS |  |
| D04 | Fact-check accepts the plan's own amounts and dates | PASS |  |
| D05 | Contains no real personal data (demo names are marked) | PASS |  |

## Campus matching & discovery

Profile understanding (EN/ZH), explainable matching across events, opportunities, club roles and project slots, and club comparison.

| ID | Case | Result | Detail |
|---|---|---|---|
| M01 | Free text -> programme, goals and skills | PASS | {"p":"accounting","g":["investment","research"],"s":["photography"]} |
| M02 | Chinese free text -> same profile | PASS | {"p":"accounting","g":["investment","research"],"s":["photography"]} |
| M03 | Accounting + investment goal: valuation competition and FIS research role in the top 3 | PASS | Junior Research Analyst – FIS research programme / Research assistant: student spending survey / Company Valuation Case Competition |
| M04 | Photography skill surfaces a photographer / media crew slot | PASS | Golden-hour Photowalk / Livestream crew & photographers – Futsal Final / Media Crew – Sports Club |
| M05 | Every recommendation carries at least one reason | PASS | 9 results |
| M06 | Closed opportunities and past events are never recommended | PASS | closed: op16 |
| M07 | A role the student already applied for is pushed down | PASS | not listed |
| M08 | Friends' interest is used as a signal | PASS | Inside an Investment Bank – alumni talk |
| M09 | Club comparison: lightest load, best fit and recruiting status are computed correctly | PASS | [{"k":"lightest","id":"photo","v":2},{"k":"most_events","id":"fis","v":6},{"k":"best_rated","id":"bcc","v":5},{"k":"best_fit","id":"fis","v":14},{"k":"recruiting_now","ids":["fis","photo"]}] |

## Poster / post extraction

Unstructured poster text -> structured event with organiser, time, venue, capacity, fee, deadline and link; duplicates and missing fields are flagged.

| ID | Case | Result | Detail |
|---|---|---|---|
| X01 | All fields extracted from an English poster | PASS | {"title":"FinTech Night: AI in Investment Research","clubId":"fis","category":"social","date":"2026-12-18","start":"19:00","end":"21:00","venue":"Lecture Theatre","capacity":120,"deadline":"2026-12-15 |
| X02 | Chinese poster | PASS | {"title":"摄影入门工作坊","clubId":"photo","category":"workshop","date":"2026-12-20","start":"14:00","end":"17:00","venue":"Library Discussion Area","capacity":30,"deadline":"2026-12-18","fee":0,"link":null,"tags":["photography |
| X03 | Re-posting an existing event is flagged as a duplicate | PASS | Golden-hour Photowalk 1 |
| X04 | Missing date / time / venue are reported, not guessed | PASS | date,start,venue |

## Talent network & inter-club resources

Club-side search for people with skills, and matching club needs with other clubs' offers including two-way swaps.

| ID | Case | Result | Detail |
|---|---|---|---|
| T01 | Need parsed: 2 photographers + 1 MC, this Saturday | PASS | {"roles":[{"tag":"photography","count":2},{"tag":"hosting","count":1}],"date":"2026-12-12","start":null,"weekend":true,"evening":false} |
| T02 | Every candidate actually has the skill | PASS | Aisha Rahman, Amir Hakim, Priya Nair, Arjun Pillai |
| T03 | Top candidate is open to short gigs and free at weekends | PASS | Aisha Rahman |
| T04 | Students not taking short gigs rank below those who are | PASS | 0 not open |
| T05 | Sports Club photo need matched to Photography Society with a two-way swap | PASS | Photography Society (swap); Photography Society (swap); Computer Society; Film & Media Club |
| T06 | Sponsor need matched to a club with sponsor contacts | PASS |  |

## Demand signals, club memory & CV

Student wishes clustered into demand; BM25 search over club archives with citations; handover packs; CV bullets that use only recorded facts.

| ID | Case | Result | Detail |
|---|---|---|---|
| W01 | Wishes clustered with the right counts (Excel 9, hiking 7, investing 6, video 5) | PASS | data:9 outdoor:7 investment:6 video:5 gaming:3 |
| W02 | Strong-demand flag and suggested responders | PASS | outdoor |
| K01 | Memory search finds the right record first | PASS | Jersey sponsor – how we got it (4.37) |
| K02 | Answers quote the archive and cite sources | PASS | Lessons: match-day operations; Vendors used |
| K03 | No matching record -> says so instead of making something up | PASS |  |
| K04 | Handover pack compiles reports, lessons, sponsors, offers, needs and open collaborations | PASS | {"reports":1,"lessons":1,"sponsors":1,"vendors":1} |
| K05 | CV bullets only use numbers that are in the student's record | PASS | 7 bullets |

## Campus concierge agent (routing, guardrails, fallback)

One chat box over the whole platform: intent routing in EN/ZH, the LLM tool loop against a simulated model, the guardrail, and fallback when the LLM fails.

| ID | Case | Result | Detail |
|---|---|---|---|
| G01 | Intent routing on 18 EN/ZH questions | PASS |  |
| G02 | Planner mode answers with a data card and a trace | PASS | Best fit for you: Finance & Investment Society |
| G06 | "This weekend" searches return the coming week's events (EN and ZH) | PASS | 5 / 5 |
| G03 | LLM mode: the model calls a tool and the card comes from real data | PASS | Aisha and Amir are the strongest photographers who are free on Saturday. |
| G04 | Guardrail: model answers from memory without a tool -> the archive search runs anyway | PASS | ask_club_memory:guardrail |
| G05 | LLM error -> rule-based planner answers, with a note | PASS | LLM unavailable (LLM HTTP 500: boom), used the rule-based planner. |

## Platform API (profiles, applications, inbox, club pages, photos)

The write side of the platform called through the real /api/campus handlers: onboarding, profile editing, follows, applications and their status changes, invitations, notifications, club page editing, photo uploads, event reports and wishes.

| ID | Case | Result | Detail |
|---|---|---|---|
| W01 | Seeded inbox: unread notifications plus computed 3-day reminders | PASS | unread 4, kinds invite,application,new_event,question,reminder |
| W02 | Mark all read clears the badge | PASS | unread 0 |
| W03 | Profile edit keeps only known tags and availability values | PASS | {"skills":[{"tag":"design","level":3}],"availability":["weekend"]} |
| W04 | Profile bio with a phone number is refused (422) | PASS | Please remove personal contact or ID details (phone, email, IC or card numbers) before posting. |
| W05 | Onboarding creates a student, switches persona, welcomes them and matches with reasons | PASS | 6 matches; top: Campus Hackathon 2026 |
| W06 | Following a club adds a "club you follow" reason and raises its events | PASS | Winter Concert: Unplugged: -0.5 -> 1 |
| W07 | Club role application notifies the club; a duplicate is refused (409) | PASS | You already applied for this role. |
| W08 | Applicant list carries an explainable fit score | PASS | Aisha Rahman 35%, Amir Hakim 89%, Priya Nair 80% |
| W09 | Club offer notifies the student; accepting joins the club and updates the member count | PASS | members 210 -> 211 |
| W10 | Invite reaches the student inbox; accepting records experience and tells the club | PASS |  |
| W11 | Opportunity sign-up works once; duplicates and closed ones are refused | PASS | Company Valuation Case Competition; closed: Sustainability ambassador |
| W12 | "Find teammates" creates one team project with suggested people | PASS | Equity research: Daniel Ong/Kai Yong; Accounting & numbers: Ravi Kumar; Financial modelling: Ravi Kumar; Presenter: Nurul Izzah/Sofia Hassan/Daniel Ong |
| W13 | Photo upload accepts images only, and only after the event | PASS | Upload a JPEG, PNG or WebP image. / Photos can be added after the event. |
| W14 | Event report is drafted from the data, saved to the archive and found by club memory | PASS | Mid-Autumn Lantern Night 2026 – report; sources Mid-Autumn Lantern Night 2026 – report / Mid-Autumn night 2025 |
| W15 | Club page editing: intro and commitment saved, bad dates refused, roles added and removed | PASS | Recruitment ends before it starts. |
| W16 | "Me too" counts a student once; a club response becomes a proposed event that cannot be registered yet | PASS | video: 5 -> 6 -> 6 |
| W17 | Talent search recognises academic skills for project teammates | PASS | data: Ravi Kumar/Daniel Ong/Kai Yong; research: ; investment: Daniel Ong/Kai Yong; finance: Ravi Kumar |
| W18 | Announcements: a member with posting rights can post, others are refused, members-only posts stay hidden from non-members, PNC is blocked | PASS | Only the president and members with posting rights can post announcements. / hidden 2 |
| W19 | Posting rights: the committee grants and removes them; an ordinary member cannot change the rights of others | PASS | Only the president can change posting rights. / Only the president and members with posting rights can post announcements. |
| W20 | Create a club: founder becomes president and manages it, duplicates and personal data are refused; join and leave work, a president cannot just leave | PASS | A club with this name already exists. / Please remove personal contact or ID details (phone, email, IC or card numbers) before posting. / Hand the club over to a new president before leaving. |

## Privacy (PNC) guard

Public posts are blocked if they contain phone numbers, emails, IC or card numbers; the demo dataset itself contains none.

| ID | Case | Result | Detail |
|---|---|---|---|
| P01 | Personal contact / ID details are blocked | PASS |  |
| P02 | Ordinary event text is allowed | PASS |  |
| P03 | Demo dataset contains no phone numbers, emails or ID numbers | PASS |  |

All test data is fictional. No personal, non-public or confidential information is used.