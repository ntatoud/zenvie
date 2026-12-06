import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { cookieName } from "@zenvie/i18n/runtime";
import { ImageCropper } from "@zenvie/ui/image-cropper";
import type { ImageCropArea } from "@zenvie/ui/image-cropper";
import { elementOf, slot } from "@zenvie/ui/testing/dom";

vi.setConfig({ testTimeout: 15_000 });

type OnAreaChange = (area: ImageCropArea) => void;

// 400 by 200 pixels: a square frame shows 200 by 200 of it at most.
const photo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#888"/></svg>'
)}`;

async function setup(
  onAreaChange: OnAreaChange = vi.fn<OnAreaChange>(),
  dir: "ltr" | "rtl" = "ltr"
): Promise<void> {
  await render(
    <div className="w-75" dir={dir}>
      <ImageCropper
        aria-label="Profile picture"
        src={photo}
        alt="Your photo"
        onAreaChange={onAreaChange}
      />
    </div>
  );
  await expect
    .element(page.getByRole("group", { name: "Profile picture" }))
    .not.toHaveAttribute("aria-busy");
}

function cropArea(): Locator {
  return page.getByRole("slider", { name: "Crop area" });
}

function zoom(): Locator {
  return page.getByRole("slider", { name: "Zoom" });
}

function wholeHeightAt(x: number): ImageCropArea {
  return { height: 200, width: 200, x, y: 0 };
}

type Point = Readonly<{ x: number; y: number }>;

function gesture(
  pointerType: "mouse" | "touch",
  from: readonly Point[],
  to: readonly Point[]
): void {
  const frame = slot("image-cropper-viewport");
  const box = frame.getBoundingClientRect();
  const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };

  const send = (type: string, pointerId: number, point: Point): void => {
    frame.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX: middle.x + point.x,
        clientY: middle.y + point.y,
        isPrimary: pointerId === 1,
        pointerId,
        pointerType,
      })
    );
  };

  for (const [index, point] of from.entries()) {
    send("pointerdown", index + 1, point);
  }

  for (const [index, point] of to.entries()) {
    send("pointermove", index + 1, point);
  }

  for (const [index, point] of to.entries()) {
    send("pointerup", index + 1, point);
  }
}

describe("the ImageCropper", () => {
  it("reports the largest square in the middle once the image loads, in the image's pixels", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await render(
      <ImageCropper
        aria-label="Profile picture"
        src={photo}
        alt="Your photo"
        onAreaChange={onAreaChange}
      />
    );

    await expect
      .poll(() => onAreaChange.mock.lastCall?.[0])
      .toStrictEqual(wholeHeightAt(100));
    await expect
      .element(page.getByRole("group", { name: "Profile picture" }))
      .toBeVisible();
  });

  it("names the crop area and the zoom, and says their values", async () => {
    expect.hasAssertions();

    await setup();

    await expect
      .element(cropArea())
      .toHaveAttribute("aria-valuetext", "200 by 200 pixels, at 100, 0");
    await expect.element(zoom()).toHaveAttribute("aria-valuetext", "100%");
    await expect.element(zoom()).toHaveAttribute("min", "1");
    await expect.element(zoom()).toHaveAttribute("max", "4");
  });

  it("moves the image with the arrow keys, ten times as far with Shift", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);

    await userEvent.keyboard("{Tab}{ArrowLeft}");
    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(99));

    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(109));
  });

  it("never moves the image so far that it leaves the frame uncovered", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);

    await userEvent.keyboard(
      `{Tab}{Shift>}${"{ArrowLeft}".repeat(15)}{ArrowUp}{/Shift}`
    );
    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(0));

    await userEvent.keyboard(`{Shift>}${"{ArrowRight}".repeat(25)}{/Shift}`);
    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(200));
  });

  it("zooms about the middle with the slider, from the keyboard", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);

    await userEvent.keyboard("{Tab}{Tab}{End}");

    await expect.element(zoom()).toHaveAttribute("aria-valuetext", "400%");
    expect(onAreaChange).toHaveBeenLastCalledWith({
      height: 50,
      width: 50,
      x: 175,
      y: 75,
    });
  });

  it("zooms out no further than the frame stays covered", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);

    await userEvent.keyboard("{Tab}{Tab}{End}{Home}");

    await expect.element(zoom()).toHaveAttribute("aria-valuetext", "100%");
    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(100));
  });

  it("says the crop area in the page's language", async () => {
    expect.hasAssertions();

    await cookieStore.set(cookieName, "fr");

    try {
      await setup();

      await expect
        .element(page.getByRole("slider", { name: "Zone de recadrage" }))
        .toHaveAttribute("aria-valuetext", "200 sur 200 pixels, à 100, 0");
    } finally {
      await cookieStore.delete(cookieName);
    }
  });

  it.each(["mouse", "touch"] as const)(
    "moves the image under a %s drag",
    async (pointerType) => {
      expect.hasAssertions();

      const onAreaChange = vi.fn<OnAreaChange>();
      await setup(onAreaChange);

      // The frame is 300 pixels wide over 200 of the image's: 30 to the right shows 20 more on the left.
      gesture(pointerType, [{ x: 0, y: 0 }], [{ x: 30, y: 0 }]);

      expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(80));
    }
  );

  it("zooms in under a pinch", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);

    gesture(
      "touch",
      [
        { x: -30, y: 0 },
        { x: 30, y: 0 },
      ],
      [
        { x: -60, y: 0 },
        { x: 60, y: 0 },
      ]
    );

    await expect.element(zoom()).toHaveAttribute("aria-valuetext", "200%");
    expect(onAreaChange).toHaveBeenLastCalledWith({
      height: 100,
      width: 100,
      x: 150,
      y: 50,
    });
  });

  it("zooms in under the wheel", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);
    const frame = slot("image-cropper-viewport");
    const box = frame.getBoundingClientRect();

    frame.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        clientX: box.left + box.width / 2,
        clientY: box.top + box.height / 2,
        deltaY: -100,
      })
    );

    await expect.element(zoom()).not.toHaveAttribute("aria-valuetext", "100%");
    const area = onAreaChange.mock.lastCall?.[0];
    expect(area?.width).toBeLessThan(200);
    expect(area?.width).toBe(area?.height);
  });

  it("lays out and steps its zoom from the right in a right-to-left page", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange, "rtl");

    const slider = zoom().element();
    const zoomOut = elementOf(SVGElement, slider.previousElementSibling);
    const zoomIn = elementOf(SVGElement, slider.nextElementSibling);

    expect(zoomIn.getBoundingClientRect().right).toBeLessThan(
      zoomOut.getBoundingClientRect().left
    );

    await userEvent.keyboard("{Tab}{Tab}{ArrowLeft}");
    await expect.element(zoom()).not.toHaveAttribute("aria-valuetext", "100%");
    expect(onAreaChange.mock.lastCall?.[0].width).toBeLessThan(200);
  });

  it("keeps the image's arrows on the screen's sides in a right-to-left page", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange, "rtl");

    await userEvent.keyboard("{Tab}{ArrowLeft}");
    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(99));
  });

  it("dims the image outside a circle that fills the frame", async () => {
    expect.hasAssertions();

    await setup();
    const frame = slot("image-cropper-viewport").getBoundingClientRect();
    const circle = slot("image-cropper-selection");
    const style = getComputedStyle(circle);

    expect(circle.getBoundingClientRect().width).toBe(frame.width);
    expect(circle.getBoundingClientRect().height).toBe(frame.height);
    expect(Number(style.borderRadius.replace("px", ""))).toBeGreaterThanOrEqual(
      frame.width / 2
    );
    expect(style.boxShadow).toContain("oklab(0 0 0 / 0.5)");
  });

  it("keeps the image upright, so the area stays in the image's own pixels", async () => {
    expect.hasAssertions();

    const onAreaChange = vi.fn<OnAreaChange>();
    await setup(onAreaChange);

    await userEvent.keyboard("{Tab}r{ArrowLeft}");

    expect(onAreaChange).toHaveBeenLastCalledWith(wholeHeightAt(99));
  });
});
