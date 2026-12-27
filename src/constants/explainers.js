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
};
