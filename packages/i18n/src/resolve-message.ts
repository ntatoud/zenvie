import type {
  ValidationKey,
  ValidationMessages,
} from "@zenvie/contracts/validation-message";

import { m } from "#/paraglide/messages.js";

export type MessageParams = Readonly<Record<string, string | number>>;

type ValidationWording = {
  readonly [Key in ValidationKey]: (params: ValidationMessages[Key]) => string;
};

const validationWording: ValidationWording = {
  validation_audience_empty: m.validation_audience_empty,
  validation_circle_name_forbidden_character:
    m.validation_circle_name_forbidden_character,
  validation_circle_name_required: m.validation_circle_name_required,
  validation_circle_name_too_long: m.validation_circle_name_too_long,
  validation_contribution_above_purchase_price:
    m.validation_contribution_above_purchase_price,
  validation_contribution_amount_too_high:
    m.validation_contribution_amount_too_high,
  validation_currency_invalid: m.validation_currency_invalid,
  validation_current_password_required: m.validation_current_password_required,
  validation_display_name_required: m.validation_display_name_required,
  validation_display_name_too_long: m.validation_display_name_too_long,
  validation_email_invalid: m.validation_email_invalid,
  validation_email_required: m.validation_email_required,
  validation_email_too_long: m.validation_email_too_long,
  validation_event_date_invalid: m.validation_event_date_invalid,
  validation_feedback_text_too_long: m.validation_feedback_text_too_long,
  validation_feedback_text_too_short: m.validation_feedback_text_too_short,
  validation_handle_invalid: m.validation_handle_invalid,
  validation_handle_required: m.validation_handle_required,
  validation_handle_too_long: m.validation_handle_too_long,
  validation_handle_too_short: m.validation_handle_too_short,
  validation_login_required: m.validation_login_required,
  validation_password_forbidden_character:
    m.validation_password_forbidden_character,
  validation_password_required: m.validation_password_required,
  validation_password_too_long: m.validation_password_too_long,
  validation_password_too_short: m.validation_password_too_short,
  validation_reservation_comment_too_long:
    m.validation_reservation_comment_too_long,
  validation_reservation_forbidden_character:
    m.validation_reservation_forbidden_character,
  validation_wish_forbidden_character: m.validation_wish_forbidden_character,
  validation_wish_note_too_long: m.validation_wish_note_too_long,
  validation_wish_price_invalid: m.validation_wish_price_invalid,
  validation_wish_price_too_high: m.validation_wish_price_too_high,
  validation_wish_title_required: m.validation_wish_title_required,
  validation_wish_title_too_long: m.validation_wish_title_too_long,
  validation_wish_url_invalid: m.validation_wish_url_invalid,
  validation_wish_url_too_long: m.validation_wish_url_too_long,
  validation_wishlist_name_forbidden_character:
    m.validation_wishlist_name_forbidden_character,
  validation_wishlist_name_required: m.validation_wishlist_name_required,
  validation_wishlist_name_too_long: m.validation_wishlist_name_too_long,
};

const isValidationKey = (message: string): message is ValidationKey =>
  Object.hasOwn(validationWording, message);

const word = (key: ValidationKey, params: MessageParams | undefined) => {
  // SAFETY: `schemaFormOptions` passes the `messageParams` that `validationMessage` annotated with this key.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see SAFETY
  const wording = validationWording[key] as (
    params: MessageParams | undefined
  ) => string;

  return wording(params);
};

/**
 * Words the key a contract check names (`validationMessage`), with the values it shows, in the current Language;
 * text already worded, such as a `SubmitFailedError`'s, stays as it is.
 */
export const resolveMessage = (message: string, params?: MessageParams) =>
  isValidationKey(message) ? word(message, params) : message;
