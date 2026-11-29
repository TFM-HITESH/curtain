/**
 * Text shown inside the sites. These move to the extension's message files
 * once they exist, so they can be translated.
 */
export const COVER_TEXT = {
  heading: "This chat is hidden",
  body: "You're in Guest mode. Chats from before this session aren't shown.",
  newChat: "New chat",
  exit: "Exit guest mode",
  reveal: "Show this chat",
} as const;

export type CoverText = Readonly<Record<keyof typeof COVER_TEXT, string>>;

export const TOOLBAR_TEXT = {
  off: "Curtain",
  on: "Guest mode is on",
} as const;

export const MENU_TEXT = {
  turnOn: "Guest mode",
  turnOff: "Exit guest mode",
} as const;

export const INDICATOR_TEXT = {
  label: "Guest mode",
  announcement: "Guest mode on",
  details: "Guest mode is on. Only chats from this session are shown.",
  exit: "Exit guest mode",
} as const;

export type IndicatorText = Readonly<
  Record<keyof typeof INDICATOR_TEXT, string>
>;

/** The PIN dialog. `{n}` and `{time}` are filled in when shown. */
export const PIN_TEXT = {
  exitTitle: "Exit guest mode",
  exitBody: "Enter your PIN to bring your chats back.",
  revealTitle: "Show this chat",
  revealBody: "Enter your PIN to show this chat until Guest mode ends.",
  digit: "Digit {n}",
  cancel: "Cancel",
  wrongOne: "That's not it. 1 try left.",
  wrongMany: "That's not it. {n} tries left.",
  lockedTitle: "Too many tries",
  lockedRetry: "Try again in {time}",
  failed: "Something went wrong. Try again.",
} as const;

export type PinText = Readonly<Record<keyof typeof PIN_TEXT, string>>;

export const SITE_NAMES = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
} as const;

/** The popup's home screen. `{site}`, `{time}` and `{n}` are filled in. */
export const POPUP_TEXT = {
  brand: "Curtain",
  guestMode: "Guest mode",
  guestModeBody:
    "Hide your past chats while someone else is looking. New chats still work and save.",
  worksOn: "Guest mode works on",
  working: "Working",
  mayNeedUpdate: "May need an update",
  turnOn: "Turn on guest mode",
  turnOnHint: "It applies to every open chat site at once.",
  onStatus: "Guest mode is on",
  since: "Since {time}",
  chatsOne: "1 chat this session",
  chatsMany: "{n} chats this session",
  exit: "Exit guest mode",
  onNote:
    "Only chats from this session are shown on ChatGPT, Claude and Gemini. Your other chats are safe and come back when you exit.",
  changedTitle: "{site} changed recently",
  changedBody:
    "Hidden content stays hidden, but some parts of {site} may look empty until Curtain is updated.",
  report: "Report this",
  checkUpdate: "Check for update",
  updateAvailable:
    "An update is ready. It installs when you restart the browser.",
  noUpdate: "You have the latest version. A fix is on its way.",
  updateThrottled: "Checked recently. Try again in a few minutes.",
  updateFailed: "Couldn't check right now.",
  back: "Back",
  pinTitle: "Enter your PIN",
  pinBody: "Guest mode stays on until the right PIN is entered.",
  settings: "Settings",
  pinGroup: "PIN",
  pinRow: "PIN to exit guest mode",
  pinOn: "On",
  pinOff: "Off",
  setPin: "Set a PIN",
  changePin: "Change PIN",
  removePin: "Remove PIN",
  pinForgot: "Forgot your PIN? Reinstalling Curtain resets it.",
  pinNone: "Without a PIN, anyone using this browser can exit Guest mode.",
  sitesGroup: "Sites",
  sitesHint: "Curtain leaves a site that's off completely alone.",
  onSitesGroup: "On the sites",
  showPill: "Show the Guest mode pill",
  showPillHint:
    "When it's off, the toolbar icon still shows that Guest mode is on.",
  appearance: "Appearance",
  theme: "Popup theme",
  themeSystem: "System",
  themeLight: "Light",
  themeDark: "Dark",
  dataGroup: "Data",
  marksRow: "Chats shown in guest mode",
  marksNone: "None",
  clearAll: "Clear all",
  confirmClear: "Clear all?",
  resetRow: "Reset Curtain",
  reset: "Reset",
  confirmReset: "Reset everything?",
  resetHint: "Removes the PIN, marks and settings.",
  resetHintPin: "Removes the PIN, marks and settings. Needs your PIN.",
  uninstall: "Uninstall Curtain",
  newPinTitle: "Choose a PIN",
  newPinBody: "Four digits. You'll need them to exit Guest mode.",
  confirmPinTitle: "Enter it again",
  confirmPinBody: "To make sure it's the PIN you meant.",
  currentPinTitle: "Enter your current PIN",
  currentPinBody: "To make sure it's you.",
  pinMismatch: "Those didn't match. Try again.",
  shownInGuest: "Shown in guest mode",
  shownInGuestTip:
    "Old chats you chose to keep visible while Guest mode is on. Everything else from before stays hidden.",
  whatsThis: "What's this?",
  marksOnSiteOne: "1 chat on {site}",
  marksOnSiteMany: "{n} chats on {site}",
  marksOnSiteNone: "None on {site}",
  marksOne: "1 chat",
  marksMany: "{n} chats",
  clear: "Clear",
  confirmClearSite: "Clear them?",
  marksNote:
    "Mark a chat from its “…” menu on the site, with “Show in guest mode”. Curtain doesn't store chat titles, so only counts appear here.",
  more: "More",
  whatsNew: "What's new",
  help: "Help and FAQ",
  helpShort: "Help",
  suggest: "Suggest a feature",
  source: "Source code",
  privacy: "Privacy policy",
  rate: "Rate Curtain",
  rateShort: "Rate",
  version: "v{version}",
  opensInNewTab: "(opens in a new tab)",
  reportProblem: "Report a problem",
  whatHappened: "What happened?",
  whichSite: "On which site?",
  sharedLabel: "What will be shared",
  sharedNote:
    "Only this, never your chats, titles or links. You can review it on GitHub before sending.",
  openReport: "Open report on GitHub",
  copyDetails: "Copy details",
  copied: "Copied.",
  copyFailed: "Couldn't copy. Select the text above instead.",
} as const;

export type PopupText = Readonly<Record<keyof typeof POPUP_TEXT, string>>;
