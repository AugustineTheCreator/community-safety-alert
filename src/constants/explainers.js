// Short "how it works" explainers, shown in pop-ups next to the feature and on the Safety tab.
// Each has a title, a one-line summary and numbered steps. Pictures are in components/Explainer.jsx.
// Keep these in step with the code they describe (named in each comment).

export const EXPLAINERS = {
  // src/lib/areaSummary.js (summarize, LEVELS)
  level: {
    title: "How the safety level is worked out",
    summary: "It compares this week's reports in your area with a usual week.",
    tone: "blue",
    steps: [
      { title: "This week vs a usual week", text: "The app counts reports in your area in the last 7 days, and compares that with the average week over the 7 weeks before." },
      { title: "Calm, As usual or Busier than usual", text: "Busier than usual means at least half as many reports again as a usual week (and at least 3). Calm means fewer than about two thirds of a usual week. Quiet means no reports at all this week." },
      { title: "Not enough data yet", text: "A new area, or one with very few reports, can't be compared fairly yet, so it says so instead of guessing." },
      { title: "What isn't counted", text: "Reports marked false and deleted reports are left out. Past incidents from the news on record do count, so the history is complete." },
      { title: "It's a guide, not a guarantee", text: "Not everything gets reported. A calm week doesn't mean nothing can happen, so keep the usual care." },
    ],
  },
  // src/lib/reputation.js (BADGES, reporterStats)
  badges: {
    title: "What reporter badges mean",
    summary: "Badges show members whose reports were found to be true.",
    tone: "violet",
    steps: [
      { title: "Trusted reporter", text: "At least 5 reports, at least 3 of them verified by moderators or by the news, and none found to be false." },
      { title: "Top reporter this month", text: "The member with the most verified reports this calendar month (at least 2). It can change every month." },
      { title: "Only solid proof counts", text: "Badges come from reports that moderators checked or that matched the news, not from other members' confirmations or the number of reports alone. A report found to be false removes the Trusted badge." },
      { title: "Updated from time to time", text: "Badges are refreshed by the admins, so a new badge can take a little while to appear." },
    ],
  },
  // scripts/news/verify.js (VERIFY, verifyOnce)
  verified: {
    title: "How a report gets verified",
    summary: "A report is verified when there's proof it really happened, and it says what the proof is.",
    tone: "green",
    steps: [
      { title: "Checked by moderators", text: "A moderator can look into a report and mark it verified." },
      { title: "It's in the news", text: "A news report is verified when 3 or more different outlets carry it. Someone's report is verified when it matches a news story about the same thing, in the same place, around the same time." },
      { title: "People back it up", text: "Different people report the same thing close by, or 3 members tap \"I can confirm\". For a trusted reporter, 1 member is enough." },
      { title: "People nearby are asked", text: "When something new is reported close to you, the app asks if you can see it. Someone who is far away isn't counted." },
      { title: "If someone says it's false", text: "It isn't verified automatically. Moderators decide." },
      { title: "Not verified doesn't mean false", text: "Many true reports are new or have nobody nearby to confirm them yet. Stay careful, and confirm it if you can see it." },
    ],
  },
  // scripts/news/push.js (planPushes, dailyDue) and src/lib/push.js
  push: {
    title: "What phone notifications you get",
    summary: "Only urgent things in the areas you watch, so you're not disturbed for nothing.",
    tone: "blue",
    steps: [
      { title: "High and Critical reports only", text: "You get a notification for new High or Critical reports inside the areas you watch in Alerts. Lower ones show in the app but don't buzz your phone." },
      { title: "About every 30 minutes", text: "The app checks for new reports about every 30 minutes, so a notification can arrive up to about half an hour after a report. Reports older than 6 hours never send one." },
      { title: "Never more than 3 at once", text: "If more than 3 come in for you at the same time, you get one summary instead. You're never notified about your own reports." },
      { title: "Updates and corrections", text: "If something changes on a report you were told about or follow, you get an update: people rescued, it's over, or it turned out false. Tap “Stop updates” on the report to end them." },
      { title: "Quiet hours (optional)", text: "Choose the hours, like 10 pm to 6 am. Only critical reports near you come through; the rest waits for one message when quiet hours end." },
      { title: "Sunday summary (optional)", text: "One message on Sunday evening: how many reports your areas had this week, next to last week." },
      { title: "7 pm daily summary (optional)", text: "Turn it on to get one message each evening about your areas, even \"All quiet\" days. It follows your account to your other phones." },
      { title: "Each phone allows it once", text: "Every phone has to allow notifications itself. If they're blocked, change it in your phone's settings for this site or app." },
    ],
  },
  // src/pages/ReportDetailPage.jsx (vote), src/lib/community.js (isOver)
  buttons: {
    title: "What “Yes, still there”, “It's over” and “This seems false” do",
    summary: "People nearby keep reports accurate with one tap.",
    tone: "slate",
    steps: [
      { title: "Yes, still there", text: "Tells everyone you can see it's still happening. The number of people who confirmed shows on the report, and 3 confirmations verify it." },
      { title: "It's over", text: "When 2 people say it's over (or 1 person after 2 hours), the report fades on the map and drops below active ones. The reporter or a moderator can also close it." },
      { title: "This seems false", text: "Sends the report to moderators to check. It isn't hidden straight away; moderators decide. Reports found false are removed and count against the reporter." },
      { title: "Members only, one tap each", text: "You need an account to use these, so they can't be faked. You can tap again to undo. Guests can still say \"I'm safe\"." },
    ],
  },
  // src/components/ReportsMap.jsx (dashed circle), approxLabel in ReportDetailPage
  approx: {
    title: "Why some places are approximate",
    summary: "When the exact spot isn't known, the map says so instead of pretending.",
    tone: "amber",
    steps: [
      { title: "A pin means the exact spot", text: "Reports sent with GPS or a place picked on the map show a normal pin." },
      { title: "A dashed circle means somewhere around here", text: "When only a street, area, town or state is known (often with news reports), the map shows a dashed circle over the whole area, and the report says \"Approximate area\"." },
      { title: "Help make it exact", text: "If you're there and you know the spot, add an update saying exactly where. Moderators can move the pin." },
    ],
  },
  // src/pages/report/ReportFlow.jsx (hideName)
  hideName: {
    title: "Who can see your name",
    summary: "Hide your name on any report when you need to.",
    tone: "green",
    steps: [
      { title: "What everyone else sees", text: "With \"Hide my name\" on, the report shows \"Verified member\" instead of your name. It still counts as a trusted member's report, and your reporter badge still shows." },
      { title: "Who can still see it's you", text: "Only the app's moderators and admins, so they can deal with false reports. Your name is never shown publicly on that report." },
      { title: "Your choice each time", text: "It's set per report. Your other reports keep their own setting." },
    ],
  },
  // src/lib/dangerRule.js (dangerOn, isDangerous)
  roads: {
    title: "How the Roads page works",
    summary: "It counts serious things that happened on major roads, so you can prepare before you travel.",
    tone: "amber",
    steps: [
      { title: "The past 30 days", text: "It happened in the past 30 days. If the news didn't give a day, we use the day it was published, and only for fresh news." },
      { title: "On that road", text: "It names this road, or it was in a town on the road and involved traffic or travellers." },
      { title: "Serious things only", text: "It's a crash, kidnapping, robbery, attack, tanker fire or flood." },
      { title: "From the news, or checked", text: "It came from the news, or someone checked or confirmed it. Reports marked false don't count." },
      { title: "Each incident once", text: "The same incident told twice counts once. Old cases, arrests and court stories don't count." },
      { title: "What the colours mean", text: "Amber: 3 or more incidents. Red: people were kidnapped, robbed or attacked 2 or more times. Grey: fewer than that." },
      { title: "A quiet road isn't proof it's safe", text: "Not everything gets reported. Stay careful on every road." },
    ],
  },
  // src/lib/placeRule.js, scripts/nightly/history.js
  place: {
    title: "How “Check a place” works",
    summary: "It counts what was reported in a place over the past year, to help you decide where to live or stay.",
    tone: "blue",
    steps: [
      { title: "Up to 12 months", text: "It counts everything reported in and around the place, by the day it happened. Reports marked false don't count." },
      { title: "From the news and from people", text: "Places the news writes about more, like Lagos and Abuja, will show more. That doesn't mean they're worse." },
      { title: "We don't score places", text: "No place gets a mark or a colour, and we don't compare places. The number of reports alone can't tell you which one is safer." },
      { title: "Go and see", text: "Use it to know what to ask about. Then visit, and talk to people who live there." },
    ],
  },
  // src/lib/trip.js, components/TripSheet.jsx, components/home/TripCard.jsx
  trip: {
    title: "How “I'm travelling” works",
    summary: "The app watches your road until you arrive.",
    tone: "blue",
    steps: [
      { title: "Pick your road and when you'll arrive", text: "You see what happened on it in the past 30 days before you leave." },
      { title: "Alerts while you're on it", text: "High and Critical reports on that road reach you until you arrive. Turn on phone notifications to get them outside the app." },
      { title: "Tell your people", text: "Tap “Tell my people” to send a message that you're on the way, and “I've arrived” when you get there. You press send yourself." },
      { title: "It ends by itself", text: "If you forget to say you've arrived, the trip ends after the day you chose. The app doesn't track where you are." },
    ],
  },
  // src/lib/missing.js, missingRule.js, scripts/news/missing.js
  missing: {
    title: "How missing persons posts work",
    summary: "The family posts, we check it, and people nearby help look.",
    tone: "red",
    steps: [
      { title: "Tell the police first", text: "You don't have to wait 24 hours. Then post here with a clear photo, and where and when they were last seen." },
      { title: "We check every post", text: "Nothing shows until our admin approves it. We may call you, to be sure nobody is being looked for by someone who wants to harm them." },
      { title: "People nearby are told", text: "Once it's approved, phones watching an area within about 40 km of the last place get a notification, and it shows on their Home page." },
      { title: "What people know comes to you", text: "Anyone can tap “I have information”. Only the family and our admin can read it. Your number stays hidden unless you choose to show it." },
      { title: "Never pay anyone", text: "Some people lie to families for money. Ask for proof, meet with the police, and don't go alone." },
      { title: "When they're found", text: "Tap “They've been found”. The photo is deleted at once, and the post goes after 7 days." },
      { title: "Posts don't stay forever", text: "After 60 days we ask if they're still missing. Without an answer, the post and photo are deleted after 90 days." },
    ],
  },
  // src/lib/groups.js, scripts/news/groups.js
  groups: {
    title: "How groups work",
    summary: "One link or QR code brings everyone in your place onto the app.",
    tone: "blue",
    steps: [
      { title: "Someone starts it", text: "A member adds the name, the place and how far around it to cover. Our admin checks that it's real before anyone can join." },
      { title: "Share the link or print the poster", text: "Send the link on WhatsApp, let people scan the QR code from your phone, or put the poster on the gate or notice board." },
      { title: "People join in one tap", text: "No account needed. The group's area is added to the places they watch, so they get its urgent reports." },
      { title: "The group can't see who joined", text: "The page shows only how many people joined. Your name and number are never shown to the group." },
      { title: "It isn't a chat", text: "A group is for alerts. To tell everyone about something, send a report and people watching the area will see it." },
      { title: "Leave any time", text: "Open the group and tap “Leave the group”. Its area is removed from your alerts." },
    ],
  },
  // src/lib/watch.js, state/AlertsProvider.jsx
  watch: {
    title: "Watching other places",
    summary: "Get alerts for places you care about, not only where you are.",
    tone: "green",
    steps: [
      { title: "Up to 4 places", text: "Your home, your child's school, your parents' town. Major roads and groups you joined count too." },
      { title: "How far it reaches", text: "The app sets a distance around each place and shows it next to the name. For a group, whoever started it chose the distance." },
      { title: "What you get", text: "High and Critical reports there show in Alerts. If phone notifications are on, they reach your phone too." },
      { title: "They follow your account", text: "When you're signed in, your places are on every phone you sign in on." },
    ],
  },
  // src/lib/heldRule.js, components/StillHeld.jsx
  held: {
    title: "What “Still held” means",
    summary: "Some kidnappings last weeks. The report stays open until people are back.",
    tone: "violet",
    steps: [
      { title: "The first 3 days", text: "A kidnapping is an urgent report like any other." },
      { title: "After that", text: "If people are still held, the report shows the day and how many, like “Day 12 · 3 still held”. It stays on the map without sending urgent alerts." },
      { title: "The number follows the news", text: "When the news says some were rescued, released or escaped, the number goes down." },
      { title: "When it closes", text: "When everyone is back, or an admin closes it. It also closes after 90 days without news, or 30 days if the news never said how many were taken." },
    ],
  },
};
