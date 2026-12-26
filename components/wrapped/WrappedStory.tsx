"use client";

import { useMemo, useState } from "react";
import {
  colorBody,
  colorHeadline,
  dropoffWord,
  firstDropoffPill,
  formatShareLine,
  headlineStock,
  milesExplanation,
  possessiveName,
  rollsWord,
  thanksName,
  topFilmCaption,
  topFilmList,
  wrappedSlides,
} from "@/lib/wrapped/slides";
import type { WrappedStats } from "@/lib/wrapped/stats";
import { shortStockName } from "@/lib/wrapped/stats";
import { BUTTER, INK, LILAC, PINK, SAGE, STOCK_COLORS } from "@/lib/wrapped/theme";

function Canister({ color }: { color: string }) {
  return (
    <svg width="28" height="36" viewBox="0 0 100 130" aria-hidden="true">
      <path d="M58 112 H84 L80 126 H58Z" fill="#f4efe0" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <rect x="22" y="4" width="56" height="16" rx="5" fill={INK} />
      <rect x="12" y="16" width="76" height="100" rx="12" fill={color} stroke={INK} strokeWidth="5" />
      <rect x="12" y="52" width="76" height="34" fill={BUTTER} stroke={INK} strokeWidth="5" />
      <rect x="22" y="64" width="34" height="10" rx="2" fill={INK} />
    </svg>
  );
}

function Progress({ index, total, light = false }: { index: number; total: number; light?: boolean }) {
  const color = light ? BUTTER : INK;
  return (
    <div className="relative z-20 flex gap-1.5 px-5 pt-4">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className="h-1.5 flex-1 rounded-full"
          style={{ background: color, opacity: i <= index ? 1 : 0.25 }}
        />
      ))}
    </div>
  );
}

export default function WrappedStory({
  stats,
  storyHref,
  postHref,
}: {
  stats: WrappedStats;
  storyHref: string;
  postHref: string;
}) {
  const slides = useMemo(() => wrappedSlides(stats), [stats]);
  const [index, setIndex] = useState(0);
  const slide = slides[index] ?? slides[0]!;
  const last = index >= slides.length - 1;

  function go(next: number) {
    setIndex(Math.max(0, Math.min(slides.length - 1, next)));
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#1a1a1a] text-[#1a1a1a]">
      <div className="mx-auto flex w-full max-w-[430px] flex-1 flex-col md:max-w-[480px] md:py-6">
        <div
          className="relative flex min-h-[100dvh] flex-1 flex-col overflow-hidden md:min-h-[820px] md:rounded-[28px] md:border-4 md:border-[#1a1a1a] md:shadow-[10px_10px_0_#000]"
          style={{ background: slideBackground(slide.id) }}
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("a,button")) return;
            const rect = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
            const x = event.clientX - rect.left;
            go(x < rect.width * 0.35 ? index - 1 : index + 1);
          }}
        >
          <Progress index={index} total={slides.length} light={slide.id === "miles"} />
          <div className="flex flex-1 flex-col px-5 pb-6 pt-4 font-jetbrains">
            {slide.id === "intro" ? <IntroSlide stats={stats} /> : null}
            {slide.id === "rolls" ? <RollsSlide stats={stats} step={stepNumber(slides, "rolls")} /> : null}
            {slide.id === "formats" ? <FormatsSlide stats={stats} step={stepNumber(slides, "formats")} /> : null}
            {slide.id === "top-film" ? <TopFilmSlide stats={stats} step={stepNumber(slides, "top-film")} /> : null}
            {slide.id === "color" ? <ColorSlide stats={stats} step={stepNumber(slides, "color")} /> : null}
            {slide.id === "miles" ? <MilesSlide stats={stats} step={stepNumber(slides, "miles")} storyHref={storyHref} postHref={postHref} /> : null}
          </div>
          <div className="flex items-center justify-between px-5 pb-4 font-jetbrains text-[11px] font-bold uppercase tracking-[0.14em] opacity-75" style={{ color: slide.id === "miles" ? BUTTER : INK }}>
            <span>Track My Film · {(stats.firstName || "your").toLowerCase()}&apos;s {stats.year}</span>
            <span>{index + 1} / {slides.length}</span>
          </div>
        </div>
        {last ? null : (
          <p className="px-5 py-3 text-center font-jetbrains text-xs font-bold text-[#FFF6D3] md:text-[#1a1a1a]">
            Tap to keep going
          </p>
        )}
      </div>
    </div>
  );
}

function stepNumber(slides: { id: string }[], id: string): string {
  const numbered = slides.filter((slide) => slide.id !== "intro");
  const index = numbered.findIndex((slide) => slide.id === id);
  return String(index + 1).padStart(2, "0");
}

function slideBackground(id: string): string {
  if (id === "intro") return PINK;
  if (id === "rolls") return SAGE;
  if (id === "formats") return LILAC;
  if (id === "top-film") return BUTTER;
  if (id === "color") return PINK;
  return INK;
}

function IntroSlide({ stats }: { stats: WrappedStats }) {
  return (
    <div className="relative flex flex-1 flex-col">
      <div className="absolute -right-16 top-24 size-44 rounded-full border-4 border-[#1a1a1a] bg-[#A1CC93]" />
      <div className="absolute -left-16 bottom-16 size-36 rounded-full border-4 border-[#1a1a1a] bg-[#C5AED7]" />
      <span className="relative z-10 mt-4 inline-flex self-start rounded-full bg-[#1a1a1a] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFF6D3]">
        Track My Film · year in review
      </span>
      <div className="relative z-10 mt-16">
        <div className="text-5xl font-extrabold leading-[0.85] tracking-tight sm:text-6xl">{possessiveName(stats.firstName)}</div>
        <div className="mt-3 text-7xl font-extrabold leading-[0.8] tracking-tight text-[#FFF6D3] [text-shadow:6px_6px_0_#1a1a1a] sm:text-8xl">{stats.year}</div>
        <div className="mt-4 text-5xl font-extrabold leading-[0.85] tracking-tight sm:text-6xl">IN FILM</div>
      </div>
      <span className="relative z-10 mt-auto inline-flex self-start rounded-full border-[3px] border-[#1a1a1a] bg-[#FFF6D3] px-4 py-2 text-sm font-extrabold shadow-[4px_4px_0_#1a1a1a]">
        let&apos;s look back →
      </span>
    </div>
  );
}

function RollsSlide({ stats, step }: { stats: WrappedStats; step: string }) {
  const cans = Math.min(stats.rolls, 120);
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-xs font-bold uppercase tracking-[0.14em]">{step} / rolls</p>
      <p className="mt-3 text-2xl font-extrabold">you dropped off</p>
      <p className="text-8xl font-extrabold leading-none tracking-tight">{stats.rolls}</p>
      <p className="text-6xl font-extrabold leading-none text-[#FFF6D3] [text-shadow:5px_5px_0_#1a1a1a]">{rollsWord(stats.rolls)}</p>
      <div className="mt-4 flex flex-wrap gap-1">
        {Array.from({ length: cans }, (_, i) => (
          <Canister key={i} color={STOCK_COLORS[i % STOCK_COLORS.length]!} />
        ))}
      </div>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <span className="rounded-full border-[3px] border-[#1a1a1a] bg-[#FFF6D3] px-3 py-1 text-sm font-extrabold">
          {stats.dropoffs} {dropoffWord(stats.dropoffs)}
        </span>
        {firstDropoffPill(stats) ? (
          <span className="rounded-full border-[3px] border-[#1a1a1a] bg-[#FFF6D3] px-3 py-1 text-sm font-extrabold">
            {firstDropoffPill(stats)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function FormatsSlide({ stats, step }: { stats: WrappedStats; step: string }) {
  const known = stats.mm35 + stats.mm120;
  const p35 = known ? Math.round((100 * stats.mm35) / known) : 0;
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-xs font-bold uppercase tracking-[0.14em]">{step} / formats</p>
      <p className="mt-3 text-4xl font-extrabold tracking-tight">35mm or 120?</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-3xl border-4 border-[#1a1a1a] bg-[#FFF6D3] p-4 shadow-[6px_6px_0_#1a1a1a]">
          <div className="text-6xl font-extrabold leading-none">{stats.mm35}</div>
          <div className="mt-2 text-2xl font-extrabold">35mm</div>
          <div className="mt-3 text-sm font-bold">{p35}% of your rolls</div>
        </div>
        <div className="rounded-3xl border-4 border-[#1a1a1a] bg-[#DDB1B1] p-4 shadow-[6px_6px_0_#1a1a1a]">
          <div className="text-6xl font-extrabold leading-none">{stats.mm120}</div>
          <div className="mt-2 text-2xl font-extrabold">120</div>
          <div className="mt-3 text-sm font-bold">{100 - p35}% of your rolls</div>
        </div>
      </div>
      <div className="mt-5 flex h-10 overflow-hidden rounded-xl border-4 border-[#1a1a1a] shadow-[4px_4px_0_#1a1a1a]">
        <div className="flex items-center bg-[#FFF6D3] px-3 text-sm font-extrabold" style={{ width: `${p35}%` }}>35mm</div>
        <div className="flex flex-1 items-center justify-center border-l-4 border-[#1a1a1a] bg-[#DDB1B1] text-sm font-extrabold">120</div>
      </div>
      <p className="mt-5 text-lg font-bold leading-snug">{formatShareLine(stats)}</p>
    </div>
  );
}

function TopFilmSlide({ stats, step }: { stats: WrappedStats; step: string }) {
  const headline = headlineStock(stats);
  const list = topFilmList(stats);
  const max = list[0]?.count || stats.topStockCount || 1;
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-xs font-bold uppercase tracking-[0.14em]">{step} / top film</p>
      <p className="mt-3 text-2xl font-extrabold">your #1 film was</p>
      {headline.brand ? <div className="mt-2 text-4xl font-extrabold leading-none">{headline.brand}</div> : null}
      <div className="mt-2 inline-flex self-start border-4 border-[#1a1a1a] bg-[#DDB1B1] px-2 py-1 text-4xl font-extrabold leading-none shadow-[6px_6px_0_#1a1a1a] sm:text-5xl">
        {headline.name}
      </div>
      {headline.speed ? <div className="mt-3 text-6xl font-extrabold leading-none">{headline.speed}</div> : null}
      <p className="mt-3 text-base font-bold">{topFilmCaption(stats)}</p>
      {list.length ? (
        <div className="mt-4 space-y-2">
          {list.map((row, i) => (
            <div key={row.stock} className="flex items-center gap-2">
              <span className="w-4 text-sm font-extrabold">{i + 1}</span>
              <span
                className="rounded-lg border-[3px] border-[#1a1a1a] px-2 py-1 text-sm font-extrabold shadow-[3px_3px_0_#1a1a1a]"
                style={{ background: STOCK_COLORS[i]!, width: `${Math.max(28, Math.round((row.count / max) * 70))}%` }}
              >
                ×{row.count}
              </span>
              <span className="whitespace-nowrap text-sm font-bold">{row.short}</span>
            </div>
          ))}
        </div>
      ) : null}
      {stats.distinctStocks > 1 ? (
        <span className="mt-auto inline-flex self-start rounded-full border-[3px] border-[#1a1a1a] bg-[#C5AED7] px-3 py-1 text-sm font-extrabold">
          {stats.distinctStocks} different films this year
        </span>
      ) : (
        <span className="mt-auto inline-flex self-start rounded-full border-[3px] border-[#1a1a1a] bg-[#C5AED7] px-3 py-1 text-sm font-extrabold">
          {shortStockName(stats.topStock)}
        </span>
      )}
    </div>
  );
}

function ColorSlide({ stats, step }: { stats: WrappedStats; step: string }) {
  const dots = Math.min(stats.rolls, 120);
  const mixed = stats.color > 0 && stats.blackAndWhite > 0;
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-xs font-bold uppercase tracking-[0.14em]">{step} / color vs. black & white</p>
      <p className="mt-3 text-3xl font-extrabold">{colorHeadline(stats)}</p>
      {mixed ? (
        <>
          <p className="text-8xl font-extrabold leading-none">{stats.colorPercent}<span className="text-4xl">%</span></p>
          <p className="mt-2 text-xl font-extrabold">{colorBody(stats)}</p>
        </>
      ) : (
        <p className="mt-4 text-2xl font-extrabold leading-snug">{colorBody(stats)}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {Array.from({ length: dots }, (_, i) => (
          <span
            key={i}
            className="size-3.5 rounded-full border-2 border-[#1a1a1a]"
            style={{ background: i < stats.color ? SAGE : INK }}
          />
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="rounded-full border-[3px] border-[#1a1a1a] bg-[#A1CC93] px-3 py-1 text-sm font-extrabold">{stats.color} color</span>
        <span className="rounded-full border-[3px] border-[#1a1a1a] bg-[#1a1a1a] px-3 py-1 text-sm font-extrabold text-[#FFF6D3]">{stats.blackAndWhite} black & white</span>
      </div>
      {mixed ? (
        <p className="mt-4 text-sm font-bold leading-snug">One dot per roll.<br />The dark ones are black & white.</p>
      ) : null}
    </div>
  );
}

function MilesSlide({
  stats,
  step,
  storyHref,
  postHref,
}: {
  stats: WrappedStats;
  step: string;
  storyHref: string;
  postHref: string;
}) {
  return (
    <div className="relative flex flex-1 flex-col text-[#FFF6D3]">
      <div className="absolute -right-20 top-16 size-44 rounded-full bg-[#C5AED7]" />
      <p className="relative z-10 text-xs font-bold uppercase tracking-[0.14em]">{step} / miles saved</p>
      <p className="relative z-10 mt-3 text-2xl font-extrabold">you skipped</p>
      <p className="relative z-10 text-8xl font-extrabold leading-none text-[#A1CC93]">{stats.miles}</p>
      <p className="relative z-10 text-6xl font-extrabold leading-none text-[#DDB1B1]">MILES</p>
      <p className="relative z-10 mt-4 text-base font-bold leading-snug">{milesExplanation(stats)}</p>
      <div className="relative z-10 mt-6 border-t border-[#FFF6D3]/40 pt-5">
        <p className="text-4xl font-extrabold tracking-tight">Thanks, {thanksName(stats.firstName)}.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/yours-logo.png" alt="Yours," className="mt-4 h-12 w-auto" />
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em]">Durham, NC · Track My Film</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={storyHref} className="rounded-full border-[3px] border-[#FFF6D3] bg-[#A1CC93] px-3 py-1.5 text-xs font-extrabold text-[#1a1a1a]">
            Download story card (9:16)
          </a>
          <a href={postHref} className="rounded-full border-[3px] border-[#FFF6D3] bg-[#FFF6D3] px-3 py-1.5 text-xs font-extrabold text-[#1a1a1a]">
            Download post (4:5)
          </a>
        </div>
      </div>
    </div>
  );
}
