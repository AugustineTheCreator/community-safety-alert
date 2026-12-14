# Community Safety Alert

[![Deploy](https://img.shields.io/github/actions/workflow/status/AugustineTheCreator/community-safety-alert/deploy.yml?branch=main&label=deploy&logo=github)](https://github.com/AugustineTheCreator/community-safety-alert/actions)
![React](https://img.shields.io/badge/React_19-149eca?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_7-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?logo=tailwind-css&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black)

A community incident-reporting web app for Nigeria. People see what's happening around them in real time, report incidents in under a minute (no sign-up needed), and confirm what others report. It can be installed on a phone's Home Screen like an app.

**Live app:** https://augustinethecreator.github.io/community-safety-alert/

---

## Features

**For everyone**
- **Home screen** – first-time visitors get a short welcome and choose their area (current location, a state, or a Lagos neighbourhood). Returning visitors see an "urgent near you in the last 24 hours" banner, the latest reports in their area, and quick Report / Call 112 buttons. The area is saved only on the device.
- **Report an incident** (`/new`) – 10 categories with "what belongs here" help, 4 severity levels (Low → Critical), description, and a required location (typed or from GPS, with optional address lookup). Emergency numbers (112, Lagos 767) are always one tap away.
- **Dashboard** (`/dashboard`) – live list and map of reports, filters (category, time period, search), sorting (newest, most urgent, nearest), "Show reports near me" with a distance radius, and grouped map pins.
- **Report pages** (`/report/:id`) – shareable page per report with map, Share on WhatsApp, Copy link and Open in Google Maps.
- **Community confirmation** – "I can confirm this" (with a public count) and "This seems false" (seen only by admins). One vote per person, never on your own report.
- **Accounts** – everyone gets a silent guest account. Signing in with Google or email keeps your reports across devices. "My Account" lets people edit or delete their own reports.
- **Installable app** – Home Screen install (Android "Install app" button, iPhone "Add to Home Screen" guide), app shortcut to "Report an incident", offline support (the app opens offline and shows the reports saved on the device), and a "new version available" prompt.

**For admins** (`/admin`)
- Stats (reports in period, urgent & open, awaiting review, flagged as false, hidden), category and status breakdowns.
- Change status (Unverified / Verified / Resolved / False report), hide/unhide, edit, delete.
- Filters by status, category, severity, visibility and community feedback.
- **Activity log** – every admin action is recorded automatically; entries can't be edited or deleted.
- **Address lookup switch** – OpenStreetMap (free, default), Google (needs billing), or Off.

**Protection**
- Firestore security rules: owners can only change their own reports' content; only admins moderate; votes and counters can't be faked.
- Spam limit: one report per user per minute (enforced by the rules).
- App Check with reCAPTCHA Enterprise (Google Cloud Fraud Defense) to block scripts and bots.

---

## Tech stack

| Part | Used |
|---|---|
| Frontend | React 19, React Router 7, Vite 7, Tailwind CSS 3, lucide-react icons |
| Maps | Leaflet + react-leaflet, OpenStreetMap tiles, marker clustering |
| Backend | Firebase: Firestore (with offline cache), Authentication, App Check |
| Address lookup | OpenStreetMap Nominatim (default) or Google Geocoding |
| Installable app | vite-plugin-pwa (Workbox service worker + web manifest) |
| Hosting | GitHub Pages, deployed by GitHub Actions on every push to `main` |

---

## Project structure

```
src/
  App.jsx                 routes + top navigation
  firebase.js             Firebase, App Check and the offline cache
  auth/                   guest / Google / email sign-in
  components/
    HomePage.jsx          welcome screen + "near you" home
    IncidentForm.jsx      report form (/new)
    ReportsDashboard.jsx  list + map (/dashboard)
    ReportPage.jsx        single report + sharing (/report/:id)
    CommunityVotes.jsx    confirm / "seems false"
    AccountPage.jsx       sign-in and "my reports"
    AdminDashboard.jsx    admin tools; AdminActivity.jsx = activity log
    AppStatus.jsx         offline bar + update prompt; InstallPrompt.jsx
  constants/              categories, severities, statuses; Nigerian states & Lagos areas
  lib/                    data helpers (reports, votes, admin log, area, geocoding, …)
firestore.rules           reference copy of the live security rules
public/icons/             app icons
```

---

## Run it locally

```bash
git clone https://github.com/AugustineTheCreator/community-safety-alert.git
cd community-safety-alert
npm install
npm run dev
```

Create a `.env` file in the project folder (it is git-ignored) with your Firebase web app config:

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

Once App Check is enforced, local development needs a debug token: run the app, copy the debug token Firebase prints in the browser console, and add it under **Firebase console → App Check → Apps → Manage debug tokens**.

Other commands: `npm run build` (production build into `dist/`), `npm run preview` (serve the build), `npm run lint`.

---

## Deploying

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes it to GitHub Pages.

The build reads these **GitHub secrets** (Settings → Secrets and variables → Actions): `VITE_API_KEY`, `VITE_AUTH_DOMAIN`, `VITE_PROJECT_ID`, `VITE_STORAGE_BUCKET`, `VITE_MESSAGING_SENDER_ID`, `VITE_APP_ID`, `VITE_GOOGLE_MAPS_API_KEY`.

---

## Firebase setup

1. **Firestore rules** – copy `firestore.rules` into **Firestore Database → Rules** and click **Publish**. The file in the repo is only a reference: editing it does not change the live rules. Publish whenever the file changes.
2. **Index** – the dashboards use a composite index on `incidents`: `hidden` (Ascending) + `createdAt` (Ascending). If it's missing, the app still works but loads more data; the browser console prints a link that creates it.
3. **Authentication** – enable the **Anonymous**, **Google** and **Email/Password** providers, and make sure `augustinethecreator.github.io` is in **Authorized domains**.
4. **App Check** – the web app is registered with a reCAPTCHA Enterprise (Fraud Defense) site key. Check the verified-request share under **App Check → APIs → Cloud Firestore** before turning on **Enforce**.

### Making someone an admin

Admins can't be created from the app. In **Firestore Database → Data**:

1. Ask the person to sign in, open **My Account** and copy their **User ID**.
2. Create a collection `admins` (if it doesn't exist) and add a document whose **Document ID is that User ID**. The document can be empty (or hold a note such as `name`).
3. They see the **Admin** link after reloading the app.

To remove an admin, delete their document from `admins`.

---

## Data model (Firestore)

| Path | What it holds |
|---|---|
| `incidents/{id}` | a report: `typeValue`, `severity`, `description`, `location`, `locationName`, `coords`, `userId`, `status`, `hidden`, `createdAt`, `confirmCount`, `flagCount`, `editedAt`, `updatedAt` |
| `incidents/{id}/confirmations/{uid}` | one user's "I can confirm this" |
| `incidents/{id}/flags/{uid}` | one user's "This seems false" |
| `users/{uid}` | `lastReportAt`, for the one-report-per-minute limit |
| `admins/{uid}` | marks a user as an admin (console only) |
| `adminLog/{id}` | admin activity log (append-only) |
| `settings/geocoding` | address lookup provider: `osm`, `google` or `off` |

---

## Roadmap

- Push alerts for a chosen area, with high / low priority (needs a small server: Firebase Cloud Functions on the Blaze plan, or a free outside worker)
- Photo uploads (Cloud Storage requires the Blaze plan)
- Full UI/UX redesign

---

Made by [AugustineTheCreator](https://github.com/AugustineTheCreator).
