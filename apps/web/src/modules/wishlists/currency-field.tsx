import type { ReactElement } from "react";

import { CURRENCIES } from "@zenvie/contracts/wishlists/wishlist";
import type { FieldComponents } from "@zenvie/form";
import { currencyName } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";

/**
 * Every currency a Wishlist accepts, as `EUR · Euro`, named in the current
 * Language. Called at render time: the Language is per request on the server.
 */
const currencyOptions = () =>
  CURRENCIES.map((code) => ({
    label: `${code} · ${currencyName(code)}`,
    value: code,
  }));

export const renderCurrencyField = (field: FieldComponents): ReactElement => (
  <field.Root>
    <field.Label>{m.wishlists_currency_label()}</field.Label>
    <field.Combobox
      options={currencyOptions()}
      placeholder={m.wishlists_currency_search()}
    />
  </field.Root>
);
