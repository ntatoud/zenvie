import { CURRENCIES } from "@zenvie/contracts/wishlists/wishlist";
import type { FieldComponents } from "@zenvie/form";
import { currencyName } from "@zenvie/i18n/format";
import { m } from "@zenvie/i18n/messages";

const currencyOptions = () =>
  CURRENCIES.map((code) => ({
    label: `${code} · ${currencyName(code)}`,
    value: code,
  }));

export const renderCurrencyField = (field: FieldComponents) => (
  <field.Root>
    <field.Label>{m.wishlists_currency_label()}</field.Label>
    <field.Combobox
      options={currencyOptions()}
      placeholder={m.wishlists_currency_search()}
    />
  </field.Root>
);
