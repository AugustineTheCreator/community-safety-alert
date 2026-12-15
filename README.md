# Community Safety Alert

[![Deploy](https://img.shields.io/github/actions/workflow/status/AugustineTheCreator/community-safety-alert/deploy.yml?branch=main&label=deploy&logo=github)](https://github.com/AugustineTheCreator/community-safety-alert/actions)
![React](https://img.shields.io/badge/React_19-149eca?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_7-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?logo=tailwind-css&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black)

A community incident-reporting web app for Nigeria. People see what's happening around them in real time, report incidents in under a minute, and confirm what others report. Anyone can browse and send an emergency quick report; reporting and confirming need a free account. It can be installed on a phone's Home Screen like an app.

**Live app:** https://augustinethecreator.github.io/community-safety-alert/

---

## Features

The app is built for phones first: a frosted tab bar (Home · Nearby · Alerts · Safety) with a red **+** report button.

**For everyone (no account needed)**
- **First visit** – three short setup screens: what the app is, choose your area, create an account (or continue as a guest).
- **Home** – emergency card (Call 112, Quick report, Lagos 767), a weather heads-up for your area ([Open-Meteo](https://open-meteo.com/)), an urgent-reports banner, the latest reports near you, and an "all quiet" state that points to every report on the platform. Short safety tips drop in from the top now and then.
- **Nearby** (`/nearby`) – map of reports around you with place search and distance, time and type filters.
- **All reports** (`/reports`) – everything on the platform with search, area, type, time and sort filters, as a list or a map.
- **Report details** (`/report/:id`) – map and directions, "Is it still happening? Yes / It's over", an updates timeline (reporter and moderators only, no open comments), share on WhatsApp. Reports people say are over fade on the map.
- **Safety** (`/safety`) – emergency numbers, safety tips, how reporting works, and why to have an account.
- **Quick report** (`/quick`) – for emergencies: tap the category, your GPS point is attached, send. Guests can send one a day, shown as "Unverified guest".
- **Installable app** – install guide for Android and iPhone, works offline with the last reports seen, "new version available" prompt.

**For members (Google or email account)**
- **Report an incident** (`/new`) in 3 steps: what happened (10 categories, each with a default severity) → where (GPS, search as you type, or a pin on the map; a map point is required) → describe and send, with **Hide my name**.
- Confirm reports, say they're over, or flag them as false. Add updates to your own reports, mark them over, edit or delete them.
- **Alerts** (`/alerts`) – watch up to 4 areas; an in-app feed of High and Critical reports there, weather warnings, and news about your own reports. (Phone notifications come later.)
- **Account** (`/account`) – your stats, your reports, your area, install, tip banners on/off.

**For admins** (`/admin`)
- **Review queue** for the phone: To review, Flagged, Guests, All, with one-tap Verify / Hide / Mark false.
- Full report list with stats and filters; change status, hide, edit, delete.
- **Activity log** – every admin action is recorded automatically; entries can't be edited or deleted.
- **Address lookup switch** – OpenStreetMap (free, default), Google (needs billing), or Off. It controls both the place search and the address lookup.

**Protection**
- Firestore security rules: owners can only change their own reports' content; only admins moderate; votes and counters can't be faked.
- Members can post one report per minute; guests one quick report per day (enforced by the rules).
- Every new report must have a map point.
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
  App.jsx                 routes, tab bar
  firebase.js             Firebase, App Check and the offline cache
  auth/                   guest / Google / email sign-in
  state/                  chosen area, sign-in panel, alerts feed
  pages/                  Home, Nearby, All reports, Alerts, Safety, Account, Sign in, report details
  pages/report/           3-step report, quick report, "report sent"
  components/shell/       tab bar, top pills, sheets, tip banner
  components/report/      category tiles, severity chips, location picker
  components/             report rows, map, install, admin (AdminDashboard, AdminQueue, AdminActivity)
  constants/              categories, severities, statuses, safety content, Nigerian states & Lagos areas
  lib/                    data helpers (reports, votes, updates, place search, weather, alerts, …)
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

1. Ask the person to sign in, open **Your account** (the name pill on Home) and copy the **User ID** at the bottom.
2. Create a collection `admins` (if it doesn't exist) and add a document whose **Document ID is that User ID**. The document can be empty (or hold a note such as `name`).
3. They see the **Admin** link after reloading the app.

To remove an admin, delete their document from `admins`.

---

## Data model (Firestore)

| Path | What it holds |
|---|---|
| `incidents/{id}` | a report: `typeValue`, `severity`, `description`, `location`, `locationName`, `coords` (required), `userId`, `reporterKind` (`member`/`guest`), `reporterName`, `hideName`, `quick`, `status`, `hidden`, `createdAt`, `confirmCount`, `flagCount`, `overCount`, `endedAt`, `editedAt`, `updatedAt` |
| `incidents/{id}/confirmations/{uid}` | one user's "I can confirm this" |
| `incidents/{id}/flags/{uid}` | one user's "This seems false" |
| `incidents/{id}/overs/{uid}` | one user's "It's over" |
| `incidents/{id}/updates/{id}` | updates timeline: `text`, `kind` (`reporter`/`moderator`/`status`), `uid`, `createdAt` |
| `users/{uid}` | `lastReportAt`, for the report limits |
| `admins/{uid}` | marks a user as an admin (console only) |
| `adminLog/{id}` | admin activity log (append-only) |
| `settings/geocoding` | address lookup provider: `osm`, `google` or `off` |

---

## Roadmap

- Push alerts for a chosen area, with high / low priority (needs a small server: Firebase Cloud Functions on the Blaze plan, or a free outside worker)
- Photo uploads (Cloud Storage requires the Blaze plan)
- Emergency stories from news sites, shown as "From the news" after admin approval

---

Made by [AugustineTheCreator](https://github.com/AugustineTheCreator).
