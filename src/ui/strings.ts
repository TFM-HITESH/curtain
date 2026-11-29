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
