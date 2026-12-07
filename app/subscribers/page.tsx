import type { Metadata } from "next";
import SubscribersScreen from "@/components/subscribers/SubscribersScreen";

export const metadata: Metadata = {
  title: "Subscribers",
};

export default function SubscribersPage() {
  return <SubscribersScreen />;
}
