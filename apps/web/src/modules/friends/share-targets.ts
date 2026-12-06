interface ShareContent {
  readonly message: string;
  readonly url: string;
}

export const shareText = (message: string, url: string): string => {
  const words = message.trim();

  return words === "" ? url : `${words}\n\n${url}`;
};

const encodedText = ({ message, url }: ShareContent): string =>
  encodeURIComponent(shareText(message, url));

/**
 * The URL that opens each app ready to send the Invite link. Telegram takes
 * the words and the link apart; Facebook takes only the link, and ignores
 * any text a page passes it.
 */
const shareUrls = {
  facebook: ({ url }: ShareContent) =>
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  sms: (content: ShareContent) => `sms:?&body=${encodedText(content)}`,
  telegram: ({ message, url }: ShareContent) =>
    `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message.trim())}`,
  whatsapp: (content: ShareContent) =>
    `https://wa.me/?text=${encodedText(content)}`,
} satisfies Record<string, (content: ShareContent) => string>;

export type ShareTarget = keyof typeof shareUrls;

export const shareTargets: readonly ShareTarget[] = [
  "whatsapp",
  "facebook",
  "telegram",
  "sms",
];

export const shareUrl = (target: ShareTarget, content: ShareContent): string =>
  shareUrls[target](content);
