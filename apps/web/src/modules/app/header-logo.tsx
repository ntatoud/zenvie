import { Logo } from "@zenvie/brand/logo";
import { m } from "@zenvie/i18n/messages";

import { letItSnow } from "#/modules/easter-egg/christmas/let-it-snow.ts";
import { useChristmasTheme } from "#/modules/easter-egg/christmas/use-christmas-theme.ts";

/** The logo of the top bar: in the Christmas theme, a button that lets it snow. */
export const HeaderLogo = () => {
  const isChristmas = useChristmasTheme();
  const logo = <Logo className="text-2xl" label={m.common_app_name()} />;

  if (!isChristmas) {
    return logo;
  }

  return (
    <button
      aria-label={m.christmas_let_it_snow()}
      className="focus-visible:ring-ring/50 cursor-pointer rounded-md outline-none select-none focus-visible:ring-3"
      onClick={letItSnow}
      type="button"
    >
      {logo}
    </button>
  );
};
