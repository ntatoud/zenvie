"use client";

import { RiZoomInLine, RiZoomOutLine } from "@remixicon/react";
import {
  ImageCropper as ImageCropperPrimitive,
  ImageCropperImage,
  ImageCropperSelection,
  ImageCropperViewport,
  ImageCropperZoom,
} from "@ui-sdk/react/image-cropper";
import { cn } from "cn";
import type { CSSProperties, ReactElement } from "react";

import { m } from "@zenvie/i18n/messages";

interface ImageCropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

function ImageCropper({
  src,
  alt,
  aspectRatio = 1,
  maxZoom = 4,
  disabled = false,
  onAreaChange,
  className,
  "aria-label": ariaLabel,
}: {
  src: string;
  alt: string;
  /** The frame's width over its height. The mask fills the frame: a circle at 1, an ellipse otherwise. */
  aspectRatio?: number;
  maxZoom?: number;
  disabled?: boolean;
  /** Runs on every change of the area inside the frame, and once the image loads. */
  onAreaChange?: (area: ImageCropArea) => void;
  className?: string;
  "aria-label": string;
}): ReactElement {
  const frame: CSSProperties & Record<`--${string}`, number> = {
    "--frame-aspect-ratio": aspectRatio,
  };

  return (
    <ImageCropperPrimitive
      aria-label={ariaLabel}
      src={src}
      mode="frame"
      aspectRatio={aspectRatio}
      maxZoom={maxZoom}
      disabled={disabled}
      onCropChange={({ x, y, width, height }, details) => {
        // ui-sdk turns the image on R; a turned crop counts in the turned image's pixels, not the source's.
        if (details.reason === "rotate-key") {
          details.cancel();

          return;
        }

        onAreaChange?.({ height, width, x, y });
      }}
      className={cn("flex flex-col gap-4", className)}
    >
      {({ crop }) => (
        <>
          <ImageCropperViewport
            style={frame}
            className="bg-muted aspect-(--frame-aspect-ratio) w-full rounded-lg data-dragging:cursor-grabbing"
          >
            <ImageCropperImage alt={alt} />
            <ImageCropperSelection
              aria-label={m.ui_crop_area()}
              aria-valuetext={
                crop
                  ? m.ui_crop_area_value({
                      height: crop.height,
                      width: crop.width,
                      x: crop.x,
                      y: crop.y,
                    })
                  : undefined
              }
              className="ring-background/80 focus-visible:ring-ring rounded-full shadow-[0_0_0_100vmax] ring-2 shadow-black/50 outline-none focus-visible:ring-3"
            />
          </ImageCropperViewport>
          <div className="text-muted-foreground flex items-center gap-3">
            <RiZoomOutLine aria-hidden className="size-4 shrink-0" />
            <ImageCropperZoom
              aria-label={m.ui_zoom()}
              className="accent-primary h-1.5 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
            <RiZoomInLine aria-hidden className="size-4 shrink-0" />
          </div>
        </>
      )}
    </ImageCropperPrimitive>
  );
}

export { ImageCropper };

export type { ImageCropArea };
