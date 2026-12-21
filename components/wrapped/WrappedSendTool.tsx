"use client";

import { useState } from "react";

type DryRun = {
  year: number;
  eligibleCount: number;
  skippedCount: number;
  alreadySentCount: number;
  remainingCount: number;
  eligible: { email: string; firstName: string; rolls: number; topStock: string }[];
  skipped: { email: string; reason: string }[];
  missing: string[];
};

export default function WrappedSendTool() {
  const [dry, setDry] = useState<DryRun | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewEmail, setPreviewEmail] = useState("");
  const [limit, setLimit] = useState("95");
  const [sampleEmail, setSampleEmail] = useState("");

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    setNote("");
    try {
      const response = await fetch("/api/wrapped/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) {
        setNote(data.error ?? "That request failed.");
        return data;
      }
      return data;
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 font-jetbrains text-[#1a1a1a]">
      <header>
        <h1 className="text-3xl font-extrabold">2026 Wrapped</h1>
        <p className="mt-2 text-sm font-bold leading-relaxed">
          Dry-run first. A live send goes out in batches of at most 95, skips anyone already recorded, and never emails a suppressed or unsubscribed address.
        </p>
      </header>

      <section className="rounded-2xl border-2 border-[#1a1a1a] bg-[#FFF6D3] p-4">
        <h2 className="text-lg font-extrabold">Preview one customer</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={previewEmail}
            onChange={(event) => setPreviewEmail(event.target.value)}
            placeholder="customer email"
            className="min-w-64 flex-1 rounded-xl border-2 border-[#1a1a1a] bg-white px-3 py-2 text-sm"
          />
          <a
            href={previewEmail ? `/wrapped/preview?email=${encodeURIComponent(previewEmail)}` : "/wrapped/preview"}
            className="rounded-full border-[3px] border-[#1a1a1a] bg-[#C5AED7] px-4 py-2 text-sm font-extrabold"
          >
            Open preview
          </a>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-[#1a1a1a] bg-white p-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const data = await run({ mode: "dry-run" });
              if (data?.eligible) setDry(data);
            }}
            className="rounded-full border-[3px] border-[#1a1a1a] bg-[#A1CC93] px-4 py-2 text-sm font-extrabold"
          >
            Dry-run recipients
          </button>
        </div>
        {dry ? (
          <div className="mt-4 space-y-2 text-sm font-bold">
            <p>{dry.eligibleCount} customers have 2026 rolls.</p>
            <p>{dry.remainingCount} still to send. {dry.alreadySentCount} already recorded. {dry.skippedCount} skipped.</p>
            {dry.missing.length ? <p>Missing before a send: {dry.missing.join(", ")}</p> : null}
            <div className="max-h-64 overflow-auto rounded-xl border border-[#1a1a1a] bg-[#FFF6D3] p-3">
              {dry.eligible.map((row) => (
                <div key={row.email} className="flex justify-between gap-3 py-1">
                  <span>{row.firstName || "Customer"} · {row.rolls} rolls</span>
                  <a className="underline" href={`/wrapped/preview?email=${encodeURIComponent(row.email)}`}>{row.email}</a>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border-2 border-[#1a1a1a] bg-[#DDB1B1] p-4">
        <h2 className="text-lg font-extrabold">Send a test</h2>
        <p className="mt-1 text-sm font-bold">The test only goes to hello@yoursdurham.com. You can preview another customer&apos;s numbers in that test.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={sampleEmail}
            onChange={(event) => setSampleEmail(event.target.value)}
            placeholder="optional sample customer email"
            className="min-w-64 flex-1 rounded-xl border-2 border-[#1a1a1a] bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const data = await run({ mode: "test", to: "hello@yoursdurham.com", sampleEmail });
              if (data?.sent) setNote(`Test sent to ${data.to}.`);
            }}
            className="rounded-full border-[3px] border-[#1a1a1a] bg-[#FFF6D3] px-4 py-2 text-sm font-extrabold"
          >
            Send test to hello@
          </button>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-[#1a1a1a] bg-[#1a1a1a] p-4 text-[#FFF6D3]">
        <h2 className="text-lg font-extrabold">Send the next batch</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-sm font-bold">
            Limit
            <input
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
              className="ml-2 w-20 rounded-lg border-2 border-[#FFF6D3] bg-transparent px-2 py-1"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Send the next Wrapped batch to real customers?")) return;
              const data = await run({ mode: "send", limit: Number(limit) });
              if (data?.sent) setNote(`Sent ${data.sent.length}. ${data.remaining} remaining.`);
            }}
            className="rounded-full border-[3px] border-[#FFF6D3] bg-[#A1CC93] px-4 py-2 text-sm font-extrabold text-[#1a1a1a]"
          >
            Send next batch
          </button>
        </div>
      </section>

      {note ? <p className="text-sm font-bold">{note}</p> : null}
    </main>
  );
}
