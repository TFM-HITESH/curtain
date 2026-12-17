import type { StorageState } from "@/core";
import {
  onStateChanged,
  readState,
  setToolbarIcon,
  type ToolbarIcon,
} from "@/platform";
import { TOOLBAR_TEXT } from "@/ui";

/**
 * Keeps the toolbar icon in step with Guest mode. It's stored, so the icon
 * is set again whenever the worker starts, including after a browser restart.
 */

export interface ToolbarOptions {
  /** Only tests change this. */
  readonly setIcon?: (icon: ToolbarIcon) => Promise<void>;
}

function iconFor({ guest }: Pick<StorageState, "guest">): ToolbarIcon {
  const on = guest !== null;
  return { on, title: on ? TOOLBAR_TEXT.on : TOOLBAR_TEXT.off };
}

export function startToolbarIcon({
  setIcon = setToolbarIcon,
}: ToolbarOptions = {}): () => void {
  // Reads are answered in order, so the last one always shows the newest state.
  const refresh = () => {
    readState()
      .then((state) => setIcon(iconFor(state)))
      .catch(() => {
        // The icon is only a hint; Guest mode itself is unaffected.
      });
  };

  const stop = onStateChanged((changes) => {
    if (changes.guest !== undefined) refresh();
  });
  refresh();
  return stop;
}
