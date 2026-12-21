import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatWrappedDate, shortStockName, type WrappedStats } from "@/lib/wrapped/stats";
import { dropoffWord } from "@/lib/wrapped/slides";
import { wrappedOgFonts } from "@/lib/wrapped/og-fonts";
import { BUTTER, INK, LILAC, PINK, SAGE, SHOP_NAME } from "@/lib/wrapped/theme";

export type WrappedCardKind = "story" | "post";

let logoSrc: string | null = null;

async function logoDataUri(): Promise<string> {
  if (logoSrc) return logoSrc;
  const bytes = await readFile(join(process.cwd(), "public/yours-logo.png"));
  logoSrc = `data:image/png;base64,${bytes.toString("base64")}`;
  return logoSrc;
}

function StatBox({
  label,
  value,
  note,
  bg,
  width,
  fg = INK,
  valueSize = 56,
}: {
  label: string;
  value: string;
  note: string;
  bg: string;
  width: number;
  fg?: string;
  valueSize?: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width,
        background: bg,
        color: fg,
        border: `4px solid ${INK}`,
        borderRadius: 28,
        padding: "22px 22px 18px",
        boxShadow: `8px 8px 0 ${INK}`,
      }}
    >
      <div style={{ display: "flex", fontSize: 20, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>{label}</div>
      <div style={{ display: "flex", fontSize: valueSize, fontWeight: 800, lineHeight: 1, marginTop: 10 }}>{value}</div>
      <div style={{ display: "flex", fontSize: 22, fontWeight: 700, marginTop: 12, lineHeight: 1.3 }}>{note}</div>
    </div>
  );
}

export async function wrappedCardResponse(stats: WrappedStats, kind: WrappedCardKind) {
  const fonts = await wrappedOgFonts();
  const logo = await logoDataUri();
  const story = kind === "story";
  const width = 1080;
  const height = story ? 1920 : 1350;
  const name = stats.firstName.trim() || "Your";
  const top = stats.topStock ? shortStockName(stats.topStock) : "Film";
  const first = formatWrappedDate(stats.firstDropoffDate);
  const films = stats.distinctStocks === 1 ? "1 film" : `${stats.distinctStocks} films`;
  const formatValue = stats.mm35 && stats.mm120
    ? `${stats.mm35} / ${stats.mm120}`
    : stats.mm35
      ? "35mm"
      : stats.mm120
        ? "120"
        : "—";
  const formatNote = stats.mm35 && stats.mm120
    ? "rolls this year"
    : stats.mm35 || stats.mm120
      ? "every roll this year"
      : "formats";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: PINK,
          color: INK,
          fontFamily: "JetBrains Mono",
          padding: story ? "64px 56px 48px" : "40px 40px 28px",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -80,
            top: story ? 40 : 20,
            width: story ? 280 : 220,
            height: story ? 280 : 220,
            borderRadius: 999,
            background: LILAC,
            border: `4px solid ${INK}`,
            display: "flex",
          }}
        />
        <div
          style={{
            display: "flex",
            background: INK,
            color: BUTTER,
            borderRadius: 999,
            padding: "12px 22px",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 2,
            textTransform: "uppercase",
            alignSelf: "flex-start",
          }}
        >
          Track My Film · year in review
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: story ? 48 : 28 }}>
          <div style={{ display: "flex", fontSize: story ? 84 : 64, fontWeight: 800, lineHeight: 0.95 }}>
            {name}&apos;s {stats.year}
          </div>
          <div style={{ display: "flex", fontSize: story ? 84 : 64, fontWeight: 800, lineHeight: 0.95 }}>in film</div>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 22,
            marginTop: story ? 36 : 24,
          }}
        >
          <StatBox
            label="Rolls dropped off"
            value={String(stats.rolls)}
            note={`across ${stats.dropoffs} ${dropoffWord(stats.dropoffs)}`}
            bg={BUTTER}
            width={story ? 450 : 300}
          />
          <StatBox
            label="Top film"
            value={top}
            note={`${stats.topStockCount} ${stats.topStockCount === 1 ? "roll" : "rolls"} · ${films}`}
            bg={LILAC}
            width={story ? 450 : 300}
            valueSize={top.length > 8 ? 32 : 56}
          />
          <StatBox
            label="Color vs. black & white"
            value={`${stats.colorPercent}%`}
            note={`${stats.color} color · ${stats.blackAndWhite} B&W`}
            bg={SAGE}
            width={story ? 450 : 300}
          />
          <StatBox
            label={story ? "35mm vs. 120" : "35mm / 120"}
            value={formatValue}
            note={formatNote}
            bg={BUTTER}
            width={story ? 450 : 300}
          />
          {!story ? (
            <StatBox
              label="First drop-off"
              value={first || "2026"}
              note="first of the year"
              bg={LILAC}
              width={300}
            />
          ) : null}
          {!story ? (
            <StatBox
              label="Miles saved"
              value={String(stats.miles)}
              note="to Raleigh and back"
              bg={INK}
              fg={SAGE}
              width={300}
            />
          ) : null}
        </div>
        {story ? (
          <div
            style={{
              display: "flex",
              marginTop: 36,
              background: INK,
              color: BUTTER,
              borderRadius: 28,
              padding: "28px 32px",
              alignItems: "center",
              gap: 24,
            }}
          >
            <div style={{ display: "flex", fontSize: 84, fontWeight: 800, color: SAGE }}>{stats.miles}</div>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 26, fontWeight: 700, lineHeight: 1.35 }}>
              <div style={{ display: "flex" }}>miles saved</div>
              <div style={{ display: "flex" }}>of driving to the lab in Raleigh.</div>
              <div style={{ display: "flex" }}>We drove your film there for you.</div>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              marginTop: 28,
              background: BUTTER,
              border: `4px solid ${INK}`,
              borderRadius: 28,
              padding: "22px 28px",
              justifyContent: "space-between",
              alignItems: "center",
              boxShadow: `8px 8px 0 ${INK}`,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", fontSize: 28, fontWeight: 800, lineHeight: 1.3 }}>
              <div style={{ display: "flex" }}>Tried {films} this year.</div>
              <div style={{ display: "flex" }}>Thanks for shooting with us!</div>
            </div>
            <div style={{ display: "flex", background: INK, borderRadius: 18, padding: "10px 14px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} width={180} height={58} alt="" />
            </div>
          </div>
        )}
        <div
          style={{
            display: "flex",
            marginTop: "auto",
            justifyContent: "space-between",
            alignItems: "flex-end",
            fontSize: story ? 22 : 18,
            fontWeight: 700,
          }}
        >
          <div style={{ display: "flex" }}>
            {first ? `Shooting since ${first} · ` : ""}Thanks for a great year!
          </div>
          {story ? (
            <div style={{ display: "flex", background: INK, borderRadius: 18, padding: "8px 12px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} width={180} height={58} alt="" />
            </div>
          ) : (
            <div style={{ display: "flex", fontSize: 18 }}>Track My Film · by {SHOP_NAME} Durham</div>
          )}
        </div>
      </div>
    ),
    { width, height, fonts },
  );
}
