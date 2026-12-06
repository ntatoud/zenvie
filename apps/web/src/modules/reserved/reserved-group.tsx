import { RiArrowRightSLine } from "@remixicon/react";
import { Link } from "@tanstack/react-router";
import { useId } from "react";

import type { ReservedGroup as Group } from "@zenvie/contracts/wishlists/reserved";
import { m } from "@zenvie/i18n/messages";
import { ListCard } from "@zenvie/ui/list-card";

import { ReservedItem } from "#/modules/reserved/reserved-item.tsx";

export const ReservedGroup = ({
  group: { owner, reservations },
}: {
  readonly group: typeof Group.Type;
}) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 className="font-heading text-base font-semibold" id={headingId}>
        <Link
          aria-label={m.reserved_group_wishlist({ name: owner.displayName })}
          className="hover:text-primary focus-visible:ring-ring/50 hit-area relative inline-flex items-center gap-1 rounded-md transition-colors outline-none focus-visible:ring-3"
          params={{ handle: owner.handle }}
          to="/friends/$handle"
        >
          {owner.displayName}
          <RiArrowRightSLine
            aria-hidden
            className="text-muted-foreground size-4"
          />
        </Link>
      </h2>
      <ListCard className="flex flex-col">
        {reservations.map((reservation) => (
          <ReservedItem
            key={reservation.wishId}
            owner={owner}
            reservation={reservation}
          />
        ))}
      </ListCard>
    </section>
  );
};
