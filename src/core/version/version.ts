/**
 * Whether an update brings something worth a look in "What's new".
 *
 * Releases follow semantic versioning: a minor or major release adds or
 * changes features, while a patch only fixes things. So only the first two
 * numbers count. Anything that isn't a plain three-part version, like a
 * missing previous version or a downgrade, counts as nothing new.
 */

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

function parse(version: string | undefined): [number, number] | null {
  const match = version === undefined ? null : VERSION.exec(version);
  if (!match) return null;
  return [Number(match[1]), Number(match[2])];
}

/** True when `current` is a newer minor or major release than `previous`. */
export function isFeatureUpdate(
  previous: string | undefined,
  current: string,
): boolean {
  const before = parse(previous);
  const after = parse(current);
  if (!before || !after) return false;
  const [major, minor] = after;
  return major > before[0] || (major === before[0] && minor > before[1]);
}
