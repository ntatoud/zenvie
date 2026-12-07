import { describe, expect, it } from "vite-plus/test";

import { parseUserAgent } from "#/modules/feedback/user-agent.ts";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";

const IPAD_DESKTOP_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";

const ANDROID_PHONE_CHROME =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const ANDROID_TABLET_SAMSUNG =
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Safari/537.36";

const WINDOWS_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70";

const MAC_FIREFOX =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0";

const LINUX_OPERA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0";

const CHROMEOS_CHROME =
  "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const NO_TOUCH = 0;
const TOUCH = 5;

describe(parseUserAgent, () => {
  it.each([
    [
      IPHONE_SAFARI,
      NO_TOUCH,
      { browser: "Safari 18", device: "phone", os: "iOS 18.1" },
    ],
    [
      IPHONE_CHROME,
      NO_TOUCH,
      { browser: "Chrome 131", device: "phone", os: "iOS 17.5" },
    ],
    [
      ANDROID_PHONE_CHROME,
      NO_TOUCH,
      { browser: "Chrome 131", device: "phone", os: "Android 15" },
    ],
    [
      ANDROID_TABLET_SAMSUNG,
      NO_TOUCH,
      { browser: "Samsung Internet 26", device: "tablet", os: "Android 14" },
    ],
    [
      WINDOWS_EDGE,
      NO_TOUCH,
      { browser: "Edge 131", device: "desktop", os: "Windows" },
    ],
    [
      MAC_FIREFOX,
      NO_TOUCH,
      { browser: "Firefox 133", device: "desktop", os: "macOS" },
    ],
    [
      LINUX_OPERA,
      NO_TOUCH,
      { browser: "Opera 115", device: "desktop", os: "Linux" },
    ],
    [
      CHROMEOS_CHROME,
      NO_TOUCH,
      { browser: "Chrome 131", device: "desktop", os: "ChromeOS" },
    ],
  ])("reads %s", (userAgent, touchPoints, expected) => {
    expect(parseUserAgent(userAgent, touchPoints)).toStrictEqual(expected);
  });

  it("takes a Mac with a touch screen for an iPad, which says it is a Mac", () => {
    expect(parseUserAgent(IPAD_DESKTOP_SAFARI, TOUCH)).toStrictEqual({
      browser: "Safari 18",
      device: "tablet",
      os: "iPadOS",
    });
  });

  it("says Unknown for what it cannot read", () => {
    expect(parseUserAgent("curl/8.7.1", NO_TOUCH)).toStrictEqual({
      browser: "Unknown",
      device: "desktop",
      os: "Unknown",
    });
  });
});
