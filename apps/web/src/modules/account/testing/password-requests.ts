import { onTestFinished, vi } from "vite-plus/test";

import { stubApi } from "#/lib/test-utils.tsx";
import type { Answer } from "#/lib/test-utils.tsx";

/** Answers each request with the next of `answers`, in the order sent; returns what was sent. */
export const serve = (...answers: readonly Answer[]) => {
  let answered = 0;

  return stubApi(() => {
    const answer = answers[answered] ?? { status: 500 };
    answered += 1;

    return answer;
  });
};

interface Download {
  readonly fileName: string;
  readonly file: Blob;
}

// Spies only observe: the click really downloads, which the test browser discards.
export const watchDownloads = () => {
  const createObjectURL = vi.spyOn(URL, "createObjectURL");
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click");

  onTestFinished(() => {
    createObjectURL.mockRestore();
    click.mockRestore();
  });

  return (): Download[] => {
    const files = new Map<string, Blob>();

    for (const [index, [file]] of createObjectURL.mock.calls.entries()) {
      const result = createObjectURL.mock.results[index];

      if (file instanceof Blob && result?.type === "return") {
        files.set(result.value, file);
      }
    }

    return click.mock.contexts.flatMap((link) => {
      const file =
        link instanceof HTMLAnchorElement ? files.get(link.href) : undefined;

      return link instanceof HTMLAnchorElement && file !== undefined
        ? [{ file, fileName: link.download }]
        : [];
    });
  };
};

export const ADA_EXPORT = {
  circles: [],
  exportedAt: "2026-12-03T09:30:00.000Z",
  format: "zenvie-data-export",
  friends: [],
  inviteLink: null,
  profilePicture: null,
  reservations: [],
  secretWishes: [],
  sessions: [
    {
      expiresAt: "2026-12-10T09:00:00.000Z",
      id: "session-1",
      lastsUntil: "2027-01-02T09:00:00.000Z",
      signedInAt: "2026-12-03T09:00:00.000Z",
    },
  ],
  user: {
    displayName: "Ada",
    email: "ada@example.com",
    handle: "ada",
    id: "user-1",
    role: null,
    signedUpAt: "2026-11-01T08:00:00.000Z",
  },
  version: 1,
  wishlists: [],
};
