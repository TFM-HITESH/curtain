import { t } from "@/platform";

/**
 * Curtain's own text, read from the extension's message files so it can be
 * translated. Text with blanks to fill in is a function of the values.
 */
export const COVER_TEXT = {
  heading: t("cover_heading"),
  body: t("cover_body"),
  pageHeading: t("cover_pageHeading"),
  pageBody: t("cover_pageBody"),
  newChat: t("cover_newChat"),
  exit: t("cover_exit"),
  reveal: t("cover_reveal"),
} as const;

export type CoverText = typeof COVER_TEXT;

export const TOOLBAR_TEXT = {
  off: t("toolbar_off"),
  on: t("toolbar_on"),
} as const;

export const MENU_TEXT = {
  turnOn: t("menu_turnOn"),
  turnOff: t("menu_turnOff"),
  showChat: t("menu_showChat"),
  hideChat: t("menu_hideChat"),
} as const;

export const INDICATOR_TEXT = {
  label: t("indicator_label"),
  tooltip: t("indicator_tooltip"),
  announcement: t("indicator_announcement"),
  details: t("indicator_details"),
  exit: t("indicator_exit"),
} as const;

/** The notice that Guest mode just turned on. */
export const TOAST_TEXT = {
  title: t("toast_title"),
  detail: t("toast_detail"),
  exit: t("toast_exit"),
} as const;

export type ToastText = typeof TOAST_TEXT;

export type IndicatorText = typeof INDICATOR_TEXT;

/** The PIN dialog. */
export const PIN_TEXT = {
  exitTitle: t("pin_exitTitle"),
  exitBody: t("pin_exitBody"),
  revealTitle: t("pin_revealTitle"),
  revealBody: t("pin_revealBody"),
  digit: (n: string) => t("pin_digit", n),
  cancel: t("pin_cancel"),
  wrongOne: t("pin_wrongOne"),
  wrongMany: (n: string) => t("pin_wrongMany", n),
  lockedTitle: t("pin_lockedTitle"),
  lockedRetry: (time: string) => t("pin_lockedRetry", time),
  failed: t("pin_failed"),
} as const;

export type PinText = typeof PIN_TEXT;

/** What turning Guest mode on does, shown the first time. */
export const INTRO_TEXT = {
  title: t("intro_title"),
  pointHide: t("intro_pointHide"),
  pointSave: t("intro_pointSave"),
  pointBack: t("intro_pointBack"),
  pinOffer: t("intro_pinOffer"),
  setPin: t("intro_setPin"),
  pinSet: t("intro_pinSet"),
  pinAlreadySet: t("intro_pinAlreadySet"),
  pinChoose: t("intro_pinChoose"),
  pinConfirm: t("intro_pinConfirm"),
  pinHint: t("intro_pinHint"),
  pinMismatch: t("intro_pinMismatch"),
  back: t("intro_back"),
  cancel: t("intro_cancel"),
  turnOn: t("intro_turnOn"),
  failed: t("intro_failed"),
} as const;

export type IntroText = typeof INTRO_TEXT;

/** Product names stay the same in every language. */
export const SITE_NAMES = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
} as const;

/** The popup's home screen. */
export const POPUP_TEXT = {
  brand: t("popup_brand"),
  guestMode: t("popup_guestMode"),
  guestModeBody: t("popup_guestModeBody"),
  worksOn: t("popup_worksOn"),
  working: t("popup_working"),
  mayNeedUpdate: t("popup_mayNeedUpdate"),
  turnOn: t("popup_turnOn"),
  turnOnHint: t("popup_turnOnHint"),
  onStatus: t("popup_onStatus"),
  since: (time: string) => t("popup_since", time),
  chatsOne: t("popup_chatsOne"),
  chatsMany: (n: string) => t("popup_chatsMany", n),
  exit: t("popup_exit"),
  onNote: t("popup_onNote"),
  changedTitle: (site: string) => t("popup_changedTitle", site),
  changedBody: (site: string) => t("popup_changedBody", site),
  report: t("popup_report"),
  checkUpdate: t("popup_checkUpdate"),
  updateAvailable: t("popup_updateAvailable"),
  noUpdate: t("popup_noUpdate"),
  updateThrottled: t("popup_updateThrottled"),
  updateFailed: t("popup_updateFailed"),
  back: t("popup_back"),
  pinTitle: t("popup_pinTitle"),
  pinBody: t("popup_pinBody"),
  settings: t("popup_settings"),
  pinGroup: t("popup_pinGroup"),
  pinRow: t("popup_pinRow"),
  pinOn: t("popup_pinOn"),
  pinOff: t("popup_pinOff"),
  setPin: t("popup_setPin"),
  changePin: t("popup_changePin"),
  removePin: t("popup_removePin"),
  pinForgot: t("popup_pinForgot"),
  pinNone: t("popup_pinNone"),
  sitesGroup: t("popup_sitesGroup"),
  sitesHint: t("popup_sitesHint"),
  onSitesGroup: t("popup_onSitesGroup"),
  showPill: t("popup_showPill"),
  showPillHint: t("popup_showPillHint"),
  appearance: t("popup_appearance"),
  theme: t("popup_theme"),
  themeSystem: t("popup_themeSystem"),
  themeLight: t("popup_themeLight"),
  themeDark: t("popup_themeDark"),
  dataGroup: t("popup_dataGroup"),
  marksRow: t("popup_marksRow"),
  marksNone: t("popup_marksNone"),
  clearAll: t("popup_clearAll"),
  confirmClear: t("popup_confirmClear"),
  resetRow: t("popup_resetRow"),
  reset: t("popup_reset"),
  confirmReset: t("popup_confirmReset"),
  resetHint: t("popup_resetHint"),
  resetHintPin: t("popup_resetHintPin"),
  uninstall: t("popup_uninstall"),
  newPinTitle: t("popup_newPinTitle"),
  newPinBody: t("popup_newPinBody"),
  confirmPinTitle: t("popup_confirmPinTitle"),
  confirmPinBody: t("popup_confirmPinBody"),
  currentPinTitle: t("popup_currentPinTitle"),
  currentPinBody: t("popup_currentPinBody"),
  pinMismatch: t("popup_pinMismatch"),
  shownInGuest: t("popup_shownInGuest"),
  shownInGuestTip: t("popup_shownInGuestTip"),
  whatsThis: t("popup_whatsThis"),
  marksOnSiteOne: (site: string) => t("popup_marksOnSiteOne", site),
  marksOnSiteMany: (n: string, site: string) =>
    t("popup_marksOnSiteMany", [n, site]),
  marksOnSiteNone: (site: string) => t("popup_marksOnSiteNone", site),
  marksOne: t("popup_marksOne"),
  marksMany: (n: string) => t("popup_marksMany", n),
  clear: t("popup_clear"),
  confirmClearSite: t("popup_confirmClearSite"),
  marksNote: t("popup_marksNote"),
  more: t("popup_more"),
  news: t("popup_news"),
  whatsNew: t("popup_whatsNew"),
  help: t("popup_help"),
  welcomeTour: t("popup_welcomeTour"),
  helpShort: t("popup_helpShort"),
  suggest: t("popup_suggest"),
  source: t("popup_source"),
  privacy: t("popup_privacy"),
  rate: t("popup_rate"),
  rateShort: t("popup_rateShort"),
  version: (version: string) => t("popup_version", version),
  opensInNewTab: t("popup_opensInNewTab"),
  reportProblem: t("popup_reportProblem"),
  whatHappened: t("popup_whatHappened"),
  whichSite: t("popup_whichSite"),
  sharedLabel: t("popup_sharedLabel"),
  sharedNote: t("popup_sharedNote"),
  openReport: t("popup_openReport"),
  copyDetails: t("popup_copyDetails"),
  copied: t("popup_copied"),
  copyFailed: t("popup_copyFailed"),
} as const;

export type PopupText = typeof POPUP_TEXT;

/** The welcome page. */
export const WELCOME_TEXT = {
  brand: t("welcome_brand"),
  step: (n: string) => t("welcome_step", n),
  progress: t("welcome_progress"),
  introEyebrow: t("welcome_introEyebrow"),
  introTitle: t("welcome_introTitle"),
  introLead: t("welcome_introLead"),
  pointHideTitle: t("welcome_pointHideTitle"),
  pointHideText: t("welcome_pointHideText"),
  pointWorkTitle: t("welcome_pointWorkTitle"),
  pointWorkText: t("welcome_pointWorkText"),
  pointBackTitle: t("welcome_pointBackTitle"),
  pointBackText: t("welcome_pointBackText"),
  memoryNote: t("welcome_memoryNote"),
  worksOn: t("welcome_worksOn"),
  getStarted: t("welcome_getStarted"),
  underAMinute: t("welcome_underAMinute"),
  videoLabel: t("welcome_videoLabel"),
  videoCaption: t("welcome_videoCaption"),
  standInVideo: t("welcome_standInVideo"),
  pause: t("welcome_pause"),
  play: t("welcome_play"),
  pinEyebrow: t("welcome_pinEyebrow"),
  pinTitle: t("welcome_pinTitle"),
  pinLead: t("welcome_pinLead"),
  pinChoose: t("welcome_pinChoose"),
  pinConfirm: t("welcome_pinConfirm"),
  pinHint: t("welcome_pinHint"),
  pinMismatch: t("welcome_pinMismatch"),
  pinStored: t("welcome_pinStored"),
  pinAlreadySet: t("welcome_pinAlreadySet"),
  pinSaved: t("welcome_pinSaved"),
  skip: t("welcome_skip"),
  continue: t("welcome_continue"),
  pinPreviewTitle: t("welcome_pinPreviewTitle"),
  pinPreviewPrompt: t("welcome_pinPreviewPrompt"),
  pinPreviewNote: t("welcome_pinPreviewNote"),
  pinPreviewCaption: t("welcome_pinPreviewCaption"),
  findEyebrow: t("welcome_findEyebrow"),
  findTitle: t("welcome_findTitle"),
  closeTab: t("welcome_closeTab"),
  done: t("welcome_done"),
  standInShot: t("welcome_standInShot"),
  toolbarTitle: t("welcome_toolbarTitle"),
  toolbarText: t("welcome_toolbarText"),
  toolbarPuzzle: t("welcome_toolbarPuzzle"),
  toolbarPin: t("welcome_toolbarPin"),
  extensions: t("welcome_extensions"),
  anotherExtension: t("welcome_anotherExtension"),
  menuTitle: t("welcome_menuTitle"),
  menuText: t("welcome_menuText"),
  menuCallout: t("welcome_menuCallout"),
  shortcutTitle: t("welcome_shortcutTitle"),
  shortcutText: (keys: string) => t("welcome_shortcutText", keys),
} as const;

export type WelcomeText = typeof WELCOME_TEXT;
