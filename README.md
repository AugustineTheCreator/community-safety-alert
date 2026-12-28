<div align="center">

<img src="public/icons/icon.svg" width="88" alt="" />

# Community Safety Alert

**See what's happening around you in Nigeria, report it in under a minute, and let your people know you're safe.**

[![Deploy](https://img.shields.io/github/actions/workflow/status/AugustineTheCreator/community-safety-alert/deploy.yml?branch=main&label=deploy&logo=github)](https://github.com/AugustineTheCreator/community-safety-alert/actions/workflows/deploy.yml)
[![News runner](https://img.shields.io/github/actions/workflow/status/AugustineTheCreator/community-safety-alert/news-runner.yml?branch=main&label=news%20runner&logo=github)](https://github.com/AugustineTheCreator/community-safety-alert/actions/workflows/news-runner.yml)
![React 19](https://img.shields.io/badge/React_19-149eca?logo=react&logoColor=white)
![Vite 7](https://img.shields.io/badge/Vite_7-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?logo=tailwind-css&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black)
![PWA](https://img.shields.io/badge/Installable-PWA-5A0FC8?logo=pwa&logoColor=white)

### [Open the app →](https://safetyalert.pages.dev)

<br />

<img src="docs/screenshots/home.png" width="200" alt="Home: emergency card, weather heads-up, urgent reports and the latest reports near you" />&nbsp;&nbsp;
<img src="docs/screenshots/nearby.png" width="200" alt="Nearby: map of reports around you with filters" />&nbsp;&nbsp;
<img src="docs/screenshots/detail.png" width="200" alt="A report: map, I'm safe, still happening or over, updates" />&nbsp;&nbsp;
<img src="docs/screenshots/new.png" width="200" alt="Reporting: step 1 of 3, what happened" />

</div>

---

## What it does

Community Safety Alert is a free, phone-first web app where people report incidents (fires, road accidents, kidnappings, floods, robberies and more) and everyone nearby sees them in real time. It installs on a phone's Home Screen like a normal app, works offline with the last reports seen, and speaks English, Pidgin, Yoruba, Hausa and Igbo.

Anyone can browse and send an emergency quick report. A free account lets people report in full, confirm what others report, and get alerts for the places they care about.

## Highlights

| | |
|---|---|
| 🚨 **Report in under a minute** | Three steps: what happened → where (GPS, search or a pin) → a short description. Or a one-tap **Quick report** in an emergency. |
| 🗺️ **Live map and list** | Reports near you, filtered by distance, time and type, plus every report across Nigeria by state and LGA. |
| ✅ **Community checks** | "I can confirm", "It's over" and "This seems false" keep reports honest; trusted reporters earn a badge. |
| 🟢 **Automatic verification** | Reports are marked Verified, with the reason, when the news, other people or members back them up. |
| 💚 **I'm safe** | One tap writes an "I'm okay" message to send to your people on WhatsApp or SMS. |
| 🔔 **Alerts** | Watch up to 4 areas or major roads for urgent reports and weather warnings, with optional phone notifications. When something changes on a report you were told about, or it turns out false, you hear about that too. |
| 📰 **From the news** | A news runner reads Nigerian outlets every 30 minutes and posts real incidents, with the source linked. |
| 🛡️ **Auto-moderation** | Phone numbers, links, insults, hate, naming suspects and spam are caught before and after posting. |
| 🌍 **Five languages** | English, Nigerian Pidgin, and Yoruba, Hausa and Igbo (Beta). Settings follow your account across devices. |

<div align="center">
<img src="docs/screenshots/safety.png" width="200" alt="Safety: emergency numbers and tips" />&nbsp;&nbsp;
<img src="docs/screenshots/yoruba.png" width="200" alt="The home screen in Yoruba" />&nbsp;&nbsp;
<img src="docs/screenshots/reports.png" width="200" alt="All reports across Nigeria with search and filters" />&nbsp;&nbsp;
<img src="docs/screenshots/admin.png" width="200" alt="Admin review queue" />
</div>

---

## Features

<details open>
<summary><b>For everyone (no account needed)</b></summary>

- **Home**: emergency card (Call 112, Quick report, Lagos 767), a weather heads-up from [Open-Meteo](https://open-meteo.com/), urgent reports near you, a weekly summary of your area, and the latest reports.
- **Nearby**: a map of reports around you with place search and distance, time and type filters.
- **All reports**: everything on the platform with search, area, type, time and sort, as a list or a map.
- **Report details**: map and directions, "Is it still happening?", an updates timeline from the reporter and moderators, and sharing to WhatsApp and other apps. Reports people say are over fade on the map.
- **Past incidents on record**: older stories from the news are kept as a record, so areas show their history without raising false alarms.
- **Safety**: emergency numbers, safety tips, how reporting works, and short "How does this work?" explainers.
- **Quick report**: tap a category, your GPS point is attached, send. Guests can send one a day, shown as "Unverified guest".
- **Installable**: install guide for Android and iPhone, offline cache, and new versions install by themselves.

</details>

<details>
<summary><b>For members (Google or email account)</b></summary>

- **Full reports** with 10 categories, severity, location and **Hide my name**.
- **Confirm**, say a report is **over**, or flag it as **false**. Add updates to your own reports, edit or delete them.
- **My people** and **I'm safe**: keep a short list of contacts and tell them you're okay in one tap.
- **Alerts** for up to 4 watched areas or major roads, with phone notifications (web push) and an optional daily summary.
- **Updates and corrections**: follow a report and get told when it changes, is over, or turns out false.
- **Still held**: news kidnappings stay open, with the day count, until the news says people are back.
- **Account**: your stats, your reports, your area, language and tips. Everything is saved to your account, so it follows you to another phone.

</details>

<details>
<summary><b>For admins and moderators</b> (<code>/admin</code>)</summary>

- **Review queue** made for the phone: To review, Flagged, Auto-mod, Guests and All, with one-tap Verify / Hide / Mark false.
- **Search, All reports, People** (badges, moderators, suspensions), **Stats** (growth, usage, languages) and a **Bin** to restore deleted reports.
- **News**: the runner's switch (Publish / Log only / Off), last run, sources, every AI decision with Right / Wrong buttons, controls to tune the AI, and CSV exports.
- **Activity log**: every admin action is recorded automatically and can't be edited or deleted.
- **News**: the runner's sources and decisions, a weekly check that scores it, and one file with the whole week.
- **Health alerts**: admins' phones are told when the news runner has a problem, and when it's fixed.
- **Settings**: AI reader keys, auto-moderation, languages, auto-close of old reports, phone notifications and the address lookup provider.

</details>

---

## How it works

```mermaid
flowchart LR
    A[People on phones] -- reports, confirmations --> F[(Firestore)]
    N[News runner<br/>GitHub Actions, every 30 min] -- news reports --> F
    N -- checks new reports --> M[Auto-moderation]
    M -- hide / flag --> F
    AI[Free AI keys<br/>Groq, Gemini,<br/>Cloudflare, OpenRouter] -. optional .-> N
    AI -. optional .-> M
    F -- live updates --> A
    F --> D[Admin dashboard]
    S[Nightly stats<br/>GitHub Actions] --> F
```

**News runner** (`scripts/news`): reads RSS feeds from Nigerian outlets and Google News, works out what happened, where (down to the LGA) and whether it's still going on. Stories where the victim was already rescued or released become past records, not live alerts. Stories about the same incident are merged into one report by comparing victims, numbers, places and times (`match.js`), and reports that were posted separately are joined later (`consolidate.js`). The time shown is the one the story gives; when it gives none, the report says so. With an AI key, an AI reader checks each likely story (is it real, is it over, what kind, where, do we already have it?) and looks through the headlines the rules threw out. Its use is spread over the day to stay inside the free limits. Admins see every decision it made in **Admin → News**, mark them right or wrong, and steer it with their own instructions.

**Auto-moderation** (`scripts/news/moderate.js`, `src/lib/moderationRules.js`): the same rules run in the app before a report is sent and on the server afterwards. Clear abuse is hidden (and comes back if the reporter fixes it); doubtful reports are flagged for a moderator. Nothing is ever deleted automatically.

**Protection**: Firestore security rules decide who can change what; votes and counters can't be faked; members can post once a minute and guests once a day; every report needs a map point; App Check with reCAPTCHA Enterprise blocks scripts and bots.

---

## Tech stack

| Part | Used |
|---|---|
| Frontend | React 19, React Router 7, Vite 7, Tailwind CSS 3, lucide-react |
| Maps | Leaflet + react-leaflet, OpenStreetMap tiles, marker clustering |
| Backend | Firebase: Firestore (offline cache), Authentication, App Check |
| Places | Our own list of Nigerian streets, landmarks, towns and LGA boundaries (`scripts/places`, from Overture Maps and OpenStreetMap, renewed twice a month on the branch `places`), then Photon and Nominatim; Google Geocoding optional |
| Jobs | GitHub Actions running Node 22: news runner, auto-moderation, phone notifications, nightly stats |
| AI (optional) | Free tiers of Groq, Google Gemini, Cloudflare Workers AI and OpenRouter: when one runs out, the next takes over |
| Hosting | GitHub Pages, deployed on every push to `main` |

Everything runs on free tiers.

---

## Project structure

```
src/
  App.jsx               routes and tab bar
  firebase.js           Firebase, App Check and the offline cache
  auth/                 guest, Google and email sign-in
  i18n/                 translations (English, Pidgin, Yoruba, Hausa, Igbo)
  pages/                Home, Nearby, All reports, Alerts, Safety, Account, report details
  pages/report/         3-step report, quick report, "report sent"
  components/           report rows, map, sheets, explainers, admin tabs
  constants/            categories, severities, safety content, Nigerian places
  lib/                  data helpers (reports, votes, alerts, search, moderation rules, …)
scripts/
  news/                 news runner, AI reader, auto-moderation, phone notifications
  nightly/              daily stats for the admin dashboard
firestore.rules         reference copy of the live security rules
docs/screenshots/       images used in this README
```

---

## Run it locally

```bash
git clone https://github.com/AugustineTheCreator/community-safety-alert.git
cd community-safety-alert
npm install
npm run dev
```

Create a `.env` file (git-ignored) with your Firebase web app config:

```
VITE_API_KEY=...
VITE_AUTH_DOMAIN=...
VITE_PROJECT_ID=...
VITE_STORAGE_BUCKET=...
VITE_MESSAGING_SENDER_ID=...
VITE_APP_ID=...
VITE_GOOGLE_MAPS_API_KEY=...      # optional, only for the Google address lookup
VITE_RECAPTCHA_SITE_KEY=...       # optional, overrides the built-in App Check site key
```

With App Check enforced, local development needs a debug token: copy the one Firebase prints in the browser console into **Firebase console → App Check → Apps → Manage debug tokens**.

Other commands: `npm run build`, `npm run preview`, `npm run lint`. Try the news runner without writing anything with `node scripts/news/run.mjs --dry`.

---

## Deploying

| Workflow | When | What it does |
|---|---|---|
| `deploy.yml` | every push to `main` | builds the app and publishes it to GitHub Pages |
| `news-runner.yml` | every 30 minutes, and whenever the Scout finds something urgent | news runner, auto-close, phone notifications, auto-moderation |
| `nightly-stats.yml` | about 00:20 in Nigeria | daily totals for the admin Stats tab |

**GitHub secrets** (Settings → Secrets and variables → Actions): the `VITE_*` values above for the build, and `FIREBASE_SERVICE_ACCOUNT` (a Firebase service account key as JSON) for the jobs.

**The Scout** (`scripts/scout/worker.js`): a free Cloudflare Worker that looks every minute for an urgent report somebody just made, or an urgent new headline, and starts the news runner at once. It posts nothing itself, so every check stays the same. `npm run build:scout` makes the one file to paste into Cloudflare (`scripts/scout/dist/scout.txt`). It needs one secret, `GITHUB_KEY` (a fine-grained GitHub token for this repository only, with **Actions: Read and write**), and the cron trigger `* * * * *`.

**AI key**: paste a free key from [Groq](https://console.groq.com/keys), [Google AI Studio](https://aistudio.google.com/apikey) or both in **Admin → Settings → AI reader**. With both, the work moves between them. They're stored where the app can't read them back. Without it, the news runner and auto-moderation use rules only.

---

## Firebase setup

1. **Rules**: copy `firestore.rules` into **Firestore Database → Rules** and click **Publish** whenever the file changes. The file in the repo is only a reference.
2. **Index**: the dashboards use a composite index on `incidents`: `hidden` + `createdAt` (both Ascending). The browser console prints a link to create it if it's missing.
3. **Authentication**: enable **Anonymous**, **Google** and **Email/Password**, and add `augustinethecreator.github.io` and `safetyalert.pages.dev` to **Authorized domains**.
4. **App Check**: register the web app with a reCAPTCHA Enterprise site key and check the verified-request share before turning on **Enforce**.

**Making someone an admin**: ask them to sign in and copy the **User ID** from their account page, then add a document with that ID to the `admins` collection in **Firestore Database → Data**. Moderators can be added from **Admin → People**.

<details>
<summary><b>Data model (Firestore)</b></summary>

| Path | What it holds |
|---|---|
| `incidents/{id}` | a report: type, severity, description, place and `coords`, reporter, status, counts, `incidentAt` and `incidentPrecision` (when it happened, and how exactly that's known), `source` for news stories, `mod` for auto-moderation |
| `incidents/{id}/confirmations · flags · overs/{uid}` | one person's "confirm", "seems false" or "it's over" |
| `incidents/{id}/updates/{id}` | the updates timeline |
| `prefs/{uid}` | a member's settings: area, watched areas, My people, language, tips |
| `profiles`, `members`, `accounts`, `users` | names, badges, stats and report limits |
| `admins`, `moderators`, `suspended` | roles (admins are added in the console only) |
| `adminLog/{id}` | the admin activity log (append-only) |
| `settings/{id}` | `news`, `moderation`, `languages`, `autoClose`, `push`, `geocoding`, `ai` |
| `secrets/ai-*` | the AI keys, one per company (write-only from the app) |
| `follows`, `corrections`, `pushSent` | who follows a report, alerts that turned out wrong, and who was told about what |
| `newsReviews`, `meta/health` | the weekly check of the news runner, and problems it has right now |
| `aiTuning/settings`, `aiFeedback/{id}` | how admins steer the AI reader, and the decisions they marked right or wrong |
| `meta`, `runnerRuns`, `daily`, `activity`, `visits` | job state, run history and usage stats |
| `pushSubs`, `shares`, `newsFeedback`, `newsRequests` | phone notifications, share counts, and admin feedback and requests for the news runner |

</details>

---

## Backups, and moving to a new Firebase project

The nightly job keeps checked copies in `backups/` (Admin → Settings → Backups). Save one outside Firebase now and then, and keep it private.

If the Firebase project is ever lost:

1. Make a new project and follow **Firebase setup** above: sign-in methods, authorized domains, Firestore, rules, App Check and the web push key.
2. Replace the repository secrets (`VITE_…` and `FIREBASE_SERVICE_ACCOUNT`) with the new project's, and run the deploy again.
3. Sign in to the app, and add your new user ID under `admins` in Firestore by hand.
4. Admin → Settings → Backups → **Restore from a saved file**. Within about 30 minutes the news runner puts everything back, sign-ins included. People with an email account tap "Forgot password?" once.
5. Save the AI keys again (they are never in a backup). Everyone turns phone notifications on again.

## Roadmap

- Android app on Google Play and iPhone app on the App Store
- Photo uploads with reports
- More news sources and better place matching outside Lagos

---

<div align="center">
Made in Lagos by <a href="https://github.com/AugustineTheCreator">AugustineTheCreator</a>
</div>

## Link previews

A shared report link shows that report's own title, words and picture in WhatsApp, Facebook, X and others.

- `scripts/preview/worker.js`: the link previewer, a free Cloudflare Worker. It reads the report live, answers the apps that make previews, and sends people on to the report. `npm run build:preview` makes the one file to paste into Cloudflare (`scripts/preview/dist/worker.txt`).
- `scripts/news/card.js`: each news run draws the pictures of new and changed reports and saves them in `cards/{id}`.
- `src/lib/cardRule.js`: what the words and the picture say, shared by both.
- `PREVIEWER` in `src/lib/share.js`: the Worker's address. While it's empty, links go straight to the app and show the app's own card.
