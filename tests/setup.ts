import { fakeBrowser } from "wxt/testing/fake-browser";
import messages from "../public/_locales/en/messages.json";

interface Message {
  readonly message: string;
  readonly placeholders?: Readonly<
    Record<string, { readonly content: string }>
  >;
}

const english: Readonly<Record<string, Message>> = messages;

/**
 * Reads the English message file the way the browser does, so unit tests see
 * the real text. `$NAME$` is the named placeholder, `$1` its substitution.
 */
export function getMessage(
  name: string,
  substitutions?: string | string[],
): string {
  const entry = english[name];
  if (!entry) return "";
  const values =
    typeof substitutions === "string" ? [substitutions] : (substitutions ?? []);
  return entry.message.replace(/\$(\w+)\$/g, (match, placeholder: string) => {
    const content = entry.placeholders?.[placeholder.toLowerCase()]?.content;
    if (content === undefined) return match;
    return content.replace(/\$(\d)/g, (_, index: string) => {
      return values[Number(index) - 1] ?? "";
    });
  });
}

fakeBrowser.i18n.getMessage = getMessage as typeof fakeBrowser.i18n.getMessage;
