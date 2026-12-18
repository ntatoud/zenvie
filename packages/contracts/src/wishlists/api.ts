import { Schema } from "effect";
import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from "effect/http-api";

import { Authenticated } from "#/auth/authenticated.ts";
import { documented } from "#/auth/permissions.ts";
import { CircleNotFound } from "#/circles/circle.ts";
import { FeatureOff } from "#/feature-flags/feature-flag.ts";
import { FriendNotFound } from "#/friends/friend.ts";
import {
  HTTP_CONFLICT,
  HTTP_CREATED,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  HTTP_UNPROCESSABLE_CONTENT,
  HTTP_UNSUPPORTED_MEDIA_TYPE,
} from "#/http-status.ts";
import { tooLarge } from "#/profile-pictures/body-limit.ts";
import {
  PictureNotWebp,
  PictureWrongSize,
} from "#/profile-pictures/profile-picture.ts";
import { ArchivedWish, ArchiveWish } from "#/wishlists/archived-wish.ts";
import { SetAudience } from "#/wishlists/audience.ts";
import {
  AbovePurchasePrice,
  AlreadyContributing,
  ContributionInput,
  ContributionNotFound,
  MyContribution,
  NotOpenToSharing,
  OwnReservation,
  ReservationPurchasePrice,
  ReservationSharing,
} from "#/wishlists/contribution.ts";
import {
  FriendSecretWish,
  FriendWishlistList,
  OpenedFriendWishlist,
} from "#/wishlists/friend-wishlist.ts";
import { ListedWishlist } from "#/wishlists/listed-wishlist.ts";
import {
  MyReservation,
  OwnWish,
  ReservationInput,
  ReservationNotFound,
  ReserveInput,
  WishAlreadyReserved,
  WishArchived,
} from "#/wishlists/reservation.ts";
import { ReservedGroup, ReservationStillLive } from "#/wishlists/reserved.ts";
import {
  SecretWishInput,
  SecretWishReserved,
} from "#/wishlists/secret-wish.ts";
import {
  PictureNotCopied,
  WishPictureAddress,
  WishPictureBodyLimit,
  WishPictureBytes,
  WishPictureUrl,
} from "#/wishlists/wish-picture.ts";
import {
  CopyWish,
  OwnedWish,
  WishId,
  WishInput,
  WishNotFound,
} from "#/wishlists/wish.ts";
import {
  ChangeCurrency,
  NewWishlist,
  Rename,
  SetEventDate,
  Wishlist,
  WISHLIST_LIMIT,
  WishlistId,
  WishlistLimitReached,
  WishlistNotFound,
} from "#/wishlists/wishlist.ts";

const params = { id: WishlistId };

const notFound = WishlistNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND));

const wishParams = { id: WishId };

const friendNotFound = FriendNotFound.pipe(
  HttpApiSchema.status(HTTP_NOT_FOUND)
);

const circleNotFound = CircleNotFound.pipe(
  HttpApiSchema.status(HTTP_NOT_FOUND)
);

const wishNotFound = WishNotFound.pipe(HttpApiSchema.status(HTTP_NOT_FOUND));

const reservationNotFound = ReservationNotFound.pipe(
  HttpApiSchema.status(HTTP_NOT_FOUND)
);

const wishArchived = WishArchived.pipe(HttpApiSchema.status(HTTP_CONFLICT));

const featureOff = FeatureOff.pipe(HttpApiSchema.status(HTTP_NOT_FOUND));

const contributionNotFound = ContributionNotFound.pipe(
  HttpApiSchema.status(HTTP_NOT_FOUND)
);

const abovePurchasePrice = AbovePurchasePrice.pipe(
  HttpApiSchema.status(HTTP_CONFLICT)
);

const setPicture = <
  const Name extends string,
  const Path extends "/secret-wishes/:id/picture" | "/wishes/:id/picture",
>(
  name: Name,
  path: Path
) =>
  HttpApiEndpoint.put(name, path, {
    error: [
      wishNotFound,
      tooLarge,
      PictureNotWebp.pipe(HttpApiSchema.status(HTTP_UNSUPPORTED_MEDIA_TYPE)),
      PictureWrongSize.pipe(HttpApiSchema.status(HTTP_UNPROCESSABLE_CONTENT)),
    ],
    params: wishParams,
    payload: WishPictureBytes,
    success: WishPictureUrl,
  }).middleware(WishPictureBodyLimit);

const copyPicture = <
  const Name extends string,
  const Path extends
    | "/secret-wishes/:id/picture/address"
    | "/wishes/:id/picture/address",
>(
  name: Name,
  path: Path
) =>
  HttpApiEndpoint.put(name, path, {
    error: [
      wishNotFound,
      PictureNotCopied.pipe(HttpApiSchema.status(HTTP_UNPROCESSABLE_CONTENT)),
    ],
    params: wishParams,
    payload: WishPictureAddress,
    success: WishPictureUrl,
  });

const COPY_PICTURE =
  "Sets or replaces the Wish picture with a copy of the image at `address`, fetched by the server from a public `http(s)` address only, after every redirect, within 10 s and 5 MB, fitted inside 1200×1200 and encoded as WebP; answers its URL. 422 PictureNotCopied when the fetch or the conversion fails, changing nothing.";

const SET_PICTURE =
  "Sets or replaces the Wish picture with the body, a WebP within 1200×1200 of at most 400 KB, and answers its URL. 413 PictureTooLarge, 415 PictureNotWebp (by its first bytes) and 422 PictureWrongSize, changing nothing.";

const REMOVE_PICTURE =
  "Removes the Wish picture: its URL stops loading soon after. Succeeds when there was none.";

export class WishlistsApi extends HttpApiGroup.make("wishlists")
  .add(
    HttpApiEndpoint.get("list", "/wishlists", {
      success: Schema.Array(ListedWishlist),
    }).annotateMerge(
      documented(
        "wishlists:read",
        "The signed-in User's live Wishlists: upcoming ones, soonest event date first; then undated ones, newest first; then past ones, most recent event date first. A Wishlist is past once its event date is before today in UTC."
      )
    )
  )
  .add(
    HttpApiEndpoint.post("create", "/wishlists", {
      error: [
        WishlistLimitReached.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
        circleNotFound,
        friendNotFound,
      ],
      payload: NewWishlist,
      success: Wishlist.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      documented(
        "wishlists:create",
        `Creates a Wishlist of the signed-in User, shown to All Friends unless \`audience\` says otherwise. 404 when a Some names a Circle or a Friend that is not the caller's; 409 when they already have ${WISHLIST_LIMIT} live Wishlists, the most a User may own; a deleted one does not count.`
      )
    )
  )
  .add(
    HttpApiEndpoint.put("rename", "/wishlists/:id/name", {
      error: notFound,
      params,
      payload: Rename,
      success: Wishlist,
    }).annotateMerge(documented("wishlists:update", "Renames the Wishlist."))
  )
  .add(
    HttpApiEndpoint.put("changeCurrency", "/wishlists/:id/currency", {
      error: notFound,
      params,
      payload: ChangeCurrency,
      success: Wishlist,
    }).annotateMerge(
      documented(
        "wishlists:update",
        "Changes the currency of the Wishlist's prices."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("setEventDate", "/wishlists/:id/event-date", {
      error: notFound,
      params,
      payload: SetEventDate,
      success: Wishlist,
    }).annotateMerge(
      documented(
        "wishlists:update",
        "Sets the event date of the Wishlist, or clears it with null. For information only."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("setAudience", "/wishlists/:id/audience", {
      error: [notFound, circleNotFound, friendNotFound],
      params,
      payload: SetAudience,
      success: Wishlist,
    }).annotateMerge(
      documented(
        "wishlists:update",
        "Sets who among the caller's Friends sees the Wishlist: All Friends, Only me, or Some, naming at least one of the caller's Circles or Friends. 404 for a Circle or a Friend that is not the caller's, whoever it is."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("delete", "/wishlists/:id", {
      error: notFound,
      params,
    }).annotateMerge(
      documented(
        "wishlists:delete",
        "Deletes the Wishlist. It no longer counts toward the one-Wishlist limit."
      )
    )
  )
  .add(
    HttpApiEndpoint.get("wishes", "/wishlists/:id/wishes", {
      error: notFound,
      params,
      success: Schema.Array(OwnedWish),
    }).annotateMerge(
      documented(
        "wishes:read",
        "The live Wishes of the Wishlist that are not archived, newest first."
      )
    )
  )
  .add(
    HttpApiEndpoint.post("addWish", "/wishlists/:id/wishes", {
      error: notFound,
      params,
      payload: WishInput,
      success: OwnedWish.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      documented("wishes:create", "Adds a Wish to the Wishlist.")
    )
  )
  .add(
    HttpApiEndpoint.post("copyWish", "/wishes/:id/copy", {
      error: [wishNotFound, notFound, featureOff],
      params: wishParams,
      payload: CopyWish,
      success: OwnedWish.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      documented(
        "wishes:create",
        "Adds a copy of a Wish to `wishlistId`, one of the caller's live Wishlists: the caller's own Wish, archived or not, or a live Wish of a Friend's the caller sees, Secret Wishes included. The copy is a new Wish with its title and link, and its price only when both Wishlists share a currency. Never its note, Wish picture, Reservation, Contributions or archive state; the Wish copied is unchanged and its Owner is not told. 404 WishNotFound for a Wish the caller cannot copy, as for one that does not exist; 404 WishlistNotFound for a target that is not the caller's live Wishlist, or is the Wish's own; 404 FeatureOff while the `copy-wish` Feature flag is off."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("editWish", "/wishes/:id", {
      error: wishNotFound,
      params: wishParams,
      payload: WishInput,
      success: OwnedWish,
    }).annotateMerge(documented("wishes:update", "Replaces a Wish's fields."))
  )
  .add(
    HttpApiEndpoint.delete("deleteWish", "/wishes/:id", {
      error: wishNotFound,
      params: wishParams,
    }).annotateMerge(documented("wishes:delete", "Deletes a Wish."))
  )
  .add(
    setPicture("setWishPicture", "/wishes/:id/picture").annotateMerge(
      documented("wishes:update", `${SET_PICTURE} 404 as for an edit.`)
    )
  )
  .add(
    copyPicture("copyWishPicture", "/wishes/:id/picture/address").annotateMerge(
      documented("wishes:update", `${COPY_PICTURE} 404 as for an edit.`)
    )
  )
  .add(
    HttpApiEndpoint.delete("removeWishPicture", "/wishes/:id/picture", {
      error: wishNotFound,
      params: wishParams,
    }).annotateMerge(
      documented("wishes:update", `${REMOVE_PICTURE} 404 as for an edit.`)
    )
  )
  .add(
    HttpApiEndpoint.post("archiveWish", "/wishes/:id/archive", {
      error: wishNotFound,
      params: wishParams,
      payload: ArchiveWish,
      success: ArchivedWish,
    }).annotateMerge(
      documented(
        "wishes:archive",
        "Archives a live Wish with a reason, moving it to History. 404 for a Wish already archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("restoreWish", "/wishes/:id/archive", {
      error: wishNotFound,
      params: wishParams,
      success: OwnedWish,
    }).annotateMerge(
      documented(
        "wishes:archive",
        "Restores an archived Wish to the Wishlist. 404 for a Wish that is not archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.get("history", "/wishlists/:id/history", {
      error: notFound,
      params,
      success: Schema.Array(ArchivedWish),
    }).annotateMerge(
      documented(
        "wishes:read",
        "The archived Wishes of the Wishlist, with their reason, most recently archived first."
      )
    )
  )
  .add(
    HttpApiEndpoint.get("friendWishlists", "/friends/:handle/wishlists", {
      error: friendNotFound,
      params: { handle: Schema.String },
      success: FriendWishlistList,
    }).annotateMerge(
      documented(
        "friend-wishlists:read",
        "A Friend, by their Handle in any letter case, and their live Wishlists whose Audience includes the caller, each saying only whether it is shared with all Friends: upcoming dated ones, soonest first; then undated ones, newest first; then past ones, most recent date first. A Wishlist is past once its event date is before today (UTC). 404 for a User who is not a Friend, the caller included."
      )
    )
  )
  .add(
    HttpApiEndpoint.get(
      "openFriendWishlist",
      "/friends/:handle/wishlists/:id",
      {
        error: friendNotFound,
        params: { handle: Schema.String, id: WishlistId },
        success: OpenedFriendWishlist,
      }
    ).annotateMerge(
      documented(
        "friend-wishlists:read",
        "One live Wishlist of a Friend, by their Handle in any letter case: its Owner, then its live Wishes not archived, newest first, each with its Reservation; apart from them, the Secret Wishes Friends added, each with who added it. The same 404 for a User who is not a Friend, the caller included, and for a Wishlist deleted, unknown, another Owner's, or outside the caller's Audience."
      )
    )
  )
  .add(
    HttpApiEndpoint.post("reserveWish", "/wishes/:id/reservation", {
      error: [
        wishNotFound,
        WishAlreadyReserved.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
        OwnWish.pipe(HttpApiSchema.status(HTTP_FORBIDDEN)),
        wishArchived,
      ],
      params: wishParams,
      payload: ReserveInput,
      success: MyReservation.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      documented(
        "reservations:create",
        "Reserves a Wish of a Friend, with an optional comment: trimmed, empty means none. `openToSharing` opens it to Contributions at once, and `purchasePrice` sets its Purchase price in minor units of the Wishlist's currency (`null` or absent for none); both ignored while the `contributions` Feature flag is off. 400 for an invalid price; 404 for a Wish that is not a Friend's live Wish, or whose Wishlist's Audience leaves out the caller; 403 for the caller's own; 409 when someone already reserved it, or when it is archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("editReservation", "/wishes/:id/reservation", {
      error: [wishNotFound, reservationNotFound],
      params: wishParams,
      payload: ReservationInput,
      success: MyReservation,
    }).annotateMerge(
      documented(
        "reservations:update",
        "Replaces the comment of the caller's Reservation of a Friend's Wish. 404 when the caller did not reserve it, or once its Wishlist's Audience leaves them out."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("cancelReservation", "/wishes/:id/reservation", {
      error: [wishNotFound, reservationNotFound, wishArchived],
      params: wishParams,
    }).annotateMerge(
      documented(
        "reservations:delete",
        "Cancels the caller's Reservation of a Friend's Wish, even once its Wishlist's Audience leaves them out. 404 when the caller did not reserve it, the same 404 as an unknown Wish for one outside their Audience; 409 once the Wish is archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.put(
      "setReservationSharing",
      "/wishes/:id/reservation/sharing",
      {
        error: [wishNotFound, reservationNotFound, wishArchived, featureOff],
        params: wishParams,
        payload: ReservationSharing,
        success: ReservationSharing,
      }
    ).annotateMerge(
      documented(
        "reservations:update",
        "Opens the caller's Reservation of a Friend's Wish to sharing, or closes it: closing stops new Contributions and keeps those made. 404 as for a comment, and while the `contributions` Feature flag is off; 409 once the Wish is archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.put(
      "setPurchasePrice",
      "/wishes/:id/reservation/purchase-price",
      {
        error: [wishNotFound, reservationNotFound, wishArchived, featureOff],
        params: wishParams,
        payload: ReservationPurchasePrice,
        success: ReservationPurchasePrice,
      }
    ).annotateMerge(
      documented(
        "reservations:update",
        "Sets the Purchase price of the caller's Reservation of a Friend's Wish, in minor units of the Wishlist's currency, or clears it with `null`. A price below the Contributions' amounts is kept. 404 as for a comment, and while the `contributions` Feature flag is off; 409 once the Wish is archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.post("contribute", "/wishes/:id/contribution", {
      error: [
        wishNotFound,
        OwnWish.pipe(HttpApiSchema.status(HTTP_FORBIDDEN)),
        OwnReservation.pipe(HttpApiSchema.status(HTTP_FORBIDDEN)),
        NotOpenToSharing.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
        AlreadyContributing.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
        abovePurchasePrice,
        wishArchived,
        featureOff,
      ],
      params: wishParams,
      payload: ContributionInput,
      success: MyContribution.pipe(HttpApiSchema.status(HTTP_CREATED)),
    }).annotateMerge(
      documented(
        "contributions:create",
        "Adds the caller's Contribution to the Reservation of a Friend's Wish, open to sharing: an optional amount in minor units of the Wishlist's currency, and an optional comment. 404 as for a Reservation, and while the `contributions` Feature flag is off; 403 for the caller's own Wish or Reservation; 409 when nobody reserved it, its Reservation is not open to sharing, the caller already contributes, the amount would take the Contributions above the Purchase price, or the Wish is archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("editContribution", "/wishes/:id/contribution", {
      error: [
        wishNotFound,
        contributionNotFound,
        abovePurchasePrice,
        featureOff,
      ],
      params: wishParams,
      payload: ContributionInput,
      success: MyContribution,
    }).annotateMerge(
      documented(
        "contributions:update",
        "Replaces the amount and comment of the caller's Contribution, even once its Reservation is closed to sharing. 409 when a raised amount would take the Contributions above the Purchase price. 404 when the caller has none, once its Wishlist's Audience leaves them out, and while the `contributions` Feature flag is off."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("withdrawContribution", "/wishes/:id/contribution", {
      error: [wishNotFound, contributionNotFound, wishArchived, featureOff],
      params: wishParams,
    }).annotateMerge(
      documented(
        "contributions:delete",
        "Withdraws the caller's Contribution, even once its Wishlist's Audience leaves them out, or its Wish or Wishlist is deleted. 404 when the caller has none, and while the `contributions` Feature flag is off; 409 once the Wish is archived."
      )
    )
  )
  .add(
    HttpApiEndpoint.get("reserved", "/reservations", {
      success: Schema.Array(ReservedGroup),
    }).annotateMerge(
      documented(
        "reservations:read",
        "The caller's Reservations, and their Contributions while the `contributions` Feature flag is on, grouped by the Owner of their Wish, by Owner name: active, archived with the reason, or left on a deleted Wish or Wishlist. Active ones come first, then archived, then deleted; newest first within each."
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("dismissReservation", "/reservations/:id", {
      error: [
        reservationNotFound,
        ReservationStillLive.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
      ],
      params: wishParams,
    }).annotateMerge(
      documented(
        "reservations:delete",
        "Dismisses the caller's Reservation of a deleted Wish, or of a Wish on a deleted Wishlist, by the Wish's id: the Reservation is deleted. 404 when the caller has no Reservation of it; 409 while the Wish is still on its Wishlist, archived or not."
      )
    )
  )
  .add(
    HttpApiEndpoint.post(
      "addSecretWish",
      "/friends/:handle/wishlists/:id/secret-wishes",
      {
        error: friendNotFound,
        params: { handle: Schema.String, id: WishlistId },
        payload: SecretWishInput,
        success: FriendSecretWish.pipe(HttpApiSchema.status(HTTP_CREATED)),
      }
    ).annotateMerge(
      documented(
        "secret-wishes:create",
        "Adds a Secret Wish to a Friend's live Wishlist, by their Handle in any letter case: the Owner never learns it exists. Reserved by the caller unless `reserve` is false. The same 404 as `GET /friends/:handle/wishlists/:id`: for a User who is not a Friend, the caller included, and for a Wishlist deleted, unknown, another Owner's, Only me, or outside the caller's Audience."
      )
    )
  )
  .add(
    HttpApiEndpoint.put("editSecretWish", "/secret-wishes/:id", {
      error: wishNotFound,
      params: wishParams,
      payload: SecretWishInput,
      success: FriendSecretWish,
    }).annotateMerge(
      documented(
        "secret-wishes:update",
        "Replaces the fields of a Secret Wish the caller added; `reserve` is ignored. 404 for one another Friend added, an Owner's Wish, or once its Wishlist's Audience leaves the caller out."
      )
    )
  )
  .add(
    setPicture(
      "setSecretWishPicture",
      "/secret-wishes/:id/picture"
    ).annotateMerge(
      documented(
        "secret-wishes:update",
        `${SET_PICTURE} 404 as for an edit of the Secret Wish.`
      )
    )
  )
  .add(
    copyPicture(
      "copySecretWishPicture",
      "/secret-wishes/:id/picture/address"
    ).annotateMerge(
      documented(
        "secret-wishes:update",
        `${COPY_PICTURE} 404 as for an edit of the Secret Wish.`
      )
    )
  )
  .add(
    HttpApiEndpoint.delete(
      "removeSecretWishPicture",
      "/secret-wishes/:id/picture",
      { error: wishNotFound, params: wishParams }
    ).annotateMerge(
      documented(
        "secret-wishes:update",
        `${REMOVE_PICTURE} 404 as for an edit of the Secret Wish.`
      )
    )
  )
  .add(
    HttpApiEndpoint.delete("deleteSecretWish", "/secret-wishes/:id", {
      error: [
        wishNotFound,
        SecretWishReserved.pipe(HttpApiSchema.status(HTTP_CONFLICT)),
      ],
      params: wishParams,
    }).annotateMerge(
      documented(
        "secret-wishes:delete",
        "Deletes a Secret Wish the caller added, with the caller's own Reservation of it. 404 as for an edit; 409 while another Friend holds its Reservation."
      )
    )
  )
  .middleware(Authenticated)
  .annotateMerge(
    OpenApi.annotations({
      description:
        "The signed-in User's own Wishlist and its Wishes, a Friend's Wishlist, the caller's Reservations of a Friend's Wishes, and the Secret Wishes the caller adds to a Friend's Wishlist. An id that is not the caller's live Wishlist or live Wish answers 404, whoever owns it; a Reservation's Wish is a Friend's instead. A Wish of the caller's own never carries a Reservation: the Owner does not see who reserved what. No endpoint the Owner calls returns or counts a Secret Wish of their Wishlists.",
    })
  ) {}
