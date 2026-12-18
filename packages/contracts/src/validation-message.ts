import type { Schema } from "effect";

/**
 * The messages a check of a contract fails with, by their key in the catalog of `@zenvie/i18n`, with the values each
 * one shows (`undefined`: none). A contract names its message and never words it: the server sends no display text,
 * and the web app words it in the current Language (ADR 0004).
 */
export interface ValidationMessages {
  readonly validation_audience_empty: undefined;
  readonly validation_circle_name_forbidden_character: undefined;
  readonly validation_circle_name_required: undefined;
  readonly validation_circle_name_too_long: { readonly max: number };
  readonly validation_contribution_above_purchase_price: undefined;
  readonly validation_contribution_amount_too_high: undefined;
  readonly validation_currency_invalid: undefined;
  readonly validation_current_password_required: undefined;
  readonly validation_display_name_required: undefined;
  readonly validation_display_name_too_long: { readonly max: number };
  readonly validation_email_invalid: undefined;
  readonly validation_email_required: undefined;
  readonly validation_email_too_long: { readonly max: number };
  readonly validation_event_date_invalid: undefined;
  readonly validation_feedback_text_too_long: { readonly max: number };
  readonly validation_feedback_text_too_short: { readonly min: number };
  readonly validation_handle_invalid: undefined;
  readonly validation_handle_required: undefined;
  readonly validation_handle_too_long: { readonly max: number };
  readonly validation_handle_too_short: { readonly min: number };
  readonly validation_login_required: undefined;
  readonly validation_password_forbidden_character: undefined;
  readonly validation_password_required: undefined;
  readonly validation_password_too_long: { readonly max: number };
  readonly validation_password_too_short: { readonly min: number };
  readonly validation_reservation_comment_too_long: { readonly max: number };
  readonly validation_reservation_forbidden_character: undefined;
  readonly validation_wish_forbidden_character: undefined;
  readonly validation_wish_note_too_long: { readonly max: number };
  readonly validation_wish_price_invalid: undefined;
  readonly validation_wish_price_too_high: undefined;
  readonly validation_wish_title_required: undefined;
  readonly validation_wish_title_too_long: { readonly max: number };
  readonly validation_wish_url_invalid: undefined;
  readonly validation_wish_url_too_long: { readonly max: number };
  readonly validation_wishlist_name_forbidden_character: undefined;
  readonly validation_wishlist_name_required: undefined;
  readonly validation_wishlist_name_too_long: { readonly max: number };
}

export type ValidationKey = keyof ValidationMessages;

/** The `message` of a check is the key; `messageParams` carries the values the message shows. */
export interface ValidationAnnotations<Key extends ValidationKey> {
  readonly message: Key;
  readonly messageParams?: ValidationMessages[Key];
}

/** The annotations of a check that fails with the message `key`: `Schema.isNonEmpty(validationMessage("..."))`. */
export const validationMessage = <Key extends ValidationKey>(
  key: Key,
  ...[params]: ValidationMessages[Key] extends undefined
    ? []
    : [params: ValidationMessages[Key]]
) =>
  (params === undefined
    ? { message: key }
    : {
        message: key,
        messageParams: params,
      }) satisfies Schema.Annotations.Filter & ValidationAnnotations<Key>;
