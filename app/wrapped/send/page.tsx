import { redirect } from "next/navigation";
import InternalHeader from "@/components/InternalHeader";
import WrappedSendTool from "@/components/wrapped/WrappedSendTool";
import { staffSession } from "@/lib/wrapped/access";

export const dynamic = "force-dynamic";

export default async function WrappedSendPage() {
  if (!(await staffSession())) redirect("/login?redirectTo=/wrapped/send");
  return (
    <div className="min-h-screen bg-[#F7F3EC]">
      <InternalHeader title="Wrapped" subtitle="2026 year in review" />
      <WrappedSendTool />
    </div>
  );
}
