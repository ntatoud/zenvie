const LINK_PREVIEW_BOTS = [
  "Discordbot",
  "facebookexternalhit",
  "LinkedInBot",
  "Slackbot",
  "Slackbot-LinkExpanding",
  "TelegramBot",
  "Twitterbot",
  "WhatsApp",
] as const;

export const ROBOTS_TXT = [
  ...LINK_PREVIEW_BOTS.map((bot) => `User-agent: ${bot}`),
  "Allow: /",
  "",
  "User-agent: *",
  "Disallow: /",
  "",
].join("\n");

/** Sent on every response, which a crawler ignoring `robots.txt` still reads. */
export const X_ROBOTS_TAG = "noindex, nofollow, noarchive";
