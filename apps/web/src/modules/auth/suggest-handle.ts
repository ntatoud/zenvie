import {
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
} from "@zenvie/contracts/users/handle";

/**
 * A Handle made from a display name, or `""` when too little of it is left:
 * `Élodie Martin` gives `elodie_martin`. It always meets the Handle rule of
 * the contract; whether it is free is only known on submit.
 */
export const suggestHandle = (displayName: string) => {
  const suggestion = displayName
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\s/gu, "_")
    .replaceAll(/[^a-z0-9_]/gu, "")
    .replace(/^[^a-z]+/u, "")
    .slice(0, HANDLE_MAX_LENGTH);

  return suggestion.length < HANDLE_MIN_LENGTH ? "" : suggestion;
};
