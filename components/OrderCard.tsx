"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Layers, ChevronDown, Calendar, Trash2, ExternalLink, Clock, ChevronRight, Copy, Check, Loader2, RefreshCw, FileText, Pencil, Mail, User, Send } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import StatusBadge from "./StatusBadge";
import FilmProcessBadge from "./FilmProcessBadge";
import CopyField from "./CopyField";
import OrderDateNote from "./OrderDateNote";
import { ORDER_STATUS, STATUS_FLOW } from "@/lib/constants";
import { isDisposableFilmType, summaryFilmStock, withoutDisposableFilmStock } from "@/lib/disposable-roll";
import { correctFilmStockSpelling } from "@/lib/film-stocks";
import { HOLD_REASON_MAX_LENGTH } from "@/lib/hold-reason";
import { getUrgentAgeDays, isUrgent } from "@/lib/order-urgency";
import { emailTemplateForStatus, getStatusOptionsForOrder, isProcessOnlyOrder, isScansOnlyOrder } from "@/lib/order-service";
import {
  getPartialScanProgress,
  isMixedScanOrder,
  isPartialScanDeliveryComplete,
  type ScanDeliveryBatch,
} from "@/lib/scan-batch";
import { formatScanSizeLabel } from "@/lib/scan-size-display";
import { isBlankRoll } from "@/lib/blank-roll";
import { formatDropoffDate } from "@/lib/dropoff-date";
import { weTransferCopyText } from "@/lib/wetransfer-copy";
import { isValidWetransferLink, ensureHttps } from "@/lib/validation";
import { BlankRollBadge, RollBlankButton, useToggleRollBlank } from "@/components/RollBlankControl";
import type { FilmOrder, FilmProcess, FilmType, OrderStatus, RollDetail } from "@/lib/types";

const FILM_TYPES: FilmType[] = ["35mm", "120", "110"];
const FILM_PROCESSES: FilmProcess[] = ["Color", "Black & White", "Both"];
const SCAN_SIZES = ["Standard", "High-Res", "TIFF", "Process Only", "Scans Only"] as const;

function getStatusDotClass(status: OrderStatus) {
  if (status === ORDER_STATUS.RECEIVED_BY_YOURS) return "bg-[var(--accent-tan)]";
  if (status === ORDER_STATUS.RECEIVED_AT_LAB) return "bg-[var(--accent-purple)]";
  if (status === ORDER_STATUS.READY_FOR_PICKUP) return "bg-amber-500";
  if (status === ORDER_STATUS.ON_HOLD) return "bg-stone-400";
  return "bg-[var(--accent-green)]";
}

function ProcessOnlyBadge() {
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-sky-200 bg-sky-50 px-2 text-xs font-medium text-slate-700">
      Process Only
    </span>
  );
}

function ScansOnlyBadge() {
  return (
    <span className="inline-flex h-5 shrink-0 items-center rounded-full border border-[#C5AED7] bg-[#C5AED7]/40 px-2 text-xs font-medium text-slate-700">
      Scans Only
    </span>
  );
}

type OrderDraft = {
  order_number: string;
  status: OrderStatus;
  dropoff_date: string;
  roll_count: number;
  wetransfer_link: string;
  notes: string;
  roll_details: RollDetail[];
};

interface Props {
  order: FilmOrder;
  onStatusChange: (
    id: string,
    status: string,
    wetransferLink?: string,
    force?: boolean,
    sendEmail?: boolean,
    scanNotes?: string | null,
    holdReason?: string | null,
  ) => Promise<void>;
  onDelete: (id: string) => void;
  onOrderUpdated?: () => void;
  showQuestionsButton?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
}

export default function OrderCard({
  order,
  onStatusChange,
  onDelete,
  onOrderUpdated,
  showQuestionsButton = false,
  selectable = false,
  selected = false,
  onSelectedChange,
}: Props) {
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [showForceDialog, setShowForceDialog] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [wetransferLink, setWetransferLink] = useState("");
  const [scanNotes, setScanNotes] = useState("");
  const [sendScanEmail, setSendScanEmail] = useState(true);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [holdReason, setHoldReason] = useState(order.hold_reason ?? "");
  const [showPartialDialog, setShowPartialDialog] = useState(false);
  const [partialBatch, setPartialBatch] = useState<ScanDeliveryBatch>("Color");
  const [partialLink, setPartialLink] = useState("");
  const [sendPartialEmail, setSendPartialEmail] = useState(true);
  const [isSendingPartial, setIsSendingPartial] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [weTransferCopied, setWeTransferCopied] = useState(false);
  const weTransferCopyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [orderDraft, setOrderDraft] = useState<OrderDraft | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [displayedNotes, setDisplayedNotes] = useState(order.notes ?? "");
  const [notesDraft, setNotesDraft] = useState(order.notes ?? "");
  const [notesSource, setNotesSource] = useState(order.notes);
  if (order.notes !== notesSource) {
    setNotesSource(order.notes);
    setDisplayedNotes(order.notes ?? "");
    setNotesDraft(order.notes ?? "");
  }
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isRetryingEmail, setIsRetryingEmail] = useState(false);
  const { canToggle: canToggleBlank, pendingIndex: blankPendingIndex, toggle: toggleBlank } = useToggleRollBlank(order);

  useEffect(() => {
    return () => {
      if (weTransferCopyTimer.current) clearTimeout(weTransferCopyTimer.current);
    };
  }, []);

  const copyForWeTransfer = async () => {
    const text = weTransferCopyText(order.customer_name, order.order_number);
    if (!text) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error("Couldn't copy that. Try again.");
      return;
    }
    setWeTransferCopied(true);
    if (weTransferCopyTimer.current) clearTimeout(weTransferCopyTimer.current);
    weTransferCopyTimer.current = setTimeout(() => setWeTransferCopied(false), 2000);
  };

  const handleRetryEmail = async () => {
    setIsRetryingEmail(true);
    try {
      const template = emailTemplateForStatus(order, order.status) ?? "film_drop_received";
      const res = await fetch("/api/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: order.id, template }),
      });
      const data = await res.json() as { error?: string; skipped?: boolean };
      if (!res.ok) throw new Error(data.error ?? "Failed to send email");
      toast.success(data.skipped ? "Email already sent" : "Email sent successfully");
      onOrderUpdated?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setIsRetryingEmail(false);
    }
  };

  const getLastUpdated = () => {
    if (order.status_history?.length) {
      return order.status_history[order.status_history.length - 1].changed_at;
    }
    return order.status_updated_at;
  };

  const lastUpdated = getLastUpdated();
  const urgent = isUrgent(order);
  const urgentAgeDays = getUrgentAgeDays(order);
  const processOnlyOrder = isProcessOnlyOrder(order);
  const scansOnlyOrder = isScansOnlyOrder(order);
  const statusOptions = getStatusOptionsForOrder(order);

  const currentIdx = STATUS_FLOW.indexOf(order.status);

  const rollDetails = order.roll_details?.length
    ? order.roll_details
    : order.film_type || order.film_process || order.film_stock || order.prints_4x6
      ? [
          {
            film_type: order.film_type,
            film_process: order.film_process,
            film_stock: order.film_stock,
            prints_4x6: order.prints_4x6,
          },
        ]
      : [];
  const mixedScanOrder = isMixedScanOrder(order);
  const partialProgress = mixedScanOrder ? getPartialScanProgress(order) : [];
  const partialDeliveryComplete = !mixedScanOrder || isPartialScanDeliveryComplete(order);
  const showPartialScanActions =
    mixedScanOrder &&
    order.status === ORDER_STATUS.RECEIVED_AT_LAB &&
    !partialDeliveryComplete;

  const draftServiceOrder = orderDraft ? { ...order, roll_details: orderDraft.roll_details } : order;
  const draftProcessOnly = isProcessOnlyOrder(draftServiceOrder);
  const draftScansOnly = isScansOnlyOrder(draftServiceOrder);
  const draftStatusOptions = getStatusOptionsForOrder(draftServiceOrder);

  const buildOrderDraft = (): OrderDraft => ({
    order_number: order.order_number,
    status: order.status,
    dropoff_date: order.dropoff_date,
    roll_count: order.roll_count,
    wetransfer_link: order.wetransfer_link ?? "",
    notes: displayedNotes,
    roll_details: rollDetails.length
      ? rollDetails
      : [{ film_type: "35mm", film_process: "Color", film_stock: "", prints_4x6: false }],
  });

  const openOrderEditor = () => {
    setOrderDraft(buildOrderDraft());
    setIsEditingOrder(true);
    setIsEditingNotes(false);
  };

  const updateRollDraft = <K extends keyof RollDetail>(
    index: number,
    key: K,
    value: RollDetail[K]
  ) => {
    setOrderDraft((draft) => {
      if (!draft) return draft;
      const roll_details = draft.roll_details.map((roll, rollIndex) => {
        if (rollIndex !== index) return roll;
        const next = { ...roll, [key]: value };
        if (key === "film_type" && isDisposableFilmType(String(value))) {
          return withoutDisposableFilmStock({ ...next, film_stock: "" });
        }
        return next;
      });
      const allowed = getStatusOptionsForOrder({ ...order, roll_details });
      const status = allowed.includes(draft.status) ? draft.status : ORDER_STATUS.RECEIVED_BY_YOURS;
      return { ...draft, roll_details, status };
    });
  };

  const handleSaveOrder = async () => {
    if (!orderDraft) return;
    const roll_details = orderDraft.roll_details.map((roll) => withoutDisposableFilmStock(roll));
    const firstRoll = roll_details[0];

    setIsSavingOrder(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_number: orderDraft.order_number.trim(),
          status: orderDraft.status,
          dropoff_date: orderDraft.dropoff_date,
          roll_count: Number(orderDraft.roll_count) || 1,
          film_type: firstRoll?.film_type,
          film_process: firstRoll?.film_process,
          film_stock: isDisposableFilmType(firstRoll?.film_type) ? null : firstRoll?.film_stock || undefined,
          prints_4x6: Boolean(firstRoll?.prints_4x6),
          roll_details,
          wetransfer_link: draftProcessOnly ? undefined : orderDraft.wetransfer_link.trim() || undefined,
          notes: orderDraft.notes.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(data?.error ?? "Failed to update order");
      }

      toast.success("Order updated");
      setDisplayedNotes(orderDraft.notes.trim());
      setIsEditingOrder(false);
      onOrderUpdated?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update order");
    } finally {
      setIsSavingOrder(false);
    }
  };

  const applyOnHold = () => {
    setStatusMenuOpen(false);
    void doStatusChange(
      ORDER_STATUS.ON_HOLD,
      undefined,
      undefined,
      false,
      undefined,
      holdReason,
    );
  };

  const handleStatusChangeClick = (status: string) => {
    const targetIdx = STATUS_FLOW.indexOf(status as typeof STATUS_FLOW[number]);

    if (status === ORDER_STATUS.ON_HOLD) {
      applyOnHold();
      return;
    }

    // Same status — no-op
    if (order.status === status) return;

    // Backward transition — ask for confirmation
    if (targetIdx < currentIdx) {
      setPendingStatus(status);
      setShowForceDialog(true);
      return;
    }

    if (status === ORDER_STATUS.READY_FOR_PICKUP) {
      doStatusChange(status);
      return;
    }

    // Scans Sent — open dialog for optional WeTransfer link + email toggle
    if (status === ORDER_STATUS.SCANS_SENT) {
      if (mixedScanOrder && !isPartialScanDeliveryComplete(order)) {
        toast.error(
          "Send partial scans for Color and B&W first — use the Send Partial Scans button on this card.",
          { duration: 6000 }
        );
        return;
      }
      setWetransferLink(order.wetransfer_link || "");
      setScanNotes(order.scan_notes ?? "");
      setSendScanEmail(true);
      setPendingStatus(status);
      setShowLinkDialog(true);
      return;
    }

    doStatusChange(status);
  };

  const doStatusChange = async (
    status: string,
    link?: string,
    force?: boolean,
    sendEmail?: boolean,
    customerScanNotes?: string | null,
    nextHoldReason?: string | null,
  ) => {
    setIsUpdating(true);
    try {
      await onStatusChange(order.id, status, link, force, sendEmail, customerScanNotes, nextHoldReason);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSaveLinkAndStatus = async () => {
    const raw = wetransferLink.trim();
    if (raw && !isValidWetransferLink(raw)) { toast.error("Please enter a valid WeTransfer link (wetransfer.com)"); return; }
    if (!mixedScanOrder && !raw) {
      toast.error("Please enter a WeTransfer link");
      return;
    }
    setShowLinkDialog(false);
    await doStatusChange(
      ORDER_STATUS.SCANS_SENT,
      raw ? ensureHttps(raw) : undefined,
      undefined,
      sendScanEmail,
      scanNotes,
    );
  };

  const openPartialDialog = () => {
    const next = partialProgress.find((p) => !p.delivered);
    setPartialBatch(next?.batch ?? "Color");
    setPartialLink("");
    setSendPartialEmail(true);
    setShowPartialDialog(true);
  };

  const handleSendPartialScans = async () => {
    const raw = partialLink.trim();
    if (!raw || !isValidWetransferLink(raw)) {
      toast.error("Please enter a valid WeTransfer link (wetransfer.com)");
      return;
    }
    setIsSendingPartial(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/partial-scans`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch: partialBatch,
          wetransfer_link: ensureHttps(raw),
          send_email: sendPartialEmail,
        }),
      });
      const data = await res.json() as { error?: string; emailError?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to record partial scans");
      toast.success(`${partialBatch} scans marked as sent`);
      if (data.emailError) toast.error(`Email failed: ${data.emailError}`);
      setShowPartialDialog(false);
      onOrderUpdated?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to send partial scans");
    } finally {
      setIsSendingPartial(false);
    }
  };

  const handleSaveNotes = async () => {
    setIsSavingNotes(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: notesDraft.trim() || null }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null) as { error?: string } | null;
        throw new Error(data?.error ?? "Failed to update notes");
      }

      toast.success("Order notes updated");
      setDisplayedNotes(notesDraft.trim());
      setIsEditingNotes(false);
      onOrderUpdated?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update notes");
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleForceConfirm = async () => {
    setShowForceDialog(false);
    if (!pendingStatus) return;
    await doStatusChange(pendingStatus, undefined, true);
    setPendingStatus(null);
  };

  return (
    <Card className={`group border-0 shadow-sm transition-all duration-300 hover:shadow-md ${selected ? "bg-amber-50/40 ring-2 ring-amber-400/50" : "bg-white"}`}>
      <CardContent className="p-5">
        <div className="mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              {selectable ? (
                <Checkbox
                  checked={selected}
                  onCheckedChange={(checked) => onSelectedChange?.(checked === true)}
                  aria-label={`Select order ${order.order_number}`}
                  className="mt-1 border-stone-300 data-[state=checked]:border-amber-600 data-[state=checked]:bg-amber-600"
                />
              ) : null}
            <CopyField
              label="Order #"
              value={order.order_number}
              variant="metadata"
              inlineLabel
              className="min-w-0 flex-1"
              valueClassName="text-xl font-bold tracking-tight text-slate-900"
            />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <StatusBadge status={order.status} />
              {urgent ? (
                <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700">
                  Urgent{urgentAgeDays !== null ? ` • ${urgentAgeDays} days` : ""}
                </span>
              ) : null}
              {order.status === ORDER_STATUS.ON_HOLD && order.hold_reason ? (
                <span className="max-w-[160px] truncate rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                  {order.hold_reason}
                </span>
              ) : null}
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {order.customer_id ? (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <Link
                  href={`/customers/${order.customer_id}`}
                  className="truncate font-medium text-amber-700 hover:text-amber-800 hover:underline"
                  onClick={(e) => e.stopPropagation()}
                >
                  {order.customer_name}
                </Link>
              </div>
            ) : (
              <CopyField
                label="Name"
                value={order.customer_name}
                variant="metadata"
                icon={User}
                valueClassName="font-medium text-slate-800"
              />
            )}
            {order.customer_email ? (
              <CopyField
                label="Email"
                value={order.customer_email}
                variant="metadata"
                icon={Mail}
                valueClassName="text-slate-500"
              />
            ) : null}
          </div>
        </div>

        <div className="space-y-2 mb-4">
          {order.dropoff_date && (
            <div className="text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>{formatDropoffDate(order.dropoff_date)}</span>
              </div>
              <OrderDateNote
                orderDate={order.order_date}
                dropoffDate={order.dropoff_date}
                className="pl-5 text-xs text-slate-400"
              />
            </div>
          )}
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>{order.roll_count} roll{order.roll_count > 1 ? "s" : ""}</span>
            {order.film_type && <span className="text-slate-400">• {order.film_type}</span>}
          </div>
          {mixedScanOrder && order.status === ORDER_STATUS.RECEIVED_AT_LAB && partialProgress.length > 0 ? (
            <div className="rounded-lg border border-purple-100 bg-purple-50/50 px-2.5 py-2 text-xs">
              <p className="mb-1 font-semibold text-purple-900">Partial scans</p>
              <div className="space-y-0.5">
                {partialProgress.map((item) => (
                  <div key={item.batch} className="flex items-center justify-between gap-2 text-slate-700">
                    <span>{item.batch === "Color" ? "Color" : "B&W"}</span>
                    <span className={item.delivered ? "font-medium text-[#5E8068]" : "text-slate-500"}>
                      {item.delivered ? "Sent" : "Waiting"}
                    </span>
                  </div>
                ))}
              </div>
              {showPartialScanActions ? (
                <Button
                  type="button"
                  size="sm"
                  className="mt-1.5 h-7 w-full bg-purple-700 text-xs text-white hover:bg-purple-800"
                  onClick={openPartialDialog}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  Send Partial Scans
                </Button>
              ) : null}
            </div>
          ) : null}
          {(order.film_process || processOnlyOrder || scansOnlyOrder) && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span className="text-slate-400">Process:</span>
              {order.film_process ? <FilmProcessBadge process={order.film_process} /> : null}
              {order.film_process && (processOnlyOrder || scansOnlyOrder) ? (
                <span className="text-slate-300">•</span>
              ) : null}
              {processOnlyOrder ? <ProcessOnlyBadge /> : null}
              {scansOnlyOrder ? <ScansOnlyBadge /> : null}
            </div>
          )}
          {lastUpdated && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Clock className="w-3 h-3 text-slate-400" />
              <span>Updated: {format(new Date(lastUpdated), "MMM d, h:mm a")}</span>
            </div>
          )}
          {order.email_status === "failed" && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
              <p className="text-xs text-red-700">⚠️ Email failed to send</p>
              <button
                onClick={handleRetryEmail}
                disabled={isRetryingEmail}
                className="flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-800 disabled:opacity-50 shrink-0"
              >
                {isRetryingEmail
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <RefreshCw className="w-3 h-3" />}
                Retry
              </button>
            </div>
          )}
          {order.status === ORDER_STATUS.READY_FOR_PICKUP && processOnlyOrder ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5">
              <p className="text-xs text-amber-800">Negatives ready - no scans included</p>
              <button
                onClick={handleRetryEmail}
                disabled={isRetryingEmail}
                className="flex shrink-0 items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-xs font-medium text-amber-700 transition hover:border-amber-500 hover:bg-amber-100 disabled:opacity-50"
              >
                {isRetryingEmail
                  ? <Loader2 className="h-3 w-3 animate-spin" />
                  : <Mail className="h-3 w-3" />}
                Send email
              </button>
            </div>
          ) : null}
          {order.status === ORDER_STATUS.SCANS_SENT && scansOnlyOrder ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#C5AED7] bg-[#C5AED7]/30 px-2 py-1.5">
              <p className="text-xs text-slate-700">Scans ready — already developed</p>
              <button
                onClick={handleRetryEmail}
                disabled={isRetryingEmail}
                className="flex shrink-0 items-center gap-1 rounded border border-[#C5AED7] bg-white px-2 py-0.5 text-xs font-medium text-slate-700 transition hover:bg-[#C5AED7]/40 disabled:opacity-50"
              >
                {isRetryingEmail
                  ? <Loader2 className="h-3 w-3 animate-spin" />
                  : <Mail className="h-3 w-3" />}
                Send email
              </button>
            </div>
          ) : null}
          {order.status === ORDER_STATUS.SCANS_SENT && !processOnlyOrder && (
            mixedScanOrder ? (
              <div className="space-y-2">
                {partialProgress.map((item) =>
                  item.wetransferLink ? (
                    <div key={item.batch} className="flex gap-2">
                      <Button size="sm" variant="outline"
                        className="h-7 min-w-0 flex-1 border-[var(--accent-green)]/40 text-xs text-[#5E8068] hover:bg-[var(--accent-green)]/10"
                        onClick={() => { navigator.clipboard.writeText(item.wetransferLink!); toast.success(`${item.label} link copied!`); }}>
                        <Copy className="w-3 h-3 mr-1 shrink-0" /> {item.label}
                      </Button>
                      <Button size="sm" variant="outline"
                        className="h-7 w-9 shrink-0 px-0 border-[var(--accent-green)]/40 text-[#5E8068] hover:bg-[var(--accent-green)]/10"
                        onClick={() => window.open(item.wetransferLink, "_blank")}>
                        <ExternalLink className="w-3 h-3" />
                      </Button>
                    </div>
                  ) : null
                )}
              </div>
            ) : order.wetransfer_link ? (
              <div className="flex gap-2">
                <Button size="sm" variant="outline"
                  className="h-7 flex-1 border-[var(--accent-green)]/40 text-xs text-[#5E8068] hover:bg-[var(--accent-green)]/10"
                  onClick={() => { navigator.clipboard.writeText(order.wetransfer_link!); toast.success("Link copied!"); }}>
                  <Copy className="w-3 h-3 mr-1" /> Copy link
                </Button>
                <Button size="sm" variant="outline"
                  className="h-7 flex-1 border-[var(--accent-green)]/40 text-xs text-[#5E8068] hover:bg-[var(--accent-green)]/10"
                  onClick={() => window.open(order.wetransfer_link, "_blank")}>
                  <ExternalLink className="w-3 h-3 mr-1" /> Open
                </Button>
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5">
                <p className="text-xs text-amber-800">⚠️ Missing WeTransfer link</p>
              </div>
            )
          )}
          {mixedScanOrder && order.status === ORDER_STATUS.RECEIVED_AT_LAB ? (
            <div className="flex flex-wrap gap-2">
              {partialProgress.filter((p) => p.wetransferLink).map((item) => (
                <Button key={item.batch} size="sm" variant="outline"
                  className="h-7 border-[var(--accent-green)]/40 text-xs text-[#5E8068] hover:bg-[var(--accent-green)]/10"
                  onClick={() => { navigator.clipboard.writeText(item.wetransferLink!); toast.success("Link copied!"); }}>
                  <Copy className="w-3 h-3 mr-1" /> {item.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>

        <div className={`mb-4 ${showQuestionsButton ? "flex gap-2" : ""}`}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={`h-8 justify-center border-[var(--border-soft)] text-xs text-slate-600 hover:border-[var(--accent-purple)]/40 hover:bg-[var(--accent-purple)]/10 hover:text-[#806A91] ${showQuestionsButton ? "flex-1" : "w-full"}`}
            onClick={() => setDetailsOpen(true)}
          >
            <FileText className="mr-1.5 h-3.5 w-3.5" />
            View details
          </Button>
          {showQuestionsButton && (
            <a
              href={`mailto:hello@yoursdurham.com?subject=Order%20%23${order.order_number}`}
              className="flex items-center justify-center h-8 px-3 flex-1 rounded-lg border border-[var(--border-soft)] bg-white text-xs text-slate-600 hover:border-[var(--accent-green)]/40 hover:bg-[var(--accent-green)]/10 hover:text-[#5E8068] transition-colors"
            >
              <Mail className="mr-1.5 h-3.5 w-3.5" />
              Questions?
            </a>
          )}
        </div>

        {order.status_history && order.status_history.length > 0 && (
          <Collapsible open={historyOpen} onOpenChange={setHistoryOpen} className="mb-4">
            <CollapsibleTrigger
              render={<Button variant="ghost" size="sm" className="w-full justify-between text-xs text-slate-600 hover:text-slate-800 hover:bg-slate-50 px-2 py-1" />}
            >
              <span>Status history ({order.status_history.length})</span>
              <ChevronRight className={`w-3 h-3 transition-transform ${historyOpen ? "rotate-90" : ""}`} />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2 space-y-1">
              {[...order.status_history].reverse().map((entry, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs bg-slate-50 rounded px-2 py-1.5">
                  <span className={`w-2 h-2 rounded-full mt-1 flex-shrink-0 ${getStatusDotClass(entry.status)}`} />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-700">{entry.status}</p>
                    <p className="text-slate-500">{format(new Date(entry.changed_at), "MMM d, h:mm a")}</p>
                  </div>
                </div>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}

        <div className="pt-3 border-t border-slate-100 flex gap-2">
          <DropdownMenu
            open={statusMenuOpen}
            onOpenChange={(open) => {
              setStatusMenuOpen(open);
              if (open) setHoldReason(order.hold_reason ?? "");
            }}
          >
            <DropdownMenuTrigger
              render={<Button variant="outline" size="sm" disabled={isUpdating} className="flex-1 min-w-0 justify-between text-slate-600 hover:border-[var(--accent-purple)]/40 hover:bg-[var(--accent-purple)]/10 hover:text-[#806A91]" />}
            >
              {isUpdating
                ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Updating...</>
                : <><span>Update Status</span><ChevronDown className="w-4 h-4 ml-2" /></>
              }
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              {statusOptions.filter((status) => status !== ORDER_STATUS.ON_HOLD).map((status) => {
                const targetIdx = STATUS_FLOW.indexOf(status);
                const isBackward = targetIdx < currentIdx;
                const scansSentBlocked =
                  status === ORDER_STATUS.SCANS_SENT &&
                  mixedScanOrder &&
                  !isPartialScanDeliveryComplete(order);
                return (
                  <DropdownMenuItem
                    key={status}
                    disabled={scansSentBlocked}
                    onClick={() => handleStatusChangeClick(status)}
                    className={order.status === status ? "bg-[var(--accent-tan)]/35 text-slate-800" : ""}
                  >
                    <span className={`w-2 h-2 rounded-full mr-2 ${getStatusDotClass(status)}`} />
                    {status}
                    {scansSentBlocked ? (
                      <span className="ml-auto text-xs text-slate-400">needs both batches</span>
                    ) : null}
                    {isBackward && !scansSentBlocked ? (
                      <span className="ml-auto text-xs text-slate-400">↩ undo</span>
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
              <DropdownMenuSeparator />
              <div className="px-1.5 py-1.5">
                <p className="flex items-center px-1.5 py-1 text-sm text-slate-800">
                  <span className="mr-2 h-2 w-2 rounded-full bg-stone-400" />
                  On Hold
                </p>
                <label
                  htmlFor={`hold-reason-${order.id}`}
                  className="mt-1 block px-1.5 text-[11px] font-medium text-slate-500"
                >
                  Reason (optional)
                </label>
                <Input
                  id={`hold-reason-${order.id}`}
                  value={holdReason}
                  maxLength={HOLD_REASON_MAX_LENGTH}
                  placeholder="lost at lab, waiting on customer"
                  onChange={(event) => setHoldReason(event.target.value)}
                  onPointerDown={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                  onClick={(event) => event.stopPropagation()}
                  className="mt-1 h-8 border-stone-200 text-xs"
                />
                <button
                  type="button"
                  onClick={applyOnHold}
                  className={`mt-2 flex w-full items-center justify-center rounded-md px-1.5 py-1.5 text-sm font-medium hover:bg-accent ${order.status === ORDER_STATUS.ON_HOLD ? "bg-stone-100 text-slate-800" : "text-slate-700"}`}
                >
                  {order.status === ORDER_STATUS.ON_HOLD ? "Update reason" : "Put on hold"}
                </button>
                <p className="mt-1 px-1.5 text-[11px] leading-snug text-slate-400">
                  No customer email. They&apos;ll see that we&apos;re checking on the order.
                </p>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <AlertDialog>
            <AlertDialogTrigger
              render={<Button variant="outline" size="sm" disabled={isUpdating} className="w-10 shrink-0 px-0 text-red-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50" />}
            >
              <Trash2 className="w-4 h-4" />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this order?</AlertDialogTitle>
                <AlertDialogDescription>
                  <div className="space-y-2">
                    <p>Are you sure you want to delete this order?</p>
                    <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1 mt-2">
                      <p><strong>Order:</strong> #{order.order_number}</p>
                      <p><strong>Customer:</strong> {order.customer_name}</p>
                      <p>
                        <strong>Date:</strong> {order.dropoff_date ? formatDropoffDate(order.dropoff_date) : "N/A"}
                        <OrderDateNote orderDate={order.order_date} dropoffDate={order.dropoff_date} className="text-xs font-normal text-slate-500" />
                      </p>
                      <p><strong>Rolls:</strong> {order.roll_count}</p>
                    </div>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => onDelete(order.id)} className="bg-red-600 hover:bg-red-700">
                  Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>

      {/* Full order details */}
      <Dialog
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) {
            setIsEditingOrder(false);
            setOrderDraft(null);
            setIsEditingNotes(false);
            setWeTransferCopied(false);
            if (weTransferCopyTimer.current) clearTimeout(weTransferCopyTimer.current);
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Order #{order.order_number}</DialogTitle>
            <DialogDescription>
              Full drop-off details for {order.customer_name}
            </DialogDescription>
          </DialogHeader>

          {isEditingOrder && orderDraft ? (
            <div className="space-y-5 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Order #</label>
                  <Input
                    value={orderDraft.order_number}
                    onChange={(event) =>
                      setOrderDraft((draft) => draft ? { ...draft, order_number: event.target.value } : draft)
                    }
                    className="border-slate-200"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Status</label>
                  <select
                    value={orderDraft.status}
                    onChange={(event) =>
                      setOrderDraft((draft) => draft ? { ...draft, status: event.target.value as OrderStatus } : draft)
                    }
                    className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-[var(--accent-purple)] focus:ring-2 focus:ring-[var(--accent-purple)]/20"
                  >
                    {draftStatusOptions.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Drop-off Date</label>
                  <Input
                    type="date"
                    value={orderDraft.dropoff_date}
                    onChange={(event) =>
                      setOrderDraft((draft) => draft ? { ...draft, dropoff_date: event.target.value } : draft)
                    }
                    className="border-slate-200"
                  />
                  <OrderDateNote
                    orderDate={order.order_date}
                    dropoffDate={orderDraft.dropoff_date}
                    className="mt-1 text-xs text-slate-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Roll Count</label>
                  <Input
                    type="number"
                    min={1}
                    value={orderDraft.roll_count}
                    onChange={(event) =>
                      setOrderDraft((draft) => draft ? { ...draft, roll_count: Number(event.target.value) } : draft)
                    }
                    className="border-slate-200"
                  />
                </div>
              </div>

              <section>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Film Details
                  </h4>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 border-slate-200 px-2 text-xs"
                    onClick={() =>
                      setOrderDraft((draft) => draft ? {
                        ...draft,
                        roll_count: draft.roll_details.length + 1,
                        roll_details: [
                          ...draft.roll_details,
                          { film_type: "35mm", film_process: "Color", film_stock: "", prints_4x6: false },
                        ],
                      } : draft)
                    }
                  >
                    Add roll
                  </Button>
                </div>

                <div className="space-y-3">
                  {orderDraft.roll_details.map((roll, index) => (
                    <div
                      key={`${order.id}-edit-roll-${index}`}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-slate-800">Roll {index + 1}</p>
                          {isBlankRoll(roll) ? <BlankRollBadge /> : null}
                        </div>
                        {orderDraft.roll_details.length > 1 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-red-500 hover:bg-red-50 hover:text-red-700"
                            onClick={() =>
                              setOrderDraft((draft) => draft ? {
                                ...draft,
                                roll_count: Math.max(1, draft.roll_details.length - 1),
                                roll_details: draft.roll_details.filter((_, rollIndex) => rollIndex !== index),
                              } : draft)
                            }
                          >
                            Remove
                          </Button>
                        ) : null}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs text-slate-500">Film Type</label>
                          <select
                            value={roll.film_type}
                            onChange={(event) => updateRollDraft(index, "film_type", event.target.value as FilmType)}
                            className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-[var(--accent-purple)] focus:ring-2 focus:ring-[var(--accent-purple)]/20"
                          >
                            {FILM_TYPES.map((type) => (
                              <option key={type} value={type}>
                                {type}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-slate-500">Process</label>
                          <select
                            value={roll.film_process}
                            onChange={(event) => updateRollDraft(index, "film_process", event.target.value as FilmProcess)}
                            className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-[var(--accent-purple)] focus:ring-2 focus:ring-[var(--accent-purple)]/20"
                          >
                            {FILM_PROCESSES.map((process) => (
                              <option key={process} value={process}>
                                {process}
                              </option>
                            ))}
                          </select>
                        </div>
                        {isDisposableFilmType(roll.film_type) ? null : (
                        <div>
                          <label className="mb-1 block text-xs text-slate-500">Film Stock</label>
                          <Input
                            value={correctFilmStockSpelling(roll.film_stock ?? "")}
                            onChange={(event) => updateRollDraft(index, "film_stock", event.target.value)}
                            placeholder="Cinestill 800T"
                            className="border-slate-200"
                          />
                        </div>
                        )}
                        <div>
                          <label className="mb-1 block text-xs text-slate-500">Scan Size</label>
                          <select
                            value={roll.scan_size ?? ""}
                            onChange={(event) =>
                              updateRollDraft(
                                index,
                                "scan_size",
                                (event.target.value || undefined) as RollDetail["scan_size"]
                              )
                            }
                            className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus:border-[var(--accent-purple)] focus:ring-2 focus:ring-[var(--accent-purple)]/20"
                          >
                            <option value="">None</option>
                            {SCAN_SIZES.map((size) => (
                              <option key={size} value={size}>
                                {size}
                              </option>
                            ))}
                          </select>
                        </div>
                        <label className="flex items-end gap-2 pb-1 text-sm text-slate-600">
                          <input
                            type="checkbox"
                            checked={Boolean(roll.prints_4x6)}
                            onChange={(event) => updateRollDraft(index, "prints_4x6", event.target.checked)}
                            className="mb-1 h-4 w-4 rounded border-slate-300"
                          />
                          4x6 Prints
                        </label>
                        <label className="flex items-end gap-2 pb-1 text-sm text-slate-600">
                          <input
                            type="checkbox"
                            checked={isBlankRoll(roll)}
                            onChange={(event) =>
                              updateRollDraft(index, "blank", event.target.checked ? true : undefined)
                            }
                            className="mb-1 h-4 w-4 rounded border-slate-300"
                          />
                          Mark roll as blank
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {draftScansOnly ? (
                <div className="rounded-lg border border-[#C5AED7] bg-[#C5AED7]/30 px-3 py-2 text-xs text-slate-700">
                  Scans Only orders skip the lab. Mark them Scans Sent when the download is ready.
                </div>
              ) : null}
              {!draftProcessOnly ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Download Link</label>
                  <Input
                    value={orderDraft.wetransfer_link}
                    onChange={(event) =>
                      setOrderDraft((draft) => draft ? { ...draft, wetransfer_link: event.target.value } : draft)
                    }
                    placeholder="https://wetransfer.com/..."
                    className="border-slate-200"
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Process Only orders do not need a download link. Use Ready for Pickup when negatives are complete.
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Order Notes</label>
                <Textarea
                  value={orderDraft.notes}
                  onChange={(event) =>
                    setOrderDraft((draft) => draft ? { ...draft, notes: event.target.value } : draft)
                  }
                  placeholder="Add any notes about this drop-off..."
                  className="min-h-28 border-slate-200"
                  maxLength={1000}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSavingOrder}
                  onClick={() => {
                    setOrderDraft(null);
                    setIsEditingOrder(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isSavingOrder}
                  className="bg-[var(--accent-purple)] text-white hover:bg-[#9D85AD]"
                  onClick={handleSaveOrder}
                >
                  {isSavingOrder ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Order"
                  )}
                </Button>
              </DialogFooter>
            </div>
          ) : (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 border-[var(--border-soft)] text-xs text-slate-600 hover:border-[var(--accent-purple)]/40 hover:bg-[var(--accent-purple)]/10 hover:text-[#806A91]"
                onClick={() => void copyForWeTransfer()}
              >
                {weTransferCopied ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copy for WeTransfer
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto h-8 border-[var(--border-soft)] text-xs text-slate-600 hover:border-[var(--accent-purple)]/40 hover:bg-[var(--accent-purple)]/10 hover:text-[#806A91]"
                onClick={openOrderEditor}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit order
              </Button>
            </div>
            <section className="grid gap-3 rounded-xl border border-[var(--border-soft)] bg-[var(--card-bg)] p-4 sm:grid-cols-2">
              <div>
                <div className="space-y-2">
                  <CopyField
                    label="Name"
                    value={order.customer_name}
                    variant="metadata"
                    icon={User}
                    valueClassName="font-medium text-slate-800"
                  />
                  {order.customer_email ? (
                    <CopyField
                      label="Email"
                      value={order.customer_email}
                      variant="metadata"
                      icon={Mail}
                      valueClassName="text-slate-500"
                    />
                  ) : null}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Status</p>
                <div className="mt-1">
                  <StatusBadge status={order.status} />
                </div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Dropped off</p>
                <p className="font-medium text-slate-800">
                  {order.dropoff_date ? formatDropoffDate(order.dropoff_date) : "N/A"}
                </p>
                <OrderDateNote orderDate={order.order_date} dropoffDate={order.dropoff_date} className="text-xs text-slate-400" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Roll count</p>
                <p className="font-medium text-slate-800">
                  {order.roll_count} roll{order.roll_count > 1 ? "s" : ""}
                </p>
              </div>
            </section>

            {rollDetails.length > 0 ? (
              <section>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Film Details
                </h4>
                <div className="space-y-2">
                  {rollDetails.map((roll, index) => {
                    const scanLabel = formatScanSizeLabel(roll.scan_size);
                    return (
                      <div
                        key={`${order.id}-detail-roll-${index}`}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-slate-800">Roll {index + 1}</p>
                            {isBlankRoll(roll) ? <BlankRollBadge /> : null}
                          </div>
                          {canToggleBlank ? (
                            <RollBlankButton
                              blank={isBlankRoll(roll)}
                              pending={blankPendingIndex === index}
                              onClick={() => void toggleBlank(index)}
                            />
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {roll.film_type ? (
                            <span className="rounded-full bg-[var(--accent-tan)] px-2 py-0.5 text-xs font-medium text-[#A77B43]">
                              {roll.film_type}
                            </span>
                          ) : null}
                          {roll.film_process ? (
                            <FilmProcessBadge
                              process={roll.film_process}
                              className="rounded-full bg-[var(--accent-purple)] px-2 py-0.5 text-xs font-medium text-white"
                            />
                          ) : null}
                          {summaryFilmStock(roll) ? (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-700">
                              {correctFilmStockSpelling(summaryFilmStock(roll) ?? "")}
                            </span>
                          ) : null}
                          {scanLabel ? (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {scanLabel}
                            </span>
                          ) : null}
                          {roll.prints_4x6 ? (
                            <span className="rounded-full bg-[var(--accent-green)] px-2 py-0.5 text-xs font-medium text-white">
                              4x6 Prints
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}

            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Order Notes
                </h4>
                {!isEditingNotes ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 border-[var(--border-soft)] px-2 text-xs text-slate-600 hover:border-[var(--accent-purple)]/40 hover:bg-[var(--accent-purple)]/10 hover:text-[#806A91]"
                    onClick={() => {
                      setNotesDraft(displayedNotes);
                      setIsEditingNotes(true);
                    }}
                  >
                    {displayedNotes ? "Edit" : "Add note"}
                  </Button>
                ) : null}
              </div>

              {isEditingNotes ? (
                <div className="space-y-2">
                  <Textarea
                    value={notesDraft}
                    onChange={(event) => setNotesDraft(event.target.value)}
                    placeholder="Add any notes about this drop-off..."
                    className="min-h-28 border-slate-200"
                    maxLength={1000}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-400">{notesDraft.length}/1000</span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isSavingNotes}
                        onClick={() => {
                          setNotesDraft(displayedNotes);
                          setIsEditingNotes(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isSavingNotes}
                        className="bg-[var(--accent-purple)] text-white hover:bg-[#9D85AD]"
                        onClick={handleSaveNotes}
                      >
                        {isSavingNotes ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          "Save notes"
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 italic text-slate-700">
                  {displayedNotes || "No order notes yet."}
                </p>
              )}
            </section>

            {order.customer_notes ? (
              <section className="space-y-3">
                <div>
                  <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Customer Notes
                  </h4>
                  <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 italic text-slate-700">
                    {order.customer_notes}
                  </p>
                </div>
              </section>
            ) : null}

            <section className="grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Last updated</p>
                <p className="text-slate-700">
                  {lastUpdated ? format(new Date(lastUpdated), "MMM d, yyyy h:mm a") : "N/A"}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Email status</p>
                <p className="text-slate-700">{order.email_status ?? "N/A"}</p>
              </div>
              {order.wetransfer_link && !processOnlyOrder ? (
                <div className="sm:col-span-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">WeTransfer Link</p>
                  <a
                    href={order.wetransfer_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-[#806A91] underline underline-offset-2 hover:no-underline"
                  >
                    {order.wetransfer_link}
                  </a>
                </div>
              ) : null}
            </section>

            {order.status_history?.length ? (
              <section>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Status History
                </h4>
                <div className="space-y-2">
                  {[...order.status_history].reverse().map((entry, index) => (
                    <div
                      key={`${order.id}-detail-history-${index}`}
                      className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getStatusDotClass(entry.status)}`} />
                      <div>
                        <p className="font-medium text-slate-700">{entry.status}</p>
                        <p className="text-xs text-slate-500">
                          {format(new Date(entry.changed_at), "MMM d, yyyy h:mm a")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Partial scans dialog */}
      <Dialog open={showPartialDialog} onOpenChange={setShowPartialDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Partial Scans</DialogTitle>
            <DialogDescription>
              Record one batch without changing the order status. The order stays at Received at Lab until all batches are sent.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Which batch are you sending?</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                {(["Color", "Black & White"] as const).map((batch) => {
                  const delivered = partialProgress.find((p) => p.batch === batch)?.delivered;
                  const selected = partialBatch === batch;
                  return (
                    <Button
                      key={batch}
                      type="button"
                      variant="outline"
                      disabled={delivered}
                      className={`h-10 flex-1 justify-center ${
                        selected && !delivered
                          ? "border-purple-600 bg-purple-50 text-purple-900"
                          : ""
                      }`}
                      onClick={() => setPartialBatch(batch)}
                    >
                      {batch}
                      {delivered ? " ✓" : ""}
                    </Button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="partial-wetransfer">WeTransfer Link</Label>
              <Input id="partial-wetransfer" value={partialLink}
                onChange={(e) => setPartialLink(e.target.value)}
                placeholder="https://wetransfer.com/..." />
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <Checkbox id="partial-email" checked={sendPartialEmail} onCheckedChange={(v) => setSendPartialEmail(!!v)} />
              <label htmlFor="partial-email" className="text-sm font-medium text-slate-700 cursor-pointer">
                Send partial delivery email to customer
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPartialDialog(false)}>Cancel</Button>
            <Button onClick={handleSendPartialScans} disabled={isSendingPartial}>
              {isSendingPartial ? <Loader2 className="h-4 w-4 animate-spin" /> : "Record & send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Scans Sent dialog */}
      <Dialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark as Scans Sent</DialogTitle>
            <DialogDescription>
              {mixedScanOrder
                ? "Both batches are recorded. Confirm completion — batch links are kept on the order."
                : "Add a WeTransfer link for the customer"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="wetransfer">
                WeTransfer Link{" "}
                <span className="text-slate-400 font-normal">
                  {mixedScanOrder ? "(optional — batch links already saved)" : "(required)"}
                </span>
              </Label>
              <Input id="wetransfer" value={wetransferLink}
                onChange={(e) => setWetransferLink(e.target.value)}
                placeholder="https://wetransfer.com/..." />
              <p className="text-xs text-slate-500">Must be from wetransfer.com if provided</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="scan-notes">Notes for Customer (optional)</Label>
              <Textarea
                id="scan-notes"
                value={scanNotes}
                onChange={(e) => setScanNotes(e.target.value)}
                placeholder="Anything the customer should know about their scans..."
                className="border-slate-200 resize-none min-h-[80px]"
                rows={3}
              />
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <Checkbox id="scan-email" checked={sendScanEmail} onCheckedChange={(v) => setSendScanEmail(!!v)} />
              <div>
                <label htmlFor="scan-email" className="text-sm font-medium text-slate-700 cursor-pointer">
                  Send confirmation email
                </label>
                <p className="text-xs text-slate-500">
                  {sendScanEmail ? "Customer will be notified that scans are ready" : "No email will be sent"}
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowLinkDialog(false)}>Cancel</Button>
            <Button onClick={handleSaveLinkAndStatus}>Update Status</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Backward transition confirmation */}
      <AlertDialog open={showForceDialog} onOpenChange={setShowForceDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move order backward?</AlertDialogTitle>
            <AlertDialogDescription>
              You&apos;re moving this order from <strong>{order.status}</strong> back to <strong>{pendingStatus}</strong>.
              This will still send a status email if configured. Are you sure?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingStatus(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleForceConfirm} className="bg-amber-600 hover:bg-amber-700">
              Yes, move back
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
