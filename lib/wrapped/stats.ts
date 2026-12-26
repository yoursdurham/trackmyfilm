import { isBlankRoll } from "@/lib/blank-roll";
import { parseDateOnly } from "@/lib/dropoff-date";
import { correctFilmStockSpelling } from "@/lib/film-stocks";
import { MILES_PER_DROPOFF } from "@/lib/miles-saved";
import type { FilmOrder, FilmProcess, FilmType, RollDetail } from "@/lib/types";
import { WRAPPED_YEAR } from "@/lib/wrapped/theme";

const SHOP_TIME_ZONE = "America/New_York";

export type WrappedStock = {
  stock: string;
  count: number;
};

export type WrappedStats = {
  year: number;
  firstName: string;
  rolls: number;
  dropoffs: number;
  firstDropoffDate: string | null;
  stocks: WrappedStock[];
  distinctStocks: number;
  topStock: string;
  topStockCount: number;
  color: number;
  blackAndWhite: number;
  colorPercent: number;
  mm35: number;
  mm120: number;
  otherFormats: number;
  miles: number;
};

type CountedRoll = {
  stock: string;
  filmType: FilmType | "";
  process: Exclude<FilmProcess, "Both"> | "";
};

function calendarKeyInShopZone(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function shopCalendarKey(raw: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return calendarKeyInShopZone(new Date(parsed));
}

/**
 * Shop day for a Wrapped year. A stored dropoff_date wins.
 * When that is missing, created_at in America/New_York is used.
 */
export function wrappedDropoffKey(order: Pick<FilmOrder, "dropoff_date" | "created_at">): string | null {
  const fromDropoff = parseDateOnly(order.dropoff_date);
  if (fromDropoff) return fromDropoff;
  if (!order.created_at) return null;
  return shopCalendarKey(order.created_at);
}

export function orderInWrappedYear(
  order: Pick<FilmOrder, "dropoff_date" | "created_at">,
  year = WRAPPED_YEAR,
): boolean {
  const key = wrappedDropoffKey(order);
  return Boolean(key && key.startsWith(`${year}-`));
}

function processOf(value: string | null | undefined): CountedRoll["process"] {
  if (value === "Color" || value === "Black & White") return value;
  return "";
}

function typeOf(value: string | null | undefined): CountedRoll["filmType"] {
  if (value === "35mm" || value === "120" || value === "110" || value === "Disposable Camera") {
    return value;
  }
  return "";
}

function countedRolls(order: FilmOrder): CountedRoll[] {
  if (order.roll_details?.length) {
    const kept = order.roll_details.filter((roll) => !isBlankRoll(roll));
    const anyRollStock = kept.some((entry) => Boolean(entry.film_stock?.trim()));
    const orderStock = correctFilmStockSpelling(order.film_stock?.trim() ?? "");
    return kept.map((roll: RollDetail) => ({
      stock: correctFilmStockSpelling(roll.film_stock?.trim() || (anyRollStock ? "" : orderStock)),
      filmType: typeOf(roll.film_type) || typeOf(order.film_type),
      process: processOf(roll.film_process) || processOf(order.film_process),
    }));
  }

  const count = Number.isFinite(order.roll_count) ? Math.max(0, Math.floor(order.roll_count)) : 0;
  const stock = correctFilmStockSpelling(order.film_stock?.trim() ?? "");
  const filmType = typeOf(order.film_type);
  const process = processOf(order.film_process);
  return Array.from({ length: count }, () => ({ stock, filmType, process }));
}

export function firstNameFrom(fullName: string | null | undefined): string {
  const trimmed = fullName?.trim() ?? "";
  if (!trimmed) return "";
  return trimmed.split(/\s+/)[0] ?? "";
}

function recencyMillis(order: FilmOrder): number {
  const raw = order.dropoff_date || order.created_at;
  if (!raw) return 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const noon = Date.parse(`${raw}T12:00:00Z`);
    return Number.isNaN(noon) ? 0 : noon;
  }
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Year-in-review figures for one customer. Blank rolls are left out.
 * Drop-offs are orders that still have at least one counted roll.
 * Miles are 32 per those drop-offs, matching the account page.
 */
export function computeWrappedStats(
  orders: FilmOrder[],
  options: { year?: number; firstName?: string } = {},
): WrappedStats | null {
  const year = options.year ?? WRAPPED_YEAR;
  const yearOrders = orders.filter((order) => orderInWrappedYear(order, year));
  if (!yearOrders.length) return null;

  const stockHits = new Map<string, { count: number; at: number }>();
  let rolls = 0;
  let dropoffs = 0;
  let color = 0;
  let blackAndWhite = 0;
  let mm35 = 0;
  let mm120 = 0;
  let otherFormats = 0;
  let firstDropoffDate: string | null = null;
  let fallbackName = "";

  for (const order of yearOrders) {
    const counted = countedRolls(order);
    if (!counted.length) continue;
    dropoffs += 1;
    rolls += counted.length;
    const key = wrappedDropoffKey(order);
    if (key && (!firstDropoffDate || key < firstDropoffDate)) firstDropoffDate = key;
    if (!fallbackName) fallbackName = firstNameFrom(order.customer_name);
    const at = recencyMillis(order);
    for (const roll of counted) {
      if (roll.stock) {
        const existing = stockHits.get(roll.stock);
        if (!existing) stockHits.set(roll.stock, { count: 1, at });
        else {
          existing.count += 1;
          if (at > existing.at) existing.at = at;
        }
      }
      if (roll.process === "Color") color += 1;
      if (roll.process === "Black & White") blackAndWhite += 1;
      if (roll.filmType === "35mm") mm35 += 1;
      else if (roll.filmType === "120") mm120 += 1;
      else if (roll.filmType) otherFormats += 1;
    }
  }

  if (rolls === 0) return null;

  const stocks = [...stockHits.entries()]
    .map(([stock, hit]) => ({ stock, count: hit.count, at: hit.at }))
    .sort((left, right) => {
      if (right.count !== left.count) return right.count - left.count;
      if (right.at !== left.at) return right.at - left.at;
      return left.stock.localeCompare(right.stock);
    })
    .map(({ stock, count }) => ({ stock, count }));

  const colorPercent = rolls > 0 ? Math.round((100 * color) / rolls) : 0;

  return {
    year,
    firstName: options.firstName?.trim() || fallbackName,
    rolls,
    dropoffs,
    firstDropoffDate,
    stocks,
    distinctStocks: stocks.length,
    topStock: stocks[0]?.stock ?? "",
    topStockCount: stocks[0]?.count ?? 0,
    color,
    blackAndWhite,
    colorPercent,
    mm35,
    mm120,
    otherFormats,
    miles: dropoffs * MILES_PER_DROPOFF,
  };
}

export function formatWrappedDate(key: string | null): string {
  if (!key) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return "";
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const month = months[Number(match[2]) - 1];
  if (!month) return "";
  return `${month} ${Number(match[3])}`;
}

export function formatWrappedDateShort(key: string | null): string {
  if (!key) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(match[2]) - 1];
  if (!month) return "";
  return `${month} ${Number(match[3])}`;
}

export function shortStockName(stock: string): string {
  return stock
    .replace(/^Kodak\s+/i, "")
    .replace(/^Fujifilm\s+/i, "")
    .replace(/^Ilford\s+/i, "")
    .replace(/^Lomography\s+/i, "")
    .trim() || stock;
}

export function splitStockHeadline(stock: string): { brand: string; name: string; speed: string } {
  const cleaned = stock.trim();
  const speedMatch = cleaned.match(/^(.*?)(\d{2,4}[A-Za-z+]*)$/);
  const withoutSpeed = speedMatch ? speedMatch[1].trim() : cleaned;
  const speed = speedMatch ? speedMatch[2] : "";
  const parts = withoutSpeed.split(/\s+/);
  if (parts.length >= 2) {
    return { brand: parts[0]!.toUpperCase(), name: parts.slice(1).join(" ").toUpperCase(), speed };
  }
  return { brand: "", name: withoutSpeed.toUpperCase() || "FILM", speed };
}
