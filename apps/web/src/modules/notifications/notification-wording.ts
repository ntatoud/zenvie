import type { Notification } from "@zenvie/contracts/notifications/notification";
import { m } from "@zenvie/i18n/messages";

type Archived = Extract<
  typeof Notification.Type,
  { readonly kind: "wish-archived" }
>;

const archivedWording = ({
  contributed,
  ownerName,
  reason,
  wishTitle,
}: Archived) => {
  const words = { owner: ownerName, wish: wishTitle };

  switch (reason) {
    case "Received": {
      return contributed === true
        ? m.notifications_wish_archived_received_contributed(words)
        : m.notifications_wish_archived_received(words);
    }

    case "AlreadyHave": {
      return contributed === true
        ? m.notifications_wish_archived_already_have_contributed(words)
        : m.notifications_wish_archived_already_have(words);
    }

    case "NoLongerWanted": {
      return contributed === true
        ? m.notifications_wish_archived_no_longer_wanted_contributed(words)
        : m.notifications_wish_archived_no_longer_wanted(words);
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
      const words = {
        owner: notification.ownerName,
        wish: notification.wishTitle,
      };

      return notification.contributed === true
        ? m.notifications_wish_changed_contributed(words)
        : m.notifications_wish_changed(words);
    }

    case "wish-archived": {
      return archivedWording(notification);
    }

    case "wish-deleted": {
      const words = {
        owner: notification.ownerName,
        wish: notification.wishTitle,
      };

      return notification.contributed === true
        ? m.notifications_wish_deleted_contributed(words)
        : m.notifications_wish_deleted(words);
    }

    case "wishlist-deleted": {
      const words = {
        owner: notification.ownerName,
        wishlist: notification.wishlistName,
      };

      return notification.contributed === true
        ? m.notifications_wishlist_deleted_contributed(words)
        : m.notifications_wishlist_deleted(words);
    }

    case "reservations-cancelled": {
      const words = { friend: notification.friendName };

      return notification.contributed === true
        ? m.notifications_reservations_cancelled_contributed(words)
        : m.notifications_reservations_cancelled(words);
    }

    case "friend-left": {
      const words = { friend: notification.friendName };

      return notification.contributed === true
        ? m.notifications_friend_left_contributed(words)
        : m.notifications_friend_left(words);
    }

    case "contribution-added": {
      return m.notifications_contribution_added({
        contributor: notification.contributorName,
        wish: notification.wishTitle,
      });
    }

    case "contribution-withdrawn": {
      return m.notifications_contribution_withdrawn({
        contributor: notification.contributorName,
        wish: notification.wishTitle,
      });
    }

    case "contribution-cancelled": {
      return m.notifications_contribution_cancelled({
        owner: notification.ownerName,
        reserver: notification.reserverName,
        wish: notification.wishTitle,
      });
    }

    default: {
      return notification satisfies never;
    }
  }
};
