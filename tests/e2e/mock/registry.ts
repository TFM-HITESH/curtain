/**
 * The site registry for end-to-end builds: every real site, plus the mock
 * chat site the tests run against. `wxt build --mode e2e` uses this in place
 * of `src/sites`, so the rest of the build is exactly what ships.
 */
import {
  MATCH_PATTERNS as REAL_PATTERNS,
  sites as realSites,
} from "../../../src/sites/index";
import { MOCK_ORIGIN } from "./origin";
import { mockSite } from "./site";

export { siteForHost } from "../../../src/sites/index";

export const MATCH_PATTERNS = [...REAL_PATTERNS, `${MOCK_ORIGIN}/*`] as const;

export const sites = [...realSites, mockSite];
