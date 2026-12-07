export const linkDomain = (url: string) =>
  new URL(url).hostname.replace(/^www\./u, "");
