// All visible wording lives here. Edit a value to rename it everywhere.
export const T = {
  appName: "Goshala Memories",
  brand: {
    institution: "Shri Jadkhor Godham", welcome: "Welcome", blessing: "With the blessings of Gurudev",
    logoAlt: "Shri Jadkhor Godham logo", gomataAlt: "Gomata", gurudevAlt: "Gurudev",
  },
  nav: { dashboard: "Dashboard", register: "Register", visits: "Visitors", signOut: "Sign out", menu: "Main menu" },
  dashboard: {
    title: "Dashboard", total: "Total registrations", today: "Today", returning: "Returning visits",
    pending: "Awaiting photo upload", photos: "Record photos (7 days)", last7: "Registrations, last 7 days",
    recent: "Recent registrations", consent: "Photograph choices", quick: "Quick actions", none: "No registrations yet.",
    ownOnly: "Showing your own registrations.", unavailable: "Dashboard data is not available yet. The database update (002_phase1b.sql) has not been run.",
  },
  lookup: {
    returning: "Returning visitor", lastVisit: "Last visit", blockedEn: "This number was registered in the last 7 days.",
    blockedHi: "इस नंबर का पंजीकरण पिछले 7 दिनों में हो चुका है।", until: "Can register again after",
    override: "Admin override: register anyway", reason: "Reason for override (required)",
    badPhoneEn: "Enter a valid 10-digit mobile number.", badPhoneHi: "कृपया सही 10 अंकों का मोबाइल नंबर लिखें।",
  },
  login: { subtitle: "Staff sign in", email: "Staff ID or email", password: "Password", button: "Sign in" },
  register: {
    title: "Register a visit", button: "Register and get code", next: "Register next visitor",
    codeFor: "Memory code for", giveCode: "Give this code to the family. They will use it to find their photos.",
    noCode: "No memory code. This visitor does not want photographs.",
    notify: "Notify cameraman", notified: "Cameraman notified", saving: "Saving…",
  },
  fields: {
    name: "Visitor or family name · आगंतुक / परिवार का नाम", phone: "Mobile number · मोबाइल नंबर", phoneOwner: "Whose number is this? (optional)",
    city: "City · शहर", state: "State (optional) · राज्य", members: "Number of members (optional) · सदस्य",
    photo: "Record photo (optional, staff only)", photoHint: "A clear photo of the visitor or group, kept as proof of the visit. It is never shown to visitors.",
    photoAttached: "Photo ready to save", photoRemove: "Remove",
    consentTitle: "Photograph choice (the visitor chooses on screen)",
    confirm: "The visitor has seen this choice and confirmed it.",
  },
  consent: {
    SOCIAL_OK: "1 · Photos for the visitor and for Goshala social media",
    PERSONAL_ONLY: "2 · Photos for the visitor only",
    REFUSED: "3 · No photographs",
  },
  consentShort: { SOCIAL_OK: "1 Social OK", PERSONAL_ONLY: "2 Personal only", REFUSED: "3 No photos", NOT_TAKEN: "4 Not taken" },
  voice: { start: "Voice typing", stop: "Stop typing", hint: "Tap 🎤 Voice typing beside a box, then speak.", language: "Voice language",
    languages: [{ code: "hi-IN", label: "हिन्दी" }, { code: "en-IN", label: "English" }] },
  visits: { title: "Visitors", search: "Search by code or name", none: "No visitors found.", noPhoto: "No photo", noCode: "No code",
    notified: "Cameraman notified", takePhoto: "📷 Take photo", choosePhoto: "🖼 Choose photo", back: "Register a visit" },
  roles: { admin: "Admin", guide: "Guide", cameraman: "Cameraman" },
} as const;
