import type { Notification } from "@zenvie/contracts/notifications/notification";
import { m } from "@zenvie/i18n/messages";

type Archived = Extract<
  typeof Notification.Type,
  { readonly kind: "wish-archived" }
>;

const archivedWording = ({ ownerName, reason, wishTitle }: Archived) => {
  const words = { owner: ownerName, wish: wishTitle };

  switch (reason) {
    case "Received": {
      return m.notifications_wish_archived_received(words);
    }

    case "AlreadyHave": {
      return m.notifications_wish_archived_already_have(words);
    }

    case "NoLongerWanted": {
      return m.notifications_wish_archived_no_longer_wanted(words);
    }

    default: {
      return reason satisfies never;
    }
  }
};

type PlainNotification = Exclude<
  typeof Notification.Type,
  { readonly kind: "shared-wishlist" | "secret-wish-reserved" }
>;

export const wordingOf = (notification: PlainNotification) => {
  switch (notification.kind) {
    case "new-friend": {
      return m.notifications_new_friend({
        handle: notification.friend.handle,
      });
    }

    case "friend-request": {
      return m.notifications_friend_request({
        handle: notification.requester.handle,
      });
    }

    case "friend-request-accepted": {
      return m.notifications_friend_request_accepted({
        handle: notification.friend.handle,
      });
    }

    case "wish-changed": {
      return m.notifications_wish_changed({
        owner: notification.ownerName,
        wish: notification.wishTitle,
      });
    }

    case "wish-archived": {
      return archivedWording(notification);
    }

    case "wish-deleted": {
      return m.notifications_wish_deleted({
        owner: notification.ownerName,
        wish: notification.wishTitle,
      });
    }

    case "wishlist-deleted": {
      return m.notifications_wishlist_deleted({
        owner: notification.ownerName,
        wishlist: notification.wishlistName,
      });
    }

    case "reservations-cancelled": {
      return m.notifications_reservations_cancelled({
        friend: notification.friendName,
      });
    }

    case "friend-left": {
      return m.notifications_friend_left({ friend: notification.friendName });
    }

    default: {
      return notification satisfies never;
    }
  }
};
