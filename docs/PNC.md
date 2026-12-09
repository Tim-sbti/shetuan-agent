# Personal, non-public and confidential information (PNC)

ClubPilot Campus is built so that the prototype, the demo and the submission contain **no PNC**.

## What is in the prototype
- **Campus dataset** (`src/campus/seed.js`): the 14 clubs, 18 students, events, opportunities, projects, wishes, reviews, interview notes and archive entries are all **invented**. Companies are generic ("an audit firm (demo)", "a local sports shop (demo)"). Students have fictional names and emoji avatars, with no student IDs, phone numbers, emails or photos. Any resemblance to real people or clubs is unintended.
- **Event-planner demo club and members** are fictional and every name is marked "(demo)" (`src/store.js`). Demo participants are "Participant 1, 2, …"; demo receipts use invented shop names marked "(demo)".
- **Rules** (`config/rules.json`) are sample values made up for the prototype and marked SAMPLE in the file, the app and the test report. They are not copied from any non-public XMUM document. Before real use, official rules should be added only with permission from ECA.
- **Test cases** are fictional. A test (P03) scans the whole campus dataset for phone numbers, emails, IC and card numbers and fails if it finds any.

## How the app handles data
- All data stays on the server that runs it (`data/db.json`, `data/campus.json`). Nothing is sent anywhere except the text sent to the language-model provider you configure.
- **Public posts are screened.** Events, reviews, Q&A, wishes, projects, resource posts, invites and archive entries are rejected if they contain a phone number, email address, IC number or card number (`src/campus/routes.js`).
- **Profiles are screened too.** Bio and profile fields go through the same check; skills, goals and availability only accept values from a fixed list.
- **Reviews are anonymous** (department and year only).
- **Notifications stay on the platform.** The inbox (invites, application updates, reminders) is shown inside the app only; nothing is emailed or texted, and no contact details are stored.
- **Event photos** can be added only after the event, only as JPEG, PNG or WebP, at most 12 per event. They are resized and compressed in the browser before upload (at most 1000 px on the longest side). Only upload photos of people who agreed to be photographed; demo photos are placeholders.
- **The talent network is opt-in.** Students who are not open to short gigs are ranked lower and flagged; contact goes through the platform, never through personal numbers.
- **Public club channels** are aggregated only with the club's permission, and each event shows its source.
- The API key is stored on the server only, never sent back to the browser (the Settings page shows a masked value). `APP_PASSWORD` protects the whole site when it is deployed.

## For the live demo and slides
- Use only the demo data or new fictional entries.
- Do not type real names, student IDs, phone numbers, emails or real receipts into the demo.
- If real club data is ever used, get the club's and the students' consent first and follow XMUM's data-protection rules.
