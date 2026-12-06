import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { m } from "@zenvie/i18n/messages";
import { Button } from "@zenvie/ui/button";

import { TOUR_SCENES } from "#/modules/tour/tour-scenes.tsx";

const SLIDES = [
  {
    description: m.tour_wishlists_description,
    id: "wishlists",
    title: m.tour_wishlists_title,
  },
  {
    description: m.tour_friends_description,
    id: "friends",
    title: m.tour_friends_title,
  },
  {
    description: m.tour_reservations_description,
    id: "reservations",
    title: m.tour_reservations_title,
  },
  {
    description: m.tour_secret_wishes_description,
    id: "secret-wishes",
    title: m.tour_secret_wishes_title,
  },
] as const;

const LAST = SLIDES.length - 1;

const dotClass = (current: boolean) =>
  `h-2 rounded-full transition-[width,background-color] duration-300 ${current ? "bg-primary w-6" : "bg-primary/25 w-2"}`;

/** The Tour, offered after Sign-up. Skip and Done replace it with `redirect`, so Back does not bring it back. */
export const TourPage = ({ redirect }: { readonly redirect: string }) => {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index] ?? SLIDES[0];
  const Scene = TOUR_SCENES[slide.id];

  const leave = async () => {
    await navigate({ href: redirect, replace: true });
  };

  const controls = (
    <div className="flex flex-col-reverse gap-6 md:flex-row-reverse md:items-center md:justify-between">
      {index === LAST ? (
        <Button className="md:min-w-40" onClick={leave} size="lg">
          {m.tour_done()}
        </Button>
      ) : (
        <Button
          className="md:min-w-40"
          onClick={() => {
            setIndex(index + 1);
          }}
          size="lg"
        >
          {m.tour_next()}
        </Button>
      )}
      <div aria-hidden className="flex justify-center gap-2">
        {SLIDES.map((shown, position) => (
          <span key={shown.id} className={dotClass(position === index)} />
        ))}
      </div>
    </div>
  );

  // The scene's and the words' boxes keep one size on every slide and Language,
  // so nothing around them moves.
  return (
    <div className="flex flex-1 flex-col gap-6 md:grid md:grid-cols-[3fr_2fr] md:items-center md:gap-16">
      <div
        key={`scene-${index}`}
        aria-hidden
        className="order-2 flex flex-1 items-center justify-center px-2 py-2 md:order-1 md:min-h-108 md:py-6"
        inert
      >
        <Scene />
      </div>
      <div className="contents md:order-2 md:flex md:flex-col md:gap-10">
        <div className="order-1 flex items-center justify-between gap-4">
          <p className="text-muted-foreground text-sm tabular-nums">
            {m.tour_progress({ current: index + 1, total: SLIDES.length })}
          </p>
          <Button onClick={leave} size="sm" variant="ghost">
            {m.tour_skip()}
          </Button>
        </div>
        <div
          key={`words-${index}`}
          className="motion-safe:animate-rise order-3 flex min-h-40 flex-col gap-2 text-center md:min-h-66 md:text-left"
        >
          <h1 className="font-heading text-3xl font-bold tracking-tight text-balance md:text-5xl">
            {slide.title()}
          </h1>
          <p className="text-muted-foreground text-base text-pretty md:text-lg">
            {slide.description()}
          </p>
        </div>
        <div className="order-4">{controls}</div>
      </div>
    </div>
  );
};
