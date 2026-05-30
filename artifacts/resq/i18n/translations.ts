export type Language = "en" | "hi";

export interface Translations {
  profile: string;
  volunteerMode: string;
  volunteerActive: string;
  volunteerOff: string;
  myCommunities: string;
  emergencyHistory: string;
  donation: string;
  settings: string;

  holdHint: (s: number) => string;
  cooldownHint: string;
  sweetWarn: string;

  emergencyAlertSent: string;
  nearbyVolunteersNotified: string;
  communityMembersNotified: string;
  notifyCommunities: string;
  sendTo: (n: number) => string;
  sending: string;
  done: string;
  cancel: (n: number) => string;

  noInternet: string;
  gpsUnavailable: string;

  communityAlert: string;
  emergencyNearby: string;
  mightNeedHelp: (name?: string) => string;
  view: string;

  sosStateTriggered: string;
  sosStateHolding: string;
  sosStateIdle: string;
  sosHold: string;

  settingsTitle: string;
  settingsLanguage: string;
  settingsLanguageHint: string;
  settingsNotifications: string;
  settingsNotificationsHint: string;
  settingsAbout: string;
  settingsVersion: string;
  settingsAboutDesc: string;
  settingsPrivacy: string;
  settingsOpenDeviceSettings: string;
}

const en: Translations = {
  profile: "Profile",
  volunteerMode: "Volunteer Mode",
  volunteerActive: "Active — receiving alerts",
  volunteerOff: "Off",
  myCommunities: "My Communities",
  emergencyHistory: "Emergency History",
  donation: "Donation",
  settings: "Settings",

  holdHint: (s) => `Hold ${s}s to send alert`,
  cooldownHint: "Please wait before sending the next alert",
  sweetWarn: "Use only in a real emergency.\nUsing it as a prank or test is wrong — it can delay help for someone.",

  emergencyAlertSent: "Emergency alert sent",
  nearbyVolunteersNotified: "Nearby volunteers notified",
  communityMembersNotified: "Community members notified",
  notifyCommunities: "Notify communities",
  sendTo: (n) => `Send to ${n} Communit${n !== 1 ? "ies" : "y"}`,
  sending: "Sending…",
  done: "Done",
  cancel: (n) => `Cancel (${n}s)`,

  noInternet: "No internet. Alert saved locally — will sync when online.",
  gpsUnavailable: "GPS unavailable. Alert sent without exact coordinates.",

  communityAlert: "Community Alert",
  emergencyNearby: "Emergency Nearby",
  mightNeedHelp: (name) => name ? `${name} may need help` : "Someone may need help",
  view: "View",

  sosStateTriggered: "SENT",
  sosStateHolding: "HOLD",
  sosStateIdle: "SOS",
  sosHold: "Hold to trigger",

  settingsTitle: "Settings",
  settingsLanguage: "Language",
  settingsLanguageHint: "Choose the language used across the app",
  settingsNotifications: "Notifications",
  settingsNotificationsHint: "Manage alert preferences in your device settings",
  settingsAbout: "About ResQ",
  settingsVersion: "Version 1.0.0",
  settingsAboutDesc: "ResQ is a community-powered emergency alert app. Press SOS to notify nearby volunteers and your trusted communities instantly.",
  settingsPrivacy: "Your location is shared only when you trigger SOS. No data is sold or shared with third parties.",
  settingsOpenDeviceSettings: "Open device settings",
};

const hi: Translations = {
  profile: "प्रोफ़ाइल",
  volunteerMode: "स्वयंसेवक मोड",
  volunteerActive: "सक्रिय — अलर्ट मिल रहे हैं",
  volunteerOff: "बंद",
  myCommunities: "मेरी कम्युनिटीज़",
  emergencyHistory: "इमरजेंसी इतिहास",
  donation: "दान करें",
  settings: "सेटिंग्स",

  holdHint: (s) => `${s} सेकंड दबाए रखें — अलर्ट भेजा जाएगा`,
  cooldownHint: "थोड़ा रुकें — अगला अलर्ट भेजने से पहले इंतज़ार करें",
  sweetWarn: "सिर्फ़ सच्ची इमरजेंसी में इस्तेमाल करें।\nमज़ाक या टेस्ट के लिए दबाना ग़लत है — इससे किसी की मदद रुक सकती है।",

  emergencyAlertSent: "इमरजेंसी अलर्ट भेजा गया",
  nearbyVolunteersNotified: "पास के स्वयंसेवकों को सूचित किया",
  communityMembersNotified: "कम्युनिटी सदस्यों को सूचित किया",
  notifyCommunities: "कम्युनिटीज़ को सूचित करें",
  sendTo: (n) => `${n} कम्युनिट${n !== 1 ? "ीज़" : "ी"} को भेजें`,
  sending: "भेजा जा रहा है…",
  done: "हो गया",
  cancel: (n) => `रद्द करें (${n}s)`,

  noInternet: "इंटरनेट नहीं। अलर्ट सेव हो गया — ऑनलाइन होने पर sync होगा।",
  gpsUnavailable: "GPS उपलब्ध नहीं। अलर्ट बिना सटीक स्थान के भेजा गया।",

  communityAlert: "कम्युनिटी अलर्ट",
  emergencyNearby: "पास में इमरजेंसी",
  mightNeedHelp: (name) => name ? `${name} को मदद चाहिए` : "किसी को मदद चाहिए",
  view: "देखें",

  sosStateTriggered: "SENT",
  sosStateHolding: "HOLD",
  sosStateIdle: "SOS",
  sosHold: "दबाए रखें",

  settingsTitle: "सेटिंग्स",
  settingsLanguage: "भाषा (Language)",
  settingsLanguageHint: "ऐप में इस्तेमाल होने वाली भाषा चुनें",
  settingsNotifications: "सूचनाएं (Notifications)",
  settingsNotificationsHint: "अलर्ट प्राथमिकताएं अपने डिवाइस सेटिंग्स में प्रबंधित करें",
  settingsAbout: "ResQ के बारे में",
  settingsVersion: "संस्करण 1.0.0",
  settingsAboutDesc: "ResQ एक सामुदायिक इमरजेंसी अलर्ट ऐप है। SOS दबाएं और तुरंत पास के स्वयंसेवकों तथा अपने विश्वसनीय समुदायों को सूचित करें।",
  settingsPrivacy: "आपकी लोकेशन सिर्फ़ SOS दबाने पर शेयर होती है। कोई भी डेटा किसी तीसरे पक्ष को नहीं बेचा जाता।",
  settingsOpenDeviceSettings: "डिवाइस सेटिंग्स खोलें",
};

export const T: Record<Language, Translations> = { en, hi };
