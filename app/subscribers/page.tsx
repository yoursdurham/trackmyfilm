import type { Metadata } from "next";
import SubscribersScreen from "@/components/subscribers/SubscribersScreen";
import { subscribersFont } from "./font";

export const metadata: Metadata = {
  title: "Subscribers",
};

export default function SubscribersPage() {
  return (
    <div className={`${subscribersFont.className} min-h-screen bg-gradient-to-br from-stone-50 via-orange-50/30 to-amber-50/20 text-slate-800`}>
      <SubscribersScreen />
    </div>
  );
}
