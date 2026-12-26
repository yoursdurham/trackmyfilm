import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your 2026 in film · Track My Film",
  robots: { index: false, follow: false },
};

export default function WrappedLayout({ children }: { children: React.ReactNode }) {
  return children;
}
