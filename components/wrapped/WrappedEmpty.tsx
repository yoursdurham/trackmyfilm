import Link from "next/link";

export default function WrappedEmpty({
  title,
  body,
  actionHref,
  actionLabel,
}: {
  title: string;
  body: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#DDB1B1] px-6 font-jetbrains text-[#1a1a1a]">
      <p className="rounded-full bg-[#1a1a1a] px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#FFF6D3]">
        Track My Film · year in review
      </p>
      <h1 className="mt-6 max-w-md text-center text-3xl font-extrabold">{title}</h1>
      <p className="mt-3 max-w-md text-center text-sm font-bold leading-relaxed">{body}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="mt-6 rounded-full border-[3px] border-[#1a1a1a] bg-[#FFF6D3] px-4 py-2 text-sm font-extrabold shadow-[4px_4px_0_#1a1a1a]"
        >
          {actionLabel}
        </Link>
      ) : null}
    </main>
  );
}
