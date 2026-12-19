/**
 * Display engine for physical screens.
 *
 * The resolver is pure: it picks one state from the display row plus optional
 * studio, film, playlist, and film-menu inputs. Callers compute those and
 * pass them in; this module never reads the database.
 *
 * Priority (spec section 7.1):
 *   110  Friendsgiving on the front window or the studio screen. It stays
 *        up over the Open sign, a custom message, studio bookings, a
 *        playlist, and the departures board.
 *   100  manual override (custom message today)
 *    80  active studio session, including the ending-soon window
 *    70  studio welcome window
 *    50  upcoming session
 *    10  playlist, or the screen's default mode when no playlist is playing
 *
 * Studio time windows are classified by the caller with `now` before this
 * function runs, so the clock and the calendar stay outside the renderer.
 */

import { HEARTBEAT_WRITE_INTERVAL_MS } from "@/lib/display-heartbeat";
import { FRIENDSGIVING_MODE, isFriendsgivingSlug } from "@/lib/friendsgiving-display";
import { sanitizeFilmDepartures } from "@/lib/film-departures";
import { FRONT_WINDOW_SLUG, isOpenSignMode, openSignForceUntil, resolveOpenSignMode, type OpenSignMode } from "@/lib/shop-hours";
import { sanitizeFilmMenu } from "@/lib/film-menu";
import {
  sanitizeStudioLines,
  studioCheckoutLinesForDisplay,
  studioInfoLinesForDisplay,
} from "@/lib/studio-info";

export const DISPLAY_THEME = "yours-clean";
/** High-contrast chrome for the front window. Portrait screens ignore it. */
export const YOURS_DARK_THEME = "yours-dark";

export const SELECTABLE_DISPLAY_THEMES = [
  { value: DISPLAY_THEME, label: "Light" },
  { value: YOURS_DARK_THEME, label: "High contrast" },
] as const;

export function isSelectableDisplayTheme(theme: string): boolean {
  return SELECTABLE_DISPLAY_THEMES.some((option) => option.value === theme);
}

/** Stored chrome theme. Unknown values fall back to light so a bad row cannot blank the control. */
export function storedDisplayTheme(theme: string | null | undefined): string {
  const value = theme?.trim() || DISPLAY_THEME;
  return isSelectableDisplayTheme(value) ? value : DISPLAY_THEME;
}
/**
 * Stored refresh interval, still returned on the payload. Kiosks do not poll
 * the database on this timer. See lib/display-schedule.ts.
 */
export const DEFAULT_REFRESH_SECONDS = 30;
export const MIN_REFRESH_SECONDS = 10;
export const MAX_REFRESH_SECONDS = 300;
/** Online if the last check-in is inside two heartbeat intervals. */
export const DISPLAY_ONLINE_WINDOW_MS = HEARTBEAT_WRITE_INTERVAL_MS * 2;
export const CUSTOM_MESSAGE_MAX_LENGTH = 280;
export const DISPLAY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Physical panels with a dead strip. Keyed by slug so a screen can avoid
 * that edge without a database column. `studio-vertical` is the Acer
 * 1080×3840 mounted portrait: the dead strip runs past the old 210px
 * inset. 240px left a black gap; 222px is the inset for every mode
 * except film stats, which sits at 215px so the cards meet the strip,
 * and Friendsgiving, which is full bleed because that video already
 * includes the black strip. Any other slug, including front-window,
 * gets a zero inset.
 */
export const STUDIO_VERTICAL_DEAD_ZONE_PX = 222;
export const STUDIO_STATS_DEAD_ZONE_PX = 215;

export const DISPLAY_SAFE_AREA = {
  "studio-vertical": { left: STUDIO_VERTICAL_DEAD_ZONE_PX },
} as const;

export function displaySafeArea(slug: string, mode?: string | null): { left: number } {
  if (slug === "studio-vertical" && mode === FRIENDSGIVING_MODE) {
    return { left: 0 };
  }
  if (slug === "studio-vertical" && mode === "film_stats") {
    return { left: STUDIO_STATS_DEAD_ZONE_PX };
  }
  if (Object.prototype.hasOwnProperty.call(DISPLAY_SAFE_AREA, slug)) {
    return DISPLAY_SAFE_AREA[slug as keyof typeof DISPLAY_SAFE_AREA];
  }
  return { left: 0 };
}

export const DISPLAY_PRIORITY = {
  friendsgiving: 110,
  override: 100,
  studioActive: 80,
  studioWelcome: 70,
  studioUpcoming: 50,
  playlistOrDefault: 10,
} as const;

export const STUDIO_DATA_KEYS = ["firstName", "sessionType", "start", "end"] as const;
export const STUDIO_INFO_KEY = "infoLines";
export const STUDIO_CHECKOUT_KEY = "checkoutLines";
export const FILM_STATS_DATA_KEYS = [
  "rollsProcessing",
  "receivedToday",
  "receivedThisWeek",
  "scansSentToday",
  "scansSentThisWeek",
  "averageColorTurnaroundDays",
  "averageBwTurnaroundDays",
  "nextLabRun",
  "milesSaved",
] as const;
export const FILM_STATUS_DATA_KEYS = [
  "averageColorTurnaroundDays",
  "averageBwTurnaroundDays",
  "nextLabRun",
] as const;
export const FILM_MENU_DATA_KEYS = ["menu"] as const;
export const FILM_DEPARTURES_DATA_KEYS = ["departures"] as const;
export const CRT_GREEN_THEME = "crt-green";
export const AIRPORT_THEME = "airport";

export const SELECTABLE_DEFAULT_MODES = [
  { value: "idle", label: "Branded idle" },
  { value: "film_stats", label: "Film stats" },
  { value: "film_menu", label: "Film menu" },
  { value: "film_departures", label: "Airport board" },
] as const;

export type DisplayOrientation = "portrait" | "landscape";

export interface DisplayRow {
  id: string;
  slug: string;
  name: string;
  location: string | null;
  orientation: DisplayOrientation;
  resolution: string | null;
  mode: string;
  playlist_id: string | null;
  theme: string | null;
  is_enabled: boolean;
  last_seen: string | null;
  last_client: Record<string, unknown> | null;
  override_mode: string | null;
  override_payload: unknown;
  show_studio_bookings?: boolean | null;
  /** Stored switch. Only the front window honors it. Kept in step with open_sign_mode. */
  show_open_sign?: boolean | null;
  /** auto follows hours, on forces the sign until open_sign_until, off hides it. */
  open_sign_mode?: string | null;
  /** When mode is on, the force ends at this instant and the screen returns to auto. */
  open_sign_until?: string | null;
  /** Ordered guest notes. Null means the column is missing and the seed copy is used. */
  studio_info_lines?: unknown;
  studio_checkout_lines?: unknown;
  created_at?: string;
  updated_at?: string;
}

/** Safe studio fields. Callers may pass a wider booking object; extra keys are dropped. */
export interface StudioSessionView {
  firstName?: string | null;
  sessionType?: string | null;
  start?: string | null;
  end?: string | null;
  [key: string]: unknown;
}

export interface StudioDisplayInput {
  active?: StudioSessionView | null;
  /** Last minutes of the active session. Wins over `active` when both are set. */
  endingSoon?: StudioSessionView | null;
  welcome?: StudioSessionView | null;
  upcoming?: StudioSessionView | null;
}

export interface FilmMetricsInput {
  rollsProcessing?: number | null;
  receivedToday?: number | null;
  receivedThisWeek?: number | null;
  scansSentToday?: number | null;
  scansSentThisWeek?: number | null;
  averageColorTurnaroundDays?: number | null;
  averageBwTurnaroundDays?: number | null;
  nextLabRun?: string | null;
  milesSaved?: number | null;
  [key: string]: unknown;
}

export interface PlaylistItemInput {
  mode: string;
  durationSeconds?: number;
  enabled?: boolean;
  data?: Record<string, unknown> | null;
}

export interface PlaylistInput {
  items: PlaylistItemInput[];
  /** Index into the enabled items, chosen by the caller from the clock. */
  activeIndex?: number;
}

export interface DisplayResolveInput {
  display: Pick<DisplayRow, "mode" | "theme" | "is_enabled" | "override_mode" | "override_payload" | "show_open_sign" | "open_sign_mode" | "open_sign_until"> & {
    slug?: string | null;
    refresh_seconds?: number | null;
    show_studio_bookings?: boolean | null;
    studio_info_lines?: unknown;
    studio_checkout_lines?: unknown;
  };
  now?: Date;
  studio?: StudioDisplayInput | null;
  film?: FilmMetricsInput | null;
  /** Sanitized again before it can reach a public payload. */
  menu?: unknown;
  /** Sanitized again before it can reach a public payload. */
  departures?: unknown;
  playlist?: PlaylistInput | null;
}

export interface DisplayPayload {
  mode: string;
  theme: string;
  refreshSeconds: number;
  /** Deployment that produced this payload. The player reloads when it changes. */
  buildId: string;
  data: Record<string, unknown>;
  /** Front window only. auto follows hours, on forces the sign, off hides it. */
  openSign?: OpenSignMode;
  /** When openSign is on, the player returns to auto at this instant without a reload. */
  openSignUntil?: string;
  /** Present when the front window may cover itself with the Open sign. */
  showOpenSign?: boolean;
  /** Film-stats figures for the front-window Open sign. No customer fields. */
  openSignStats?: OpenSignStats;
}

/** Counts already shown on the film-stats screen. Every key is present; missing data is null. */
export interface OpenSignStats {
  rollsProcessing: number | null;
  receivedToday: number | null;
  receivedThisWeek: number | null;
  scansSentToday: number | null;
  scansSentThisWeek: number | null;
  averageColorTurnaroundDays: number | null;
  averageBwTurnaroundDays: number | null;
  nextLabRun: string | null;
}

export interface ResolvedDisplay extends DisplayPayload {
  priority: number;
}

export interface HeartbeatClient {
  appVersion: string | null;
  userAgent: string | null;
}

/** Idle, a custom message, studio booking states, and the film menu use the CRT screen. Film stats stay yours-clean. The airport board has its own theme. */
const CRT_DEFAULT_MODES = new Set([
  "idle",
  "custom_message",
  "studio_active",
  "studio_welcome",
  "studio_upcoming",
  "studio_ending_soon",
  "film_menu",
]);

export function displayUsesCrtTheme(mode: string): boolean {
  return CRT_DEFAULT_MODES.has(mode);
}

export const STUDIO_DISPLAY_MODES = [
  "studio_active",
  "studio_welcome",
  "studio_upcoming",
  "studio_ending_soon",
] as const;

export function isStudioDisplayMode(mode: string): boolean {
  return (STUDIO_DISPLAY_MODES as readonly string[]).includes(mode);
}

/** Front window never shows studio sessions, even from a stale cache. */
export const FRONT_WINDOW_STUDIO_FALLBACK_MODE = "film_stats";

export function payloadForDisplaySlug(slug: string, payload: DisplayPayload): DisplayPayload {
  if (slug !== FRONT_WINDOW_SLUG) return payload;
  const data = { ...payload.data };
  delete data.infoLines;
  delete data.checkoutLines;
  delete data.firstName;
  delete data.sessionType;
  delete data.start;
  delete data.end;
  if (!isStudioDisplayMode(payload.mode)) {
    return { ...payload, data };
  }
  return {
    ...payload,
    mode: FRONT_WINDOW_STUDIO_FALLBACK_MODE,
    theme: themeForMode(FRONT_WINDOW_STUDIO_FALLBACK_MODE, payload.theme),
    data: {},
  };
}

export function displayUsesAirportTheme(mode: string): boolean {
  return mode === "film_departures";
}

export function isKnownDisplayMode(mode: string): boolean {
  return Object.prototype.hasOwnProperty.call(DATA_KEYS_BY_MODE, mode);
}

const DATA_KEYS_BY_MODE: Record<string, readonly string[]> = {
  idle: [],
  custom_message: ["message"],
  studio_active: [...STUDIO_DATA_KEYS, STUDIO_INFO_KEY],
  studio_welcome: [...STUDIO_DATA_KEYS, STUDIO_INFO_KEY],
  studio_upcoming: STUDIO_DATA_KEYS,
  studio_ending_soon: [...STUDIO_DATA_KEYS, STUDIO_CHECKOUT_KEY],
  film_stats: FILM_STATS_DATA_KEYS,
  film_status: FILM_STATUS_DATA_KEYS,
  film_menu: FILM_MENU_DATA_KEYS,
  film_departures: FILM_DEPARTURES_DATA_KEYS,
  [FRIENDSGIVING_MODE]: [],
};

export function isDisplaySlug(slug: string): boolean {
  return slug.length <= 64 && DISPLAY_SLUG_PATTERN.test(slug);
}

export function isSelectableDefaultMode(mode: string, slug?: string | null): boolean {
  if (mode === FRIENDSGIVING_MODE) return isFriendsgivingSlug(slug);
  return SELECTABLE_DEFAULT_MODES.some((option) => option.value === mode);
}

/** Modes offered on the Displays page. Friendsgiving is the front window and the studio screen. */
export function selectableDefaultModes(slug: string, current?: string | null): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = isFriendsgivingSlug(slug)
    ? [...SELECTABLE_DEFAULT_MODES, { value: FRIENDSGIVING_MODE, label: "Friendsgiving" }]
    : [...SELECTABLE_DEFAULT_MODES];
  if (current && !options.some((option) => option.value === current)) {
    options.push({ value: current, label: current });
  }
  return options;
}

/** Plain text only. Tags are removed, not decoded into HTML. */
export function sanitizeCustomMessage(input: unknown): string {
  if (typeof input !== "string") return "";
  const withoutTags = input.replace(/<[^>]*>/g, "");
  const withoutControls = withoutTags.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  return withoutControls
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, CUSTOM_MESSAGE_MAX_LENGTH);
}

function plainText(input: unknown, max: number): string | null {
  const clean = sanitizeCustomMessage(input).replace(/\n/g, " ").trim();
  if (!clean) return null;
  return clean.slice(0, max);
}

function messageFromPayload(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  return sanitizeCustomMessage((payload as { message?: unknown }).message);
}

function pickStudio(source: StudioSessionView | null | undefined): Record<string, string> {
  if (!source) return {};
  const data: Record<string, string> = {};
  for (const key of STUDIO_DATA_KEYS) {
    const value = plainText(source[key], 80);
    if (value) data[key] = value;
  }
  return data;
}

function withStudioLines(
  data: Record<string, string>,
  key: typeof STUDIO_INFO_KEY | typeof STUDIO_CHECKOUT_KEY,
  lines: string[],
): Record<string, unknown> {
  return lines.length ? { ...data, [key]: lines } : data;
}

const NULLABLE_FILM_KEYS = new Set([
  "averageColorTurnaroundDays",
  "averageBwTurnaroundDays",
]);

const NUMERIC_FILM_KEYS = new Set<string>([
  ...FILM_STATS_DATA_KEYS.filter((key) => key !== "nextLabRun"),
  ...FILM_STATUS_DATA_KEYS.filter((key) => key !== "nextLabRun"),
]);

const OPEN_SIGN_COUNT_KEYS = [
  "rollsProcessing",
  "receivedToday",
  "receivedThisWeek",
  "scansSentToday",
  "scansSentThisWeek",
] as const;

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** The film-stats snapshot, with every other field dropped. */
export function sanitizeOpenSignStats(film: unknown): OpenSignStats {
  const source = film && typeof film === "object" ? film as Record<string, unknown> : {};
  const stats: OpenSignStats = {
    rollsProcessing: null,
    receivedToday: null,
    receivedThisWeek: null,
    scansSentToday: null,
    scansSentThisWeek: null,
    averageColorTurnaroundDays: null,
    averageBwTurnaroundDays: null,
    nextLabRun: null,
  };
  for (const key of OPEN_SIGN_COUNT_KEYS) stats[key] = finiteNumber(source[key]);
  stats.averageColorTurnaroundDays = finiteNumber(source.averageColorTurnaroundDays);
  stats.averageBwTurnaroundDays = finiteNumber(source.averageBwTurnaroundDays);
  stats.nextLabRun = plainText(source.nextLabRun, 80);
  return stats;
}

function pickFilm(film: FilmMetricsInput | null | undefined, keys: readonly string[]): Record<string, unknown> {
  if (!film) return {};
  const data: Record<string, unknown> = {};
  for (const key of keys) {
    const value = film[key];
    if (key === "nextLabRun") {
      const text = plainText(value, 80);
      if (text) data[key] = text;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      data[key] = value;
    } else if (value === null && NULLABLE_FILM_KEYS.has(key)) {
      data[key] = null;
    }
  }
  return data;
}

export function clampRefreshSeconds(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_REFRESH_SECONDS;
  return Math.min(MAX_REFRESH_SECONDS, Math.max(MIN_REFRESH_SECONDS, Math.round(value)));
}

function themeOf(theme: string | null | undefined): string {
  const trimmed = theme?.trim();
  return trimmed || DISPLAY_THEME;
}

function themeForMode(mode: string, stored: string | null | undefined): string {
  // yours-dark is a screen chrome choice. It wins over the per-mode CRT and
  // airport themes so a landscape poll can follow the Displays control.
  // Portrait rendering still keys off the mode, so studio-vertical stays put.
  if (stored?.trim() === YOURS_DARK_THEME) return YOURS_DARK_THEME;
  if (displayUsesAirportTheme(mode)) return AIRPORT_THEME;
  if (displayUsesCrtTheme(mode)) return CRT_GREEN_THEME;
  return themeOf(stored);
}

export const DISPLAY_DEV_BUILD_ID = "dev";
/** One automatic refresh every few minutes, so a stuck bundle cannot reload in a loop. */
export const DISPLAY_RELOAD_COOLDOWN_MS = 3 * 60 * 1000;
export const DISPLAY_RELOAD_STORAGE_KEY = "tmf-display-reload-at";

function cleanBuildId(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/[^\w.-]/g, "").slice(0, 80);
}

/** Vercel commit or deployment id, or a stable dev constant when neither is set. */
export function displayBuildId(env?: {
  VERCEL_GIT_COMMIT_SHA?: string;
  VERCEL_DEPLOYMENT_ID?: string;
}): string {
  const source = env ?? {
    VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
    VERCEL_DEPLOYMENT_ID: process.env.VERCEL_DEPLOYMENT_ID,
  };
  return cleanBuildId(source.VERCEL_GIT_COMMIT_SHA)
    || cleanBuildId(source.VERCEL_DEPLOYMENT_ID)
    || DISPLAY_DEV_BUILD_ID;
}

export function payloadBuildId(value: unknown): string {
  return cleanBuildId(typeof value === "string" ? value : "") || displayBuildId();
}

/**
 * Reload when the server was deployed since this page loaded, or when the
 * payload mode is newer than this bundle. A recent reload blocks another.
 */
export function displayNeedsReload(input: {
  loadedBuildId: string;
  payloadBuildId?: string | null;
  mode: string;
  now: number;
  lastReloadAt?: number | null;
}): boolean {
  const incoming = cleanBuildId(input.payloadBuildId ?? "");
  const buildChanged = incoming.length > 0 && incoming !== input.loadedBuildId;
  const unknownMode = !isKnownDisplayMode(input.mode);
  if (!buildChanged && !unknownMode) return false;
  const last = input.lastReloadAt;
  if (typeof last === "number" && Number.isFinite(last) && input.now - last < DISPLAY_RELOAD_COOLDOWN_MS) {
    return false;
  }
  return true;
}

function dataForMode(
  mode: string,
  input: DisplayResolveInput,
  itemData?: Record<string, unknown> | null,
): Record<string, unknown> {
  if (mode === "custom_message") {
    const message = sanitizeCustomMessage(itemData?.message);
    return message ? { message } : {};
  }
  if (mode === "studio_ending_soon") {
    return withStudioLines(
      pickStudio(input.studio?.endingSoon),
      STUDIO_CHECKOUT_KEY,
      studioCheckoutLinesForDisplay(input.display.slug, input.display.studio_checkout_lines),
    );
  }
  if (mode === "studio_active") {
    return withStudioLines(
      pickStudio(input.studio?.active),
      STUDIO_INFO_KEY,
      studioInfoLinesForDisplay(input.display.slug, input.display.studio_info_lines),
    );
  }
  if (mode === "studio_welcome") {
    return withStudioLines(
      pickStudio(input.studio?.welcome),
      STUDIO_INFO_KEY,
      studioInfoLinesForDisplay(input.display.slug, input.display.studio_info_lines),
    );
  }
  if (mode === "studio_upcoming") return pickStudio(input.studio?.upcoming);
  if (mode === "film_stats") return pickFilm(input.film, FILM_STATS_DATA_KEYS);
  if (mode === "film_status") return pickFilm(input.film, FILM_STATUS_DATA_KEYS);
  if (mode === "film_menu") {
    const menu = sanitizeFilmMenu(input.menu);
    return menu ? { menu } : {};
  }
  if (mode === "film_departures") {
    const departures = sanitizeFilmDepartures(input.departures);
    return departures ? { departures } : {};
  }
  return {};
}

function activePlaylistItem(playlist: PlaylistInput | null | undefined): PlaylistItemInput | null {
  if (!playlist?.items?.length) return null;
  const enabled = playlist.items.filter((item) => item.enabled !== false && item.mode?.trim());
  if (!enabled.length) return null;
  const index = playlist.activeIndex ?? 0;
  const safeIndex = ((Math.trunc(index) % enabled.length) + enabled.length) % enabled.length;
  return enabled[safeIndex] ?? null;
}

export function resolveDisplayState(input: DisplayResolveInput): ResolvedDisplay {
  const seconds = clampRefreshSeconds(input.display.refresh_seconds);
  // Reserved for the studio-window classifier. Phase 1 callers pass the row only.
  void input.now;

  if (input.display.is_enabled === false) {
    return {
      mode: "idle",
      theme: CRT_GREEN_THEME,
      refreshSeconds: seconds,
      buildId: displayBuildId(),
      data: {},
      priority: DISPLAY_PRIORITY.playlistOrDefault,
    };
  }

  // Friendsgiving is a temporary full-screen video. While it is the selected
  // mode on the front window or the studio screen it beats the Open sign,
  // a custom message, studio bookings, a playlist, and the departures board.
  // Screens without a Friendsgiving video ignore the mode name.
  if (
    isFriendsgivingSlug(input.display.slug)
    && (input.display.mode?.trim() || "") === FRIENDSGIVING_MODE
  ) {
    return {
      mode: FRIENDSGIVING_MODE,
      theme: themeForMode(FRIENDSGIVING_MODE, input.display.theme),
      refreshSeconds: seconds,
      buildId: displayBuildId(),
      data: {},
      priority: DISPLAY_PRIORITY.friendsgiving,
    };
  }

  const candidates: { mode: string; priority: number; data: Record<string, unknown> }[] = [];

  const overrideMode = input.display.override_mode?.trim() || "";
  if (overrideMode) {
    const overrideData = overrideMode === "custom_message"
      ? dataForMode(overrideMode, input, { message: messageFromPayload(input.display.override_payload) })
      : dataForMode(overrideMode, input);
    const usable = overrideMode !== "custom_message" || typeof overrideData.message === "string";
    if (usable) {
      candidates.push({ mode: overrideMode, priority: DISPLAY_PRIORITY.override, data: overrideData });
    }
  }

  const allowStudio = input.display.slug !== FRONT_WINDOW_SLUG;
  if (allowStudio && input.studio?.endingSoon) {
    candidates.push({
      mode: "studio_ending_soon",
      priority: DISPLAY_PRIORITY.studioActive,
      data: dataForMode("studio_ending_soon", input),
    });
  } else if (allowStudio && input.studio?.active) {
    candidates.push({
      mode: "studio_active",
      priority: DISPLAY_PRIORITY.studioActive,
      data: dataForMode("studio_active", input),
    });
  }

  if (allowStudio && input.studio?.welcome) {
    candidates.push({
      mode: "studio_welcome",
      priority: DISPLAY_PRIORITY.studioWelcome,
      data: dataForMode("studio_welcome", input),
    });
  }

  if (allowStudio && input.studio?.upcoming) {
    candidates.push({
      mode: "studio_upcoming",
      priority: DISPLAY_PRIORITY.studioUpcoming,
      data: dataForMode("studio_upcoming", input),
    });
  }

  const playlistItem = activePlaylistItem(input.playlist);
  if (playlistItem) {
    const playlistMode = !allowStudio && isStudioDisplayMode(playlistItem.mode)
      ? FRONT_WINDOW_STUDIO_FALLBACK_MODE
      : playlistItem.mode;
    candidates.push({
      mode: playlistMode,
      priority: DISPLAY_PRIORITY.playlistOrDefault,
      data: dataForMode(playlistMode, input, playlistItem.data ?? null),
    });
  } else {
    const storedMode = input.display.mode?.trim() || "idle";
    const defaultMode = !allowStudio && isStudioDisplayMode(storedMode)
      ? FRONT_WINDOW_STUDIO_FALLBACK_MODE
      : storedMode;
    const data = dataForMode(defaultMode, input);
    const mode = defaultMode === "custom_message" && typeof data.message !== "string" ? "idle" : defaultMode;
    candidates.push({
      mode,
      priority: DISPLAY_PRIORITY.playlistOrDefault,
      data: mode === "idle" && defaultMode === "custom_message" ? {} : data,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  const picked = candidates[0];
  const winner = !allowStudio && isStudioDisplayMode(picked.mode)
    ? {
      mode: FRONT_WINDOW_STUDIO_FALLBACK_MODE,
      priority: DISPLAY_PRIORITY.playlistOrDefault,
      data: dataForMode(FRONT_WINDOW_STUDIO_FALLBACK_MODE, input),
    }
    : picked;
  const now = input.now ?? new Date();
  const openSign = resolveOpenSignMode({
    slug: input.display.slug,
    openSignMode: input.display.open_sign_mode,
    openSignUntil: input.display.open_sign_until,
    legacyEnabled: input.display.show_open_sign === true,
    now,
  });
  const signCanShow = openSign === "auto" || openSign === "on";

  return {
    mode: winner.mode,
    theme: themeForMode(winner.mode, input.display.theme),
    refreshSeconds: seconds,
    buildId: displayBuildId(),
    data: winner.data,
    priority: winner.priority,
    ...(input.display.slug === FRONT_WINDOW_SLUG
      ? {
        openSign,
        ...(openSign === "on" ? { openSignUntil: openSignForceUntil(input.display.open_sign_until, now).toISOString() } : {}),
        ...(signCanShow ? { showOpenSign: true, openSignStats: sanitizeOpenSignStats(input.film) } : {}),
      }
      : {}),
  };
}

/** The only object a public display response is allowed to contain. */
export function toPublicDisplayPayload(resolved: {
  mode?: unknown;
  theme?: unknown;
  refreshSeconds?: unknown;
  buildId?: unknown;
  data?: unknown;
  showOpenSign?: unknown;
  openSign?: unknown;
  openSignUntil?: unknown;
  openSignStats?: unknown;
}): DisplayPayload {
  const mode = typeof resolved.mode === "string" && resolved.mode.trim() ? resolved.mode.trim() : "idle";
  const allowed = DATA_KEYS_BY_MODE[mode] ?? [];
  const source = resolved.data && typeof resolved.data === "object"
    ? resolved.data as Record<string, unknown>
    : {};
  const data: Record<string, unknown> = {};
  for (const key of allowed) {
    if (!(key in source)) continue;
    const value = source[key];
    if (key === "nextLabRun") {
      const text = plainText(value, 80);
      if (text) data[key] = text;
    } else if (key === STUDIO_INFO_KEY || key === STUDIO_CHECKOUT_KEY) {
      const lines = sanitizeStudioLines(value);
      if (lines.length) data[key] = lines;
    } else if ((STUDIO_DATA_KEYS as readonly string[]).includes(key)) {
      const text = plainText(value, 80);
      if (text) data[key] = text;
    } else if (key === "menu") {
      const menu = sanitizeFilmMenu(value);
      if (menu) data.menu = menu;
    } else if (key === "departures") {
      const departures = sanitizeFilmDepartures(value);
      if (departures) data.departures = departures;
    } else if (NUMERIC_FILM_KEYS.has(key)) {
      if (typeof value === "number" && Number.isFinite(value)) data[key] = value;
      else if (value === null && NULLABLE_FILM_KEYS.has(key)) data[key] = null;
    } else {
      data[key] = value;
    }
  }
  if (mode === "custom_message") {
    const message = sanitizeCustomMessage(data.message);
    if (message) data.message = message;
    else delete data.message;
  }
  const openSign = isOpenSignMode(resolved.openSign) ? resolved.openSign : null;
  const suppressOpenSign = mode === FRIENDSGIVING_MODE;
  const signCanShow = !suppressOpenSign && (
    openSign === "auto" || openSign === "on" || (openSign === null && resolved.showOpenSign === true)
  );
  let openSignUntil: string | undefined;
  if (openSign === "on" && typeof resolved.openSignUntil === "string") {
    const until = new Date(resolved.openSignUntil);
    if (!Number.isNaN(until.getTime())) openSignUntil = until.toISOString();
  }
  return {
    mode,
    theme: themeForMode(mode, typeof resolved.theme === "string" ? resolved.theme : null),
    refreshSeconds: clampRefreshSeconds(
      typeof resolved.refreshSeconds === "number" ? resolved.refreshSeconds : null,
    ),
    buildId: payloadBuildId(resolved.buildId),
    data,
    ...(suppressOpenSign ? {} : openSign ? { openSign } : {}),
    ...(suppressOpenSign ? {} : openSignUntil ? { openSignUntil } : {}),
    ...(signCanShow
      ? { showOpenSign: true, openSignStats: sanitizeOpenSignStats(resolved.openSignStats) }
      : {}),
  };
}

export function publicPayloadForDisplay(
  row: DisplayResolveInput["display"],
  extras?: Omit<DisplayResolveInput, "display">,
): DisplayPayload {
  const payload = toPublicDisplayPayload(resolveDisplayState({ display: row, ...extras }));
  return row.slug ? payloadForDisplaySlug(row.slug, payload) : payload;
}

/**
 * Every screen posts last_seen about once an hour. The window is the same
 * for every mode, including while the film menu or film stats stay cached.
 * `mode` is accepted so older callers keep compiling.
 */
export function displayOnlineWindowMs(mode?: string | null): number {
  void mode;
  return DISPLAY_ONLINE_WINDOW_MS;
}

export function isDisplayOnline(
  lastSeen: string | null | undefined,
  now = Date.now(),
  mode?: string | null,
): boolean {
  if (!lastSeen) return false;
  const time = new Date(lastSeen).getTime();
  if (Number.isNaN(time)) return false;
  const age = now - time;
  return age <= displayOnlineWindowMs(mode) && age >= -60_000;
}

export function parseHeartbeatClient(body: unknown, userAgent: string | null): HeartbeatClient {
  let appVersion: string | null = null;
  if (body && typeof body === "object" && "appVersion" in body) {
    const value = (body as { appVersion?: unknown }).appVersion;
    if (typeof value === "string") {
      const clean = value.replace(/[^\w.\-]/g, "").slice(0, 40);
      appVersion = clean || null;
    }
  }
  const agent = userAgent?.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 180) || null;
  return { appVersion, userAgent: agent };
}

export function isDisplayPayload(value: unknown): value is DisplayPayload {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if ("buildId" in record && typeof record.buildId !== "string") return false;
  if ("showOpenSign" in record && typeof record.showOpenSign !== "boolean") return false;
  if ("openSign" in record && !isOpenSignMode(record.openSign)) return false;
  if ("openSignUntil" in record && typeof record.openSignUntil !== "string") return false;
  if ("openSignStats" in record) {
    const stats = record.openSignStats;
    if (!stats || typeof stats !== "object" || Array.isArray(stats)) return false;
  }
  return typeof record.mode === "string"
    && typeof record.theme === "string"
    && typeof record.refreshSeconds === "number"
    && !!record.data
    && typeof record.data === "object";
}
