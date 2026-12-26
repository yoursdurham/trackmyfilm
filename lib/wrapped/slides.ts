import {
  formatWrappedDateShort,
  shortStockName,
  splitStockHeadline,
  type WrappedStats,
} from "@/lib/wrapped/stats";

export type WrappedSlideId =
  | "intro"
  | "rolls"
  | "formats"
  | "top-film"
  | "color"
  | "miles";

export type WrappedSlide = {
  id: WrappedSlideId;
  label: string;
};

export function possessiveName(firstName: string): string {
  const name = firstName.trim();
  if (!name) return "YOUR";
  return `${name.toUpperCase()}'S`;
}

export function thanksName(firstName: string): string {
  const name = firstName.trim();
  return name || "friend";
}

/** Hide format and ranking slides that would not read well for a short year. */
export function wrappedSlides(stats: WrappedStats): WrappedSlide[] {
  const slides: WrappedSlide[] = [
    { id: "intro", label: "year" },
    { id: "rolls", label: "rolls" },
  ];
  if (stats.mm35 > 0 && stats.mm120 > 0) {
    slides.push({ id: "formats", label: "formats" });
  }
  if (stats.topStock) {
    slides.push({ id: "top-film", label: "top film" });
  }
  if (stats.color + stats.blackAndWhite > 0) {
    slides.push({ id: "color", label: "color" });
  }
  slides.push({ id: "miles", label: "miles" });
  return slides;
}

export function rollsWord(count: number): string {
  return count === 1 ? "ROLL" : "ROLLS";
}

export function dropoffWord(count: number): string {
  return count === 1 ? "drop-off" : "drop-offs";
}

export function formatShareLine(stats: WrappedStats): string {
  const known = stats.mm35 + stats.mm120;
  if (!known) return "";
  if (stats.mm35 > 0 && stats.mm120 > 0) {
    if (stats.mm35 >= stats.mm120) {
      return `Mostly 35mm, with ${stats.mm120} ${stats.mm120 === 1 ? "roll" : "rolls"} of 120 mixed in.`;
    }
    return `Mostly 120, with ${stats.mm35} ${stats.mm35 === 1 ? "roll" : "rolls"} of 35mm mixed in.`;
  }
  if (stats.mm35 > 0) return `Every roll this year was 35mm.`;
  return `Every roll this year was 120.`;
}

export function colorHeadline(stats: WrappedStats): string {
  if (stats.blackAndWhite === 0) return "all color.";
  if (stats.color === 0) return "all black & white.";
  if (stats.colorPercent >= 60) return "mostly color.";
  if (stats.colorPercent <= 40) return "mostly black & white.";
  return "a mix of both.";
}

export function colorBody(stats: WrappedStats): string {
  if (stats.blackAndWhite === 0) {
    return stats.rolls === 1 ? "Your roll was color." : "Every roll this year was color.";
  }
  if (stats.color === 0) {
    return stats.rolls === 1
      ? "Your roll was black & white."
      : "Every roll this year was black & white.";
  }
  return "of your rolls were color";
}

export function milesExplanation(stats: WrappedStats): string {
  const drop = stats.dropoffs === 1 ? "1 drop-off" : `${stats.dropoffs} drop-offs`;
  return `of driving to the lab in Raleigh. ${drop} × 32 miles each. We drove your film there for you.`;
}

export function topFilmCaption(stats: WrappedStats): string {
  if (stats.rolls === 1) return "Your one roll this year.";
  if (stats.distinctStocks === 1) {
    return `All ${stats.rolls} of your rolls.`;
  }
  return `${stats.topStockCount} of your ${stats.rolls} rolls.`;
}

export function topFilmList(stats: WrappedStats): { stock: string; short: string; count: number }[] {
  if (stats.distinctStocks <= 1) return [];
  return stats.stocks.slice(0, 5).map((row) => ({
    stock: row.stock,
    short: shortStockName(row.stock),
    count: row.count,
  }));
}

export function firstDropoffPill(stats: WrappedStats): string | null {
  const short = formatWrappedDateShort(stats.firstDropoffDate);
  return short ? `first one · ${short}` : null;
}

export function headlineStock(stats: WrappedStats) {
  return splitStockHeadline(stats.topStock);
}

export function showFormatCards(stats: WrappedStats): boolean {
  return stats.mm35 > 0 && stats.mm120 > 0;
}
