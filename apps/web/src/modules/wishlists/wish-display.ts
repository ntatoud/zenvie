export const linkDomain = (url: string): string =>
  new URL(url).hostname.replace(/^www\./u, "");
