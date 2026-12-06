import { RiBookmarkLine, RiEyeOffLine, RiGroupLine } from "@remixicon/react";
import type { ReactNode } from "react";

import { GiftMark } from "@zenvie/brand/logo";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";

import { FriendWishCard } from "#/modules/friends/friend-wish-card.tsx";
import { Friends } from "#/modules/friends/friends-list.tsx";
import { SecretWishes } from "#/modules/friends/secret-wishes.tsx";
import {
  SAMPLE_CURRENCY,
  sampleFriends,
  sampleOwnedBoots,
  sampleOwnedWishes,
  sampleReservedBoots,
  sampleSecretWishes,
  sampleSecretWishTarget,
  sampleWishlist,
} from "#/modules/tour/tour-samples.ts";
import { WishCard } from "#/modules/wishlists/wish-card.tsx";
import type { WishActions } from "#/modules/wishlists/wish-card.tsx";
import { WishlistItem } from "#/modules/wishlists/wishlists-list.tsx";

// The scenes are inert: their menus never open, so no action ever runs.
const nothing = async () => {
  await Promise.resolve();
};

const NO_ACTIONS: WishActions = {
  archive: nothing,
  edit: nothing,
  remove: nothing,
};

/** Two tilted tiles behind the app's components, and a sticker bobbing at the corner. */
const Stage = ({
  children,
  sticker,
  tone,
}: {
  readonly children: ReactNode;
  readonly sticker: ReactNode;
  readonly tone: string;
}) => (
  <div className="relative w-full max-w-sm md:max-w-lg">
    <div
      className={`absolute inset-0 rotate-3 rounded-4xl opacity-30 ${tone}`}
    />
    <div className={`absolute inset-0 -rotate-2 rounded-4xl ${tone}`} />
    <div className="motion-safe:animate-pop-in relative flex flex-col gap-3 p-4 md:p-8">
      {children}
    </div>
    <span className="bg-card text-primary ring-border motion-safe:animate-float absolute -top-5 -right-2 flex size-14 items-center justify-center rounded-full shadow-lg ring-1 *:size-7 md:size-16">
      {sticker}
    </span>
  </div>
);

const Caption = ({ children }: { readonly children: ReactNode }) => (
  <figcaption className="bg-card text-card-foreground self-center rounded-full px-3 py-1 text-xs font-medium shadow-sm">
    {children}
  </figcaption>
);

// The gift sits 0.15em low in its own box: lifted back to the sticker's middle.
const WishlistsScene = () => (
  <Stage
    sticker={<GiftMark className="-translate-y-[0.15em] text-3xl" />}
    tone="bg-primary"
  >
    <ListCard>
      <WishlistItem wishlist={sampleWishlist()} />
    </ListCard>
    <ul className="motion-safe:animate-pop-in grid grid-cols-3 gap-2 *:odd:-rotate-2 *:even:translate-y-2 *:even:rotate-2">
      {sampleOwnedWishes().map((wish) => (
        <WishCard
          actions={NO_ACTIONS}
          currency={SAMPLE_CURRENCY}
          key={wish.id}
          wish={wish}
        />
      ))}
    </ul>
  </Stage>
);

const FriendsScene = () => (
  <Stage sticker={<RiGroupLine aria-hidden />} tone="bg-logo-bow">
    <Friends friends={sampleFriends()} />
    <ListCard>
      <WishlistItem wishlist={sampleWishlist()} />
    </ListCard>
  </Stage>
);

const ReservationsScene = () => (
  <Stage sticker={<RiBookmarkLine aria-hidden />} tone="bg-primary">
    <div className="grid grid-cols-2 gap-3">
      <figure className="flex -rotate-2 flex-col gap-2">
        <ul className="flex-1">
          <FriendWishCard
            currency={SAMPLE_CURRENCY}
            ownerName=""
            wish={sampleReservedBoots()}
          />
        </ul>
        <Caption>{m.tour_sample_friends_see()}</Caption>
      </figure>
      <figure className="flex translate-y-3 rotate-2 flex-col gap-2">
        <ul className="flex-1">
          <WishCard
            actions={NO_ACTIONS}
            currency={SAMPLE_CURRENCY}
            wish={sampleOwnedBoots()}
          />
        </ul>
        <Caption>{m.tour_sample_you_see()}</Caption>
      </figure>
    </div>
  </Stage>
);

const SecretWishesScene = () => (
  <Stage sticker={<RiEyeOffLine aria-hidden />} tone="bg-logo-bow">
    <SecretWishes
      target={sampleSecretWishTarget()}
      wishes={sampleSecretWishes()}
    />
  </Stage>
);

export const TOUR_SCENES = {
  friends: FriendsScene,
  reservations: ReservationsScene,
  "secret-wishes": SecretWishesScene,
  wishlists: WishlistsScene,
} as const;
