import {
  RiAlertLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiInformationLine,
  RiLoader4Line,
} from "@remixicon/react";

/** The icon of the toast's type, read from the `data-type` of the `Toast` (the `group`) around it; a plain `toast()` shows none. */
export function ToastIcon() {
  const icon = "mt-px hidden size-5 shrink-0";

  return (
    <>
      <RiCheckboxCircleLine
        className={`${icon} text-success group-data-[type=success]:block`}
        aria-hidden="true"
      />
      <RiInformationLine
        className={`${icon} text-primary group-data-[type=info]:block`}
        aria-hidden="true"
      />
      <RiAlertLine
        className={`${icon} text-warning group-data-[type=warning]:block`}
        aria-hidden="true"
      />
      <RiCloseCircleLine
        className={`${icon} text-destructive group-data-[type=error]:block`}
        aria-hidden="true"
      />
      <RiLoader4Line
        className={`${icon} text-muted-foreground animate-spin group-data-[type=loading]:block`}
        aria-hidden="true"
      />
    </>
  );
}
