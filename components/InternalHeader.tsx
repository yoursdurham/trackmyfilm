"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, DollarSign, ExternalLink, Images, LogOut, Mail, Monitor, Plus, Printer, Search, Ticket, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import NewDropoffForm from "@/components/NewDropoffForm";
import { PRINT_SALES_ADMIN_URL } from "@/lib/print-sales";
import type { Customer, IncomingSquarespaceDraft } from "@/lib/types";

const NEW_DROPOFF_EVENT = "tmf:new-dropoff";
const OPEN_INCOMING_DRAFT_EVENT = "tmf:open-incoming-draft";

export function openNewDropoffDialog() {
  window.dispatchEvent(new Event(NEW_DROPOFF_EVENT));
}

export function openIncomingDraft(draft: IncomingSquarespaceDraft) {
  window.dispatchEvent(new CustomEvent<IncomingSquarespaceDraft>(OPEN_INCOMING_DRAFT_EVENT, { detail: draft }));
}

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: Search },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/numbers", label: "Numbers", icon: DollarSign },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/subscribers", label: "Subscribers", icon: Ticket },
  { href: PRINT_SALES_ADMIN_URL, label: "Print Sales", icon: Printer, external: true },
  { href: "/displays", label: "Displays", icon: Monitor },
  { href: "/dashboard/photos", label: "Photos", icon: Images },
  { href: "/marketing", label: "Marketing", icon: Mail },
  { href: "/wrapped/send", label: "Wrapped", icon: Mail },
];

export default function InternalHeader({
  title = "Yours Durham",
  subtitle = "Film Lab Tracker",
}: {
  title?: string;
  subtitle?: string;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [incomingDraft, setIncomingDraft] = useState<IncomingSquarespaceDraft | null>(null);
  const pathname = usePathname() ?? "";
  const queryClient = useQueryClient();

  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["customers"],
    queryFn: async () => {
      const response = await fetch("/api/customers");
      if (!response.ok) throw new Error("Failed to fetch customers");
      return response.json();
    },
  });

  useEffect(() => {
    const openBlank = () => {
      setIncomingDraft(null);
      setFormOpen(true);
    };
    const openDraft = (event: Event) => {
      const detail = (event as CustomEvent<IncomingSquarespaceDraft>).detail;
      if (!detail?.id) return;
      setIncomingDraft(detail);
      setFormOpen(true);
    };
    window.addEventListener(NEW_DROPOFF_EVENT, openBlank);
    window.addEventListener(OPEN_INCOMING_DRAFT_EVENT, openDraft);
    return () => {
      window.removeEventListener(NEW_DROPOFF_EVENT, openBlank);
      window.removeEventListener(OPEN_INCOMING_DRAFT_EVENT, openDraft);
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-stone-200/50 bg-white/80 backdrop-blur-lg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
            <div className="flex shrink-0 items-center gap-3">
              <Image
                src="/logo.png"
                alt="Yours Durham"
                width={36}
                height={36}
                className="h-9 w-9 rounded-xl object-cover"
              />
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold text-slate-800">{title}</h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">{subtitle}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isExternal = "external" in item && item.external;
                const isActive = !isExternal && (item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`));
                const button = (
                  <Button
                    variant="outline"
                    size="icon"
                    className={`border-slate-200 sm:w-auto sm:px-3 ${
                      isActive ? "bg-amber-50 text-amber-700" : ""
                    }`}
                    title={isExternal ? `${item.label} (opens in a new tab)` : item.label}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="ml-2 hidden sm:inline">{item.label}</span>
                    {isExternal ? (
                      <ExternalLink className="ml-1 hidden size-3 opacity-70 sm:inline-block" aria-hidden="true" />
                    ) : null}
                  </Button>
                );
                if (isExternal) {
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${item.label}, opens in a new tab`}
                    >
                      {button}
                    </a>
                  );
                }
                return (
                  <Link key={item.href} href={item.href}>
                    {button}
                  </Link>
                );
              })}
              <form action="/api/auth/logout" method="POST">
                <Button type="submit" variant="ghost" size="icon" title="Sign out" className="text-slate-500 hover:text-slate-700">
                  <LogOut className="h-4 w-4" />
                </Button>
              </form>
              <Button
                onClick={() => {
                  setIncomingDraft(null);
                  setFormOpen(true);
                }}
                className="bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/25 hover:from-amber-600 hover:to-orange-600"
              >
                <Plus className="h-4 w-4" />
                <span className="ml-2 hidden sm:inline">New Drop-off</span>
                <span className="ml-1 text-sm font-medium sm:hidden">New</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <NewDropoffForm
        key={incomingDraft?.id ?? "manual"}
        open={formOpen}
        incomingDraft={incomingDraft}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setIncomingDraft(null);
        }}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["filmOrders"] });
          queryClient.invalidateQueries({ queryKey: ["customers"] });
          queryClient.invalidateQueries({ queryKey: ["incomingDrafts"] });
        }}
        customers={customers}
      />
    </>
  );
}
