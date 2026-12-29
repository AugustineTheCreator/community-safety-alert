// The Privacy page. Every line describes what the code really does: change it together with the code named here.
export const PRIVACY_UPDATED = "2026-12-29";
export const PRIVACY = [
  {
    id: "short",
    title: "The short version",
    items: [
      { text: "Reports are public. Your name on them is your choice each time." },
      { text: "Your exact location stays on your phone, unless you put it in a report." },
      { text: "We don't sell your information or show adverts." },
      { text: "You can delete your account yourself, any time." },
    ],
  },
  {
    // auth, members, incidents, prefs (cloudPrefs.js), missing, groups, pushSubs, activity, shares
    id: "keep",
    title: "What we keep, and why",
    items: [
      { title: "Your account", text: "Your name, email and picture from Google, or the email you signed up with. So your reports are yours on every phone." },
      { title: "What you report", text: "Your reports, updates and taps like “I can confirm”. So people nearby are warned." },
      { title: "Your settings", text: "Your area, places you watch, quiet hours, language, and the names and numbers you add for “I'm safe”. When you're signed in they follow you to a new phone. The app shows them only to you." },
      { title: "Missing persons", text: "The person's name, age, photo, and where they were last seen are public once approved. Your number is hidden unless you choose to show it." },
      { title: "Groups", text: "Your phone number and your role, so our admin can check the group is real. Members never see them." },
      { title: "Place names you correct", text: "The name and the spot you gave it. When enough people agree, everyone sees the name, never who gave it." },
      { title: "Notifications", text: "Your phone's notification address and the areas you watch, so alerts can reach you." },
      { title: "How the app is used", text: "Once a day: that you opened it, the kind of device, how you opened it, and the state and town of your area. Also which app you shared a link to. So we know where to improve." },
    ],
  },
  {
    // roughly.js, weather.js, submitReport.js
    id: "where",
    title: "Where you are",
    items: [
      { text: "The app asks your phone where you are to show what's nearby. That exact point stays on your phone." },
      { text: "If you save “Around your location” as your area, we keep only a rough point, about 1 km." },
      { text: "A report shows the place you confirm on the map, to everyone. Move the pin if you don't want to show your house." },
      { text: "We never follow where you go." },
    ],
  },
  {
    id: "see",
    title: "Who can see what",
    items: [
      { title: "Everyone", text: "Reports, updates, approved missing persons posts, and reporter badges." },
      { title: "Our admins", text: "Your name and email, reports where you hid your name, and the numbers you give for a missing person or a group. Moderators see hidden reports too." },
      { title: "The police or a court", text: "Only if the law makes us, or to help save someone's life." },
    ],
  },
  {
    // firebase.js, moderate.js, weather.js, placeSearch.js, nominatim.js, ReportsMap.jsx
    id: "help",
    title: "Companies that help run the app",
    items: [
      { title: "Google", text: "Keeps the database, signs you in, sends notifications and blocks bots. Google Maps finds addresses if we switch it on." },
      { title: "Cloudflare and GitHub", text: "Bring the app to your phone." },
      { title: "jsDelivr", text: "Brings our list of streets and places to your phone. It can tell the area you look at (several kilometres wide), not your exact spot." },
      { title: "OpenStreetMap and Photon", text: "Draw the map and find addresses. They get the place you look at or search for." },
      { title: "Open-Meteo", text: "Gives the weather. It gets a rough point in your area." },
      { title: "AI services", text: "Check people's reports for abuse and spam. They get the report's words, kind and place. We don't send them your name or account." },
      { text: "Their computers may be outside Nigeria." },
    ],
  },
  {
    // missingRule.js, stats.mjs KEEP_ACTIVITY_DAYS, backup.js KEEP, leave.js
    id: "long",
    title: "How long we keep it",
    items: [
      { title: "Reports", text: "They stay as a record of what happened, unless they're deleted." },
      { title: "Missing persons", text: "The photo goes as soon as the person is found, and the post 7 days later. Other posts go after 90 days without an answer from the family." },
      { title: "Daily use", text: "90 days. After that only the totals stay." },
      { title: "Safety copies", text: "We copy the database every night in case something breaks. A copy is deleted within 5 weeks, so deleted information can stay in one until then." },
    ],
  },
  {
    id: "choices",
    title: "Your choices",
    items: [
      { text: "Edit or delete your own report from its page. Our admin can see a deleted report until it's removed for good." },
      { text: "Turn on “Hide my name” when you report." },
      { text: "Turn off notifications in Alerts, or location in your phone's settings." },
      { text: "Delete your account at the bottom of Your account. It usually takes less than an hour." },
      { text: "Under 18? Ask a parent or guardian before you make an account." },
    ],
  },
];
