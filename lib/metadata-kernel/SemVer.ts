/**
 * SemVer Utilities — نسخه‌بندی semantic
 *
 * Extract شده از MetadataKernel.ts برای کاهش پیچیدگی (Fitness Function).
 */

export interface SemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease?: string;
}

export function parseSemVer(v: string): SemVer {
  const match = v.match(/^(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?$/);
  if (!match) {
    throw new Error(`نسخه نامعتبر: ${v}`);
  }
  return {
    major: parseInt(match[1], 10),
    minor: parseInt(match[2], 10),
    patch: parseInt(match[3], 10),
    prerelease: match[4],
  };
}

export function semVerToString(v: SemVer): string {
  return `${v.major}.${v.minor}.${v.patch}${v.prerelease ? '-' + v.prerelease : ''}`;
}

export function compareSemVer(a: SemVer, b: SemVer): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.prerelease && !b.prerelease) return -1;
  if (!a.prerelease && b.prerelease) return 1;
  if (a.prerelease && b.prerelease) return a.prerelease.localeCompare(b.prerelease);
  return 0;
}

export function satisfies(version: SemVer, min: SemVer, max?: SemVer): boolean {
  if (compareSemVer(version, min) < 0) return false;
  if (max && compareSemVer(version, max) > 0) return false;
  return true;
}
