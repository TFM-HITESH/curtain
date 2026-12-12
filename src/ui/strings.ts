/**
 * Text shown inside the sites. These move to the extension's message files
 * once they exist, so they can be translated.
 */
export const COVER_TEXT = {
  heading: "This chat is hidden",
  body: "You're in Guest mode. Chats from before this session aren't shown.",
  pageHeading: "This page is hidden",
  pageBody:
    "You're in Guest mode. Things from before this session aren't shown.",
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
  showChat: "Show in guest mode",
  hideChat: "Don't show in guest mode",
} as const;

export const INDICATOR_TEXT = {
  label: "Guest mode",
  announcement: "Guest mode on",
  details: "Guest mode is on. Only chats from this session are shown.",
  exit: "Exit guest mode",
} as const;

/** The notice that Guest mode just turned on. */
export const TOAST_TEXT = {
  title: "Guest mode on",
  detail: "Past chats are hidden",
  exit: "Exit",
} as const;

export type ToastText = Readonly<Record<keyof typeof TOAST_TEXT, string>>;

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

/** What turning Guest mode on does, shown the first time. */
export const INTRO_TEXT = {
  title: "Turn on Guest mode",
  pointHide: "Chats from before now are hidden.",
  pointSave: "New chats still work and save to your account.",
  pointBack: "Exit Guest mode to bring everything back.",
  pinOffer: "Add a PIN so only you can exit.",
  setPin: "Set a PIN",
  pinSet: "PIN set. Only you can exit.",
  pinAlreadySet: "Your PIN protects exiting.",
  pinChoose: "Choose 4 digits",
  pinConfirm: "Type it again",
  pinHint: "Forgot it later? Reinstalling Curtain resets it.",
  pinMismatch: "Those didn't match. Try again.",
  back: "Back",
  cancel: "Cancel",
  turnOn: "Turn on",
  failed: "Something went wrong. Try again.",
} as const;

export type IntroText = Readonly<Record<keyof typeof INTRO_TEXT, string>>;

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
  news: "Something new since the last update",
  whatsNew: "What's new",
  help: "Help and FAQ",
  welcomeTour: "Welcome tour",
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

/** The welcome page. `{n}` is filled in. */
export const WELCOME_TEXT = {
  brand: "Curtain",
  step: "Step {n} of 3",
  progress: "Welcome steps",
  introEyebrow: "Welcome to Curtain",
  introTitle: "Guest mode for your AI chats",
  introLead:
    "Lend someone your laptop or share your screen without showing your chat history.",
  pointHideTitle: "Past chats step out of view",
  pointHideText:
    "The sidebar, search and projects show only chats from this session.",
  pointWorkTitle: "New chats still work and save",
  pointWorkText: "It's your own account, just without the history on show.",
  pointBackTitle: "Everything comes back when you exit",
  pointBackText: "Optionally behind a 4-digit PIN that only you know.",
  memoryNote:
    "The assistant may still remember past chats and use them in its answers. To stop that, turn off memory in the site's settings.",
  worksOn: "Works on",
  getStarted: "Get started",
  underAMinute: "Takes under a minute",
  videoLabel: "Guest mode hiding past chats, then bringing them back",
  videoCaption:
    "Turning Guest mode on and off in ChatGPT, Claude and Gemini, recorded on test accounts",
  standInVideo: "Stand-in until the recording is made",
  pause: "Pause animation",
  play: "Play animation",
  pinEyebrow: "Optional",
  pinTitle: "Protect exiting with a PIN",
  pinLead:
    "Without a PIN, anyone at your computer can exit Guest mode. With one, only you can bring your chats back.",
  pinChoose: "Choose 4 digits",
  pinConfirm: "Type it again",
  pinHint:
    "You'll type it twice. Forgot it later? Reinstalling Curtain resets it.",
  pinMismatch: "Those didn't match. Try again.",
  pinStored:
    "Stored only on this device, as a salted hash. Never sent anywhere.",
  pinAlreadySet:
    "A PIN is already set. You can change it in the popup's settings.",
  pinSaved: "PIN set.",
  skip: "Skip for now",
  continue: "Continue",
  pinPreviewTitle: "Exit guest mode",
  pinPreviewPrompt: "Enter your PIN",
  pinPreviewNote: "Guest mode stays on until the right PIN is entered.",
  pinPreviewCaption: "What someone sees if they try to exit Guest mode",
  findEyebrow: "You're all set",
  findTitle: "Ways to turn it on",
  closeTab: "You can close this tab.",
  done: "Done",
  standInShot: "Stand-in screenshot",
  toolbarTitle: "From your toolbar",
  toolbarText:
    "Chrome hides new extensions behind the puzzle piece. Pin Curtain once and it's always one click away; its icon fills in while Guest mode is on.",
  toolbarPuzzle: "1. Puzzle piece",
  toolbarPin: "2. Pin",
  extensions: "Extensions",
  anotherExtension: "Another extension",
  menuTitle: "From each site's menu",
  menuText:
    "ChatGPT, Claude and Gemini each get a Guest mode item in their own profile menu, right where you'd expect it.",
  menuCallout: "Your profile menu",
  shortcutTitle: "With a shortcut",
  shortcutText:
    "Press {keys} on any chat site and Guest mode turns on everywhere. Press it again to open Curtain and exit.",
} as const;

export type WelcomeText = Readonly<Record<keyof typeof WELCOME_TEXT, string>>;
