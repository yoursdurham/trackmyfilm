"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronRight, Inbox, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { openIncomingDraft } from "@/components/InternalHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { SquarespaceCheckSummary } from "@/lib/squarespace-orders";
import { isDisposableFilmType, summaryFilmStock } from "@/lib/disposable-roll";
import { formatStockMatchLabel, orderNotesForFilmListing } from "@/lib/film-stock-match";
import { correctFilmStockSpelling } from "@/lib/film-stocks";
import { preferredIntakeCustomerName } from "@/lib/incoming-drafts";
import type { Customer, IncomingSquarespaceDraft, RollDetail } from "@/lib/types";

/** Rows kept on screen before "Show all". */
export const PENDING_INTAKE_ROW_LIMIT = 8;

/** Remembers whether the Pending Intake section is open. Value is "open" or "closed". */
export const PENDING_INTAKE_SECTION_STORAGE_KEY = "trackmyfilm.pending-intake-section:v1";

export function readPendingIntakeSectionOpen(stored: string | null): boolean {
  return stored !== "closed";
}

export function pendingIntakeSectionStorageValue(open: boolean): "open" | "closed" {
  return open ? "open" : "closed";
}

export function visiblePendingIntakeDrafts<T>(
  drafts: readonly T[],
  showAll: boolean,
  limit = PENDING_INTAKE_ROW_LIMIT,
): T[] {
  if (showAll || drafts.length <= limit) return drafts.slice();
  return drafts.slice(0, limit);
}

function formatDraftDate(date: string | null) {
  if (!date) return "No drop-off date";
  try {
    return format(parseISO(date), "MMM d, yyyy");
  } catch {
    return date;
  }
}

function draftDisplayName(draft: IncomingSquarespaceDraft, customers: Customer[]) {
  const linked = draft.customer_id
    ? customers.find((customer) => customer.id === draft.customer_id) ?? null
    : null;
  return preferredIntakeCustomerName(draft, linked);
}

function rollCountLabel(count: number) {
  return `${count} ${count === 1 ? "roll" : "rolls"}`;
}

function summarizeRoll(roll: RollDetail) {
  const parts: string[] = [roll.film_type, roll.film_process];
  if (roll.scan_size) parts.push(roll.scan_size);
  if (roll.prints_4x6) parts.push("4x6 prints");
  const stock = summaryFilmStock(roll);
  if (stock) {
    const match = formatStockMatchLabel(roll);
    const spelled = correctFilmStockSpelling(stock);
    parts.push(match ? `${spelled} (${match})` : spelled);
  }
  return parts.filter((part) => part.trim()).join(" · ");
}

const sectionListeners = new Set<() => void>();
let cachedSectionOpen: boolean | undefined;

function subscribePendingIntakeSection(onChange: () => void) {
  sectionListeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== PENDING_INTAKE_SECTION_STORAGE_KEY) return;
    cachedSectionOpen = undefined;
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    sectionListeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Current open/closed choice. Expanded when nothing has been saved. */
export function readPendingIntakeSectionSnapshot(): boolean {
  if (cachedSectionOpen !== undefined) return cachedSectionOpen;
  try {
    cachedSectionOpen = readPendingIntakeSectionOpen(
      window.localStorage.getItem(PENDING_INTAKE_SECTION_STORAGE_KEY),
    );
  } catch {
    cachedSectionOpen = true;
  }
  return cachedSectionOpen;
}

function pendingIntakeServerSnapshot() {
  return true;
}

export function setPendingIntakeSectionOpen(open: boolean) {
  cachedSectionOpen = open;
  try {
    window.localStorage.setItem(
      PENDING_INTAKE_SECTION_STORAGE_KEY,
      pendingIntakeSectionStorageValue(open),
    );
  } catch {
    // Private browsing can block storage. The in-memory choice still applies.
  }
  sectionListeners.forEach((listener) => listener());
}

/** Clears the in-memory choice so tests do not leak into one another. */
export function resetPendingIntakeSectionStore() {
  cachedSectionOpen = undefined;
  sectionListeners.clear();
}

function CheckSummary({ summary }: { summary: SquarespaceCheckSummary }) {
  if (!summary.configured) {
    return (
      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
        {summary.message}
      </p>
    );
  }
  return (
    <div className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-sm text-slate-700">
      <p>
        Imported {summary.imported}. Skipped {summary.skippedDuplicate} already in the system. Skipped {summary.skippedNoFilm} with no film service. In-person POS orders are included.
      </p>
      {summary.importedOrderNumbers.length > 0 ? (
        <p className="mt-1 text-xs text-slate-500">
          New: {summary.importedOrderNumbers.join(", ")}
        </p>
      ) : null}
      {summary.updated > 0 ? (
        <p className="mt-1 text-xs text-slate-500">
          Updated pending: {summary.updatedOrderNumbers.join(", ") || String(summary.updated)}
        </p>
      ) : null}
      {summary.errors.length > 0 ? (
        <ul className="mt-2 list-disc pl-4 text-xs text-red-700">
          {summary.errors.slice(0, 10).map((error, index) => (
            <li key={`${error.orderNumber ?? "error"}-${index}`}>
              {error.orderNumber ? `${error.orderNumber}: ` : ""}
              {error.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PendingIntakeRow({
  draft,
  customers,
  sendEmail,
  receivePending,
  defaultOpen,
  onSendEmailChange,
  onEdit,
  onDismiss,
  onReceive,
}: {
  draft: IncomingSquarespaceDraft;
  customers: Customer[];
  sendEmail: boolean;
  receivePending: boolean;
  defaultOpen: boolean;
  onSendEmailChange: (checked: boolean) => void;
  onEdit: () => void;
  onDismiss: () => void;
  onReceive: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const displayName = draftDisplayName(draft, customers);
  const visibleNotes = orderNotesForFilmListing(
    draft.notes,
    draft.squarespace_film_listing,
    draft.roll_details,
  );
  const disposable = draft.roll_details.some((roll) => isDisposableFilmType(roll.film_type));
  const detailsId = `pending-intake-details-${draft.id}`;

  return (
    <li data-testid="pending-intake-row" className="py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          className="flex w-full min-w-0 items-start gap-x-2 rounded-md px-1 py-1 text-left hover:bg-amber-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:w-auto sm:flex-1 sm:items-center"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((current) => !current)}
        >
          <ChevronRight
            aria-hidden
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 transition-transform sm:mt-0 ${open ? "rotate-90" : ""}`}
          />
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-nowrap">
            <span className="shrink-0 font-medium text-slate-800">{draft.squarespace_order_number}</span>
            {draft.squarespace_channel === "pos" ? (
              <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-slate-600">POS</span>
            ) : null}
            {disposable ? (
              <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-slate-600">Disposable</span>
            ) : null}
            <span className="max-w-full break-words font-normal text-slate-600 sm:min-w-0 sm:truncate sm:whitespace-nowrap">
              {displayName || "No name yet"}
            </span>
            <span className="inline-flex shrink-0 items-center gap-x-2 text-xs text-slate-500">
              <span>{rollCountLabel(draft.roll_count)}</span>
              <span>{formatDraftDate(draft.dropoff_date)}</span>
            </span>
          </span>
        </button>
        <div
          data-testid="pending-intake-actions"
          className="flex w-full flex-wrap items-center gap-1.5 pl-5 sm:w-auto sm:shrink-0 sm:pl-0"
        >
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <Checkbox
              className="size-3.5"
              checked={sendEmail}
              onCheckedChange={(checked) => onSendEmailChange(checked === true)}
            />
            Send confirmation email
          </label>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="border-slate-200"
            onClick={onEdit}
          >
            Edit
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="border-slate-200"
            onClick={onDismiss}
          >
            Dismiss
          </Button>
          <Button
            type="button"
            size="xs"
            className="bg-amber-600 text-white hover:bg-amber-700"
            disabled={receivePending}
            onClick={onReceive}
          >
            Approve & Receive
          </Button>
        </div>
      </div>
      {open ? (
        <div
          id={detailsId}
          data-testid="pending-intake-details"
          className="ml-5 mt-1 space-y-1 border-l border-amber-200 pl-3 text-xs"
        >
          <p className="text-slate-500">
            {draft.customer_email || "No email"}
            {draft.customer_id ? (
              <>
                {" · "}
                <Link href={`/customers/${draft.customer_id}`} className="text-amber-700 underline">
                  Linked customer
                </Link>
              </>
            ) : null}
          </p>
          {draft.roll_details.length > 0 ? (
            <ul className="space-y-0.5 text-slate-500">
              {draft.roll_details.map((roll, index) => (
                <li key={`${roll.film_type}-${index}`}>{summarizeRoll(roll)}</li>
              ))}
            </ul>
          ) : null}
          {draft.squarespace_film_listing ? (
            <p className="whitespace-pre-wrap text-slate-700">
              Customer listed film: {draft.squarespace_film_listing}
            </p>
          ) : null}
          {visibleNotes ? (
            <p className="text-slate-500">Notes: {visibleNotes}</p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export type IncomingSquarespaceQueuePreview = {
  drafts: IncomingSquarespaceDraft[];
  customers?: Customer[];
};

type IncomingSquarespaceQueueProps = {
  /** Sample rows for tests. Skips the network and renders these drafts. */
  preview?: IncomingSquarespaceQueuePreview;
  initialSectionOpen?: boolean;
  initialShowAll?: boolean;
  initialOpenDraftIds?: readonly string[];
};

export default function IncomingSquarespaceQueue({
  preview,
  initialSectionOpen = true,
  initialShowAll = false,
  initialOpenDraftIds = [],
}: IncomingSquarespaceQueueProps = {}) {
  const queryClient = useQueryClient();
  const [dismissTarget, setDismissTarget] = useState<IncomingSquarespaceDraft | null>(null);
  const [sendEmailById, setSendEmailById] = useState<Record<string, boolean>>({});
  const [checkSummary, setCheckSummary] = useState<SquarespaceCheckSummary | null>(null);
  const [previewSectionOpen, setPreviewSectionOpen] = useState(initialSectionOpen);
  const [showAll, setShowAll] = useState(initialShowAll);
  const useLiveData = preview == null;
  const storedSectionOpen = useSyncExternalStore(
    subscribePendingIntakeSection,
    readPendingIntakeSectionSnapshot,
    pendingIntakeServerSnapshot,
  );
  const sectionOpen = useLiveData ? storedSectionOpen : previewSectionOpen;

  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["customers"],
    enabled: useLiveData,
    queryFn: async () => {
      const response = await fetch("/api/customers");
      if (!response.ok) throw new Error("Failed to fetch customers");
      return response.json();
    },
  });

  const { data: drafts = [], isLoading, isError } = useQuery<IncomingSquarespaceDraft[]>({
    queryKey: ["incomingDrafts"],
    enabled: useLiveData,
    queryFn: async () => {
      const response = await fetch("/api/incoming-drafts");
      if (!response.ok) throw new Error("Failed to load incoming Squarespace orders");
      return response.json();
    },
  });

  const liveCustomers = useLiveData ? customers : (preview?.customers ?? []);
  const liveDrafts = useLiveData ? drafts : (preview?.drafts ?? []);
  const showLoading = useLiveData && isLoading;
  const showError = useLiveData && isError;

  const receiveMutation = useMutation({
    mutationFn: async ({ id, send_email }: { id: string; send_email: boolean }) => {
      const response = await fetch(`/api/incoming-drafts/${id}/receive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_email }),
      });
      const data = await response.json().catch(() => null) as { error?: string; email?: { sent?: boolean; skipped?: boolean; error?: string } } | null;
      if (!response.ok) throw new Error(data?.error ?? "Failed to receive order");
      return data;
    },
    onSuccess: (data) => {
      if (data?.email?.sent) toast.success("Confirmation email sent");
      else if (data?.email?.skipped) toast.info(data.email.error ? `No email: ${data.email.error}` : "Confirmation email skipped");
      else if (data?.email?.error) toast.error(`Received, but email failed: ${data.email.error}`);
      toast.success("Marked Received by Yours");
      queryClient.invalidateQueries({ queryKey: ["incomingDrafts"] });
      queryClient.invalidateQueries({ queryKey: ["filmOrders"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const checkMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/incoming-drafts/check", { method: "POST" });
      const data = await response.json().catch(() => null) as (SquarespaceCheckSummary & { error?: string }) | null;
      if (!response.ok || !data) throw new Error(data?.error ?? "Could not check Squarespace");
      return data;
    },
    onSuccess: (summary) => {
      setCheckSummary(summary);
      if (useLiveData) setPendingIntakeSectionOpen(true);
      else setPreviewSectionOpen(true);
      if (summary.imported > 0 || summary.updated > 0) {
        queryClient.invalidateQueries({ queryKey: ["incomingDrafts"] });
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const dismissMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/incoming-drafts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "dismissed" }),
      });
      const data = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(data?.error ?? "Failed to dismiss draft");
      return data;
    },
    onSuccess: () => {
      toast.success("Squarespace order dismissed");
      setDismissTarget(null);
      queryClient.invalidateQueries({ queryKey: ["incomingDrafts"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const dismissName = dismissTarget ? draftDisplayName(dismissTarget, liveCustomers) : "";
  const visibleDrafts = visiblePendingIntakeDrafts(liveDrafts, showAll);
  const openDraftIds = new Set(initialOpenDraftIds);

  function toggleSection() {
    const next = !sectionOpen;
    if (useLiveData) setPendingIntakeSectionOpen(next);
    else setPreviewSectionOpen(next);
  }

  return (
    <section data-testid="pending-intake" className="mb-6 rounded-xl border border-stone-100 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 text-sm font-semibold text-slate-800">
          <button
            type="button"
            className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-expanded={sectionOpen}
            aria-controls="pending-intake-body"
            onClick={toggleSection}
          >
            <ChevronRight
              aria-hidden
              className={`h-4 w-4 shrink-0 text-amber-600 transition-transform ${sectionOpen ? "rotate-90" : ""}`}
            />
            <Inbox className="h-4 w-4 shrink-0 text-amber-600" />
            Pending Intake
            {!showLoading && !showError ? (
              <span className="text-xs font-medium text-slate-500">
                {liveDrafts.length} pending
              </span>
            ) : null}
          </button>
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="border-slate-200"
          disabled={checkMutation.isPending}
          onClick={() => checkMutation.mutate()}
        >
          {checkMutation.isPending ? (
            <>
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              Checking
            </>
          ) : "Check Squarespace"}
        </Button>
      </div>

      {sectionOpen ? (
        <div id="pending-intake-body">
          {checkSummary ? <CheckSummary summary={checkSummary} /> : null}

          {showLoading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
              Loading incoming orders
            </div>
          ) : showError ? (
            <p className="py-4 text-sm text-red-600">Could not load incoming Squarespace orders.</p>
          ) : liveDrafts.length === 0 ? (
            <p className="py-3 text-sm text-slate-500">
              No Squarespace orders waiting. Imported orders stay here until you physically receive the film and click Approve &amp; Receive.
            </p>
          ) : (
            <>
              <ul className="mt-2 divide-y divide-stone-100">
                {visibleDrafts.map((draft) => (
                  <PendingIntakeRow
                    key={draft.id}
                    draft={draft}
                    customers={liveCustomers}
                    sendEmail={sendEmailById[draft.id] !== false}
                    receivePending={receiveMutation.isPending}
                    defaultOpen={openDraftIds.has(draft.id)}
                    onSendEmailChange={(checked) => {
                      setSendEmailById((current) => ({ ...current, [draft.id]: checked }));
                    }}
                    onEdit={() => openIncomingDraft(draft)}
                    onDismiss={() => setDismissTarget(draft)}
                    onReceive={() => receiveMutation.mutate({
                      id: draft.id,
                      send_email: sendEmailById[draft.id] !== false,
                    })}
                  />
                ))}
              </ul>
              {liveDrafts.length > visibleDrafts.length ? (
                <button
                  type="button"
                  data-testid="pending-intake-show-all"
                  className="mt-2 rounded-md px-1 py-1 text-sm font-medium text-amber-700 hover:text-amber-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  onClick={() => setShowAll(true)}
                >
                  Show all {liveDrafts.length}
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      <AlertDialog open={Boolean(dismissTarget)} onOpenChange={(open) => { if (!open) setDismissTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Dismiss this Squarespace order?</AlertDialogTitle>
            <AlertDialogDescription>
              {dismissTarget
                ? `${dismissTarget.squarespace_order_number}${dismissName ? ` for ${dismissName}` : ""} will stay dismissed. It will not become a drop-off, and later imports will skip it.`
                : "It will stay dismissed and will not become a drop-off. Later imports will skip it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={dismissMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={dismissMutation.isPending || !dismissTarget}
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (dismissTarget) dismissMutation.mutate(dismissTarget.id);
              }}
            >
              {dismissMutation.isPending ? "Dismissing..." : "Dismiss"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
