"use client";

import {
  holidayWindowSrc,
  type HolidayWindowGraphic,
} from "@/lib/holiday-window-display";

const HOLIDAY_WINDOW_ALT: Record<HolidayWindowGraphic, string> = {
  open: "",
  "hours-only": "",
  "closed-today": "Retail closed today, Saturday, Dec 26",
};

/** Full-screen holiday still for the front window. Letterboxed on black. */
export default function HolidayWindowScreen({ graphic }: { graphic: HolidayWindowGraphic }) {
  const src = holidayWindowSrc(graphic);
  return (
    <div data-display-mode="holiday_window" data-holiday-graphic={graphic} className="h-full w-full bg-black">
      {/* Native img: the kiosk swaps the file on the shop clock without a reload. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={HOLIDAY_WINDOW_ALT[graphic]}
        className="pointer-events-none h-full w-full bg-black object-contain"
      />
    </div>
  );
}
