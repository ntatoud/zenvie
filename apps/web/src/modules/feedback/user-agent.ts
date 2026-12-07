import type { FeedbackContext } from "@zenvie/contracts/feedback/feedback";

type Context = typeof FeedbackContext.Type;

const UNKNOWN = "Unknown";

const browsers: readonly (readonly [string, RegExp])[] = [
  ["Edge", /Edg(?:e|A|iOS)?\/(?<version>\d+)/u],
  ["Opera", /OPR\/(?<version>\d+)/u],
  ["Samsung Internet", /SamsungBrowser\/(?<version>\d+)/u],
  ["Firefox", /(?:Firefox|FxiOS)\/(?<version>\d+)/u],
  ["Chrome", /(?:Chrome|CriOS)\/(?<version>\d+)/u],
  ["Safari", /Version\/(?<version>\d+).*Safari\//u],
];

const readBrowser = (userAgent: string) => {
  for (const [name, pattern] of browsers) {
    const version = pattern.exec(userAgent)?.groups?.version;

    if (version !== undefined) {
      return `${name} ${version}`;
    }
  }

  return UNKNOWN;
};

const isIpadAsMac = (userAgent: string, touchPoints: number) =>
  userAgent.includes("Macintosh") && touchPoints > 1;

const iosVersion = /(?:iPhone|CPU) OS (?<version>\d+(?:_\d+)*)/u;

const androidVersion = /Android (?<version>[\d.]+)/u;

const named = (pattern: string, name: string) => (userAgent: string) =>
  userAgent.includes(pattern) ? name : undefined;

const systems: readonly ((userAgent: string) => string | undefined)[] = [
  (userAgent) => {
    const version = iosVersion.exec(userAgent)?.groups?.version;

    return version === undefined
      ? undefined
      : `iOS ${version.replaceAll("_", ".")}`;
  },
  (userAgent) => {
    const version = androidVersion.exec(userAgent)?.groups?.version;

    return version === undefined ? undefined : `Android ${version}`;
  },
  named("Windows", "Windows"),
  named("CrOS", "ChromeOS"),
  named("Macintosh", "macOS"),
  named("Linux", "Linux"),
];

const readOs = (userAgent: string, touchPoints: number) => {
  if (isIpadAsMac(userAgent, touchPoints)) {
    return "iPadOS";
  }

  for (const read of systems) {
    const os = read(userAgent);

    if (os !== undefined) {
      return os;
    }
  }

  return UNKNOWN;
};

const readDevice = (userAgent: string, touchPoints: number) => {
  if (userAgent.includes("iPad") || isIpadAsMac(userAgent, touchPoints)) {
    return "tablet";
  }

  if (userAgent.includes("Mobile")) {
    return "phone";
  }

  return userAgent.includes("Android") ? "tablet" : "desktop";
};

export const parseUserAgent = (userAgent: string, touchPoints: number) =>
  ({
    browser: readBrowser(userAgent),
    device: readDevice(userAgent, touchPoints),
    os: readOs(userAgent, touchPoints),
  }) satisfies Pick<Context, "browser" | "device" | "os">;
