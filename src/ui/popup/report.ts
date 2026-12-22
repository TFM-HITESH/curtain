import { SITE_IDS, type SiteHealth, type SiteId } from "@/core";
import { h } from "../dom/h";
import { SITE_NAMES, type PopupText } from "../strings";
import { REPO } from "./links";
import { link, subHeader } from "./parts";

/**
 * Reporting a problem: a short choice, then exactly what will be shared,
 * then a pre-filled issue form or the same text to copy.
 *
 * The details are safe by construction. They hold versions, the site's name,
 * the names Curtain gives to parts of a page, and a few settings. They never
 * hold URLs, chat IDs, titles or anything from the page.
 */

/** What happened, worded exactly like the issue form's choices. */
export const PROBLEMS = [
  "Something that should be hidden is showing",
  "Something is missing, empty or looks broken",
  "Guest mode won't turn on or off",
  "Something else",
] as const;

export type Problem = (typeof PROBLEMS)[number];

export interface ReportDetails {
  readonly version: string;
  /** For example "Chrome 142". */
  readonly browser: string;
  /** For example "Windows". */
  readonly os: string;
  readonly site: SiteId;
  readonly health: SiteHealth;
  readonly pinSet: boolean;
  readonly showIndicator: boolean;
  readonly sitesOff: readonly SiteId[];
}

/** Part and feature names are Curtain's own, like `sidebar` or `menu:user`. */
const SAFE_NAME = /^[a-z][\w:.-]{0,39}$/i;
const MAX_NAMES = 12;

function names(list: readonly string[]): string[] {
  return list.filter((name) => SAFE_NAME.test(name)).slice(0, MAX_NAMES);
}

/** The details as plain text, exactly as they'll be shared. */
export function formatDetails(details: ReportDetails): string {
  const missing = names(details.health.missing);
  const failures = names(details.health.failures);
  const health =
    details.health.checkedAt === 0
      ? "not checked yet"
      : missing.length === 0 && failures.length === 0
        ? "everything found"
        : [
            missing.length > 0 && `missing ${missing.join(", ")}`,
            failures.length > 0 && `stopped ${failures.join(", ")}`,
          ]
            .filter(Boolean)
            .join("; ");
  const off = SITE_IDS.filter((site) => details.sitesOff.includes(site)).map(
    (site) => SITE_NAMES[site],
  );
  return [
    `Curtain: ${details.version}`,
    `Browser: ${details.browser} on ${details.os}`,
    `Site: ${SITE_NAMES[details.site]}`,
    `Page check: ${health}`,
    `PIN set: ${details.pinSet ? "yes" : "no"}`,
    `Pill: ${details.showIndicator ? "on" : "off"}`,
    `Sites off: ${off.length > 0 ? off.join(", ") : "none"}`,
  ].join("\n");
}

/** The site-change issue form, filled in with the choice and the details. */
export function reportIssueUrl(
  site: SiteId,
  problem: Problem,
  details: string,
): string {
  const params = new URLSearchParams({
    template: "site-change.yml",
    site: SITE_NAMES[site],
    problem,
    diagnostics: details,
  });
  return `${REPO}/issues/new?${params.toString()}`;
}

interface NavigatorLike {
  readonly userAgent: string;
  readonly userAgentData?: {
    readonly brands: readonly {
      readonly brand: string;
      readonly version: string;
    }[];
    readonly platform: string;
  };
}

const BRANDS = [
  "Microsoft Edge",
  "Opera",
  "Brave",
  "Vivaldi",
  "Google Chrome",
  "Chromium",
];

/** The browser and OS, by name and major version only. */
export function browserInfo(nav: NavigatorLike = navigator): {
  readonly browser: string;
  readonly os: string;
} {
  const data = nav.userAgentData;
  if (data) {
    const brand = BRANDS.map((name) =>
      data.brands.find((entry) => entry.brand === name),
    ).find(Boolean);
    return {
      browser: brand
        ? `${brand.brand.replace("Google ", "")} ${brand.version}`
        : "Chromium-based",
      os: data.platform || "Unknown OS",
    };
  }
  const ua = nav.userAgent;
  const firefox = /Firefox\/(\d+)/.exec(ua);
  const chrome = /Chrome\/(\d+)/.exec(ua);
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS X")
      ? "macOS"
      : ua.includes("CrOS")
        ? "ChromeOS"
        : ua.includes("Android")
          ? "Android"
          : ua.includes("Linux")
            ? "Linux"
            : "Unknown OS";
  return {
    browser: firefox
      ? `Firefox ${firefox[1] ?? ""}`
      : chrome
        ? `Chrome ${chrome[1] ?? ""}`
        : "Unknown browser",
    os,
  };
}

export interface ReportModel {
  /** The site to start with: the one in the tab, or the one that changed. */
  readonly site: SiteId | null;
  readonly problem?: Problem;
  /** Builds the details for a site. */
  readonly details: (site: SiteId) => ReportDetails;
}

export interface ReportActions {
  readonly back: () => void;
  readonly copy: (text: string) => Promise<void>;
}

let radioGroup = 0;

function radios<T extends string>(
  name: string,
  label: string,
  options: readonly (readonly [T, string])[],
  selected: T | null,
  onChange: (value: T) => void,
) {
  return h(
    "fieldset",
    { "data-choices": true },
    h("legend", { "data-label": true }, label),
    options.map(([value, text]) =>
      h(
        "label",
        { "data-choice": true },
        h("input", {
          type: "radio",
          name,
          value,
          checked: value === selected,
          onChange: () => {
            onChange(value);
          },
        }),
        h("span", null, text),
      ),
    ),
  );
}

export function renderReport(
  model: ReportModel,
  text: PopupText,
  actions: ReportActions,
): HTMLElement {
  radioGroup += 1;
  let site = model.site;
  let problem: Problem | null = model.problem ?? null;

  const preview = h("pre", {
    "data-details": true,
    id: "curtain-report-details",
  });
  const open = h(
    "a",
    {
      target: "_blank",
      rel: "noreferrer",
      "data-primary": true,
      "aria-describedby": "curtain-report-details",
    },
    text.openReport,
  );
  const status = h("p", { "data-muted": true, role: "status" });
  const copy = link(text.copyDetails, () => {
    if (!site) return;
    actions.copy(preview.textContent).then(
      () => {
        status.textContent = text.copied;
      },
      () => {
        status.textContent = text.copyFailed;
      },
    );
  });
  const shared = h(
    "section",
    {
      "data-shared": true,
      "aria-labelledby": "curtain-shared-label",
      hidden: true,
    },
    h(
      "h2",
      { id: "curtain-shared-label", "data-label": true },
      text.sharedLabel,
    ),
    preview,
    h("p", { "data-muted": true }, text.sharedNote),
    open,
    h("div", { "data-copy-row": true }, copy, status),
  );

  function update() {
    status.textContent = "";
    const ready = site !== null && problem !== null;
    shared.hidden = !ready;
    if (!site || !problem) {
      open.removeAttribute("href");
      return;
    }
    const details = formatDetails(model.details(site));
    preview.textContent = details;
    open.setAttribute("href", reportIssueUrl(site, problem, details));
  }

  const body = h(
    "main",
    { "data-body": true, "data-report": true },
    radios(
      `curtain-problem-${String(radioGroup)}`,
      text.whatHappened,
      PROBLEMS.map((value) => [value, value] as const),
      problem,
      (value) => {
        problem = value;
        update();
      },
    ),
    radios(
      `curtain-site-${String(radioGroup)}`,
      text.whichSite,
      SITE_IDS.map((id) => [id, SITE_NAMES[id]] as const),
      site,
      (value) => {
        site = value;
        update();
      },
    ),
    shared,
  );
  update();

  return h(
    "div",
    { "data-screen": "report" },
    subHeader(text.reportProblem, text, actions.back),
    body,
  );
}
