"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, Plus, Ticket } from "lucide-react";
import { toast } from "sonner";
import InternalHeader from "@/components/InternalHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateOnly, todayDateOnly } from "@/lib/dropoff-date";
import {
  codesEmailSentLabel,
  formatCodesEmailSentOn,
  SUBSCRIBER_CODES_SUBJECT,
} from "@/lib/subscriber-codes-email-label";
import {
  BILLING_FREQUENCIES,
  FREQUENCY_LABELS,
  PERK_CODES,
  PERK_LABELS,
  PLAN_LABELS,
  STATUS_LABELS,
  SUBSCRIPTION_PLANS,
  SUBSCRIBER_STATUSES,
  activeFrequencyCounts,
  activePlanCounts,
  describeActiveSubscribers,
  describeOrderPlacement,
  describeShipment,
  filmsSentTally,
  frequencyLabel,
  nextOrderExpectedLabel,
  perkHistory,
  rollsLabel,
  shipmentsForOrder,
  shipmentsWithoutListedOrder,
  sortOrdersNewestFirst,
  sortShipmentItems,
  timesUsedLabel,
  freePrintsThisMonth,
  type BillingFrequency,
  type FilmSubscriber,
  type PerkCode,
  type SubscriberOrder,
  type SubscriberPerkUse,
  type SubscriberShipment,
  type SubscriberStatus,
  type SubscriptionPlan,
} from "@/lib/film-subscribers";

const fieldClass = "h-9 border-stone-200 bg-white text-sm";
const labelClass = "text-xs font-medium text-slate-600";
const selectClass = "h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-sm text-slate-800 outline-none focus-visible:border-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500/20";

type FrequencyFilter = "all" | BillingFrequency;

type SubscriberFormValues = {
  name: string;
  email: string;
  plan: SubscriptionPlan | "";
  frequency: BillingFrequency;
  status: SubscriberStatus;
  start_date: string;
  squarespace_order_number: string;
  notes: string;
};

type PerkFormValues = {
  perk_code: PerkCode | "";
  used_on: string;
  order_number: string;
  notes: string;
};

type OrderFormValues = {
  placed_on: string;
  amount: string;
  reference: string;
  notes: string;
};

type FilmLineForm = {
  key: string;
  film_name: string;
  format: string;
  quantity: string;
};

type ShipmentFormValues = {
  shipped_on: string;
  tracking_number: string;
  notes: string;
  order_id: string;
  items: FilmLineForm[];
};

type ConfirmDelete =
  | { kind: "perk"; subscriberId: string; perkId: string; title: string; body: string }
  | { kind: "order"; subscriberId: string; orderId: string; title: string; body: string }
  | { kind: "shipment"; subscriberId: string; shipmentId: string; title: string; body: string };

type CodesEmailDialog = {
  subscriber: FilmSubscriber;
  html: string | null;
  loading: boolean;
  error: string | null;
};

const FREQUENCY_FILTERS: Array<{ value: FrequencyFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Every 3 months" },
];

function blankSubscriberForm(): SubscriberFormValues {
  return {
    name: "",
    email: "",
    plan: "",
    frequency: "monthly",
    status: "active",
    start_date: todayDateOnly(),
    squarespace_order_number: "",
    notes: "",
  };
}

function subscriberToForm(subscriber: FilmSubscriber): SubscriberFormValues {
  return {
    name: subscriber.name,
    email: subscriber.email,
    plan: subscriber.plan,
    frequency: subscriber.frequency,
    status: subscriber.status,
    start_date: subscriber.start_date,
    squarespace_order_number: subscriber.squarespace_order_number ?? "",
    notes: subscriber.notes ?? "",
  };
}

function blankPerkForm(): PerkFormValues {
  return {
    perk_code: "",
    used_on: todayDateOnly(),
    order_number: "",
    notes: "",
  };
}

function blankOrderForm(): OrderFormValues {
  return {
    placed_on: todayDateOnly(),
    amount: "",
    reference: "",
    notes: "",
  };
}

function orderToForm(order: SubscriberOrder): OrderFormValues {
  return {
    placed_on: order.placed_on,
    amount: order.amount ?? "",
    reference: order.reference ?? "",
    notes: order.notes ?? "",
  };
}

function blankFilmLine(key = "film-line-1"): FilmLineForm {
  return { key, film_name: "", format: "", quantity: "1" };
}

function blankShipmentForm(): ShipmentFormValues {
  return {
    shipped_on: todayDateOnly(),
    tracking_number: "",
    notes: "",
    order_id: "",
    items: [blankFilmLine()],
  };
}

function shipmentToForm(shipment: SubscriberShipment): ShipmentFormValues {
  const items = sortShipmentItems(shipment.items);
  return {
    shipped_on: shipment.shipped_on,
    tracking_number: shipment.tracking_number ?? "",
    notes: shipment.notes ?? "",
    order_id: shipment.order_id ?? "",
    items: items.length > 0
      ? items.map((item) => ({
        key: item.id,
        film_name: item.film_name,
        format: item.format ?? "",
        quantity: String(item.quantity),
      }))
      : [blankFilmLine()],
  };
}

async function sendJson(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const payload = await response.json() as { error?: string };
      if (payload.error) message = payload.error;
    } catch {
      // The status is enough when the body is not JSON.
    }
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function savedMessage(subscriber: FilmSubscriber) {
  return subscriber.customer_id
    ? `Saved ${subscriber.name}. Linked to their customer profile.`
    : `Saved ${subscriber.name}. No customer profile uses this email yet.`;
}

function dateLabel(value: string) {
  return formatDateOnly(value) ?? value;
}

function subscriberPayload(values: SubscriberFormValues) {
  return {
    name: values.name,
    email: values.email,
    plan: values.plan,
    frequency: values.frequency,
    status: values.status,
    start_date: values.start_date,
    squarespace_order_number: values.squarespace_order_number,
    notes: values.notes,
  };
}

export default function SubscribersScreen({
  initialSubscribers,
  codesEmailHtml,
  layoutPreview = false,
}: {
  initialSubscribers?: FilmSubscriber[];
  codesEmailHtml?: Record<string, string>;
  layoutPreview?: boolean;
} = {}) {
  const preview = initialSubscribers !== undefined;
  const queryClient = useQueryClient();
  const [frequencyFilter, setFrequencyFilter] = useState<FrequencyFilter>("all");
  const [subscriberDialog, setSubscriberDialog] = useState<"add" | string | null>(null);
  const [subscriberForm, setSubscriberForm] = useState<SubscriberFormValues>(blankSubscriberForm);
  const [perkSubscriberId, setPerkSubscriberId] = useState<string | null>(null);
  const [perkForm, setPerkForm] = useState<PerkFormValues>(blankPerkForm);
  const [orderDialog, setOrderDialog] = useState<{ subscriberId: string; orderId?: string } | null>(null);
  const [orderForm, setOrderForm] = useState<OrderFormValues>(blankOrderForm);
  const [shipmentDialog, setShipmentDialog] = useState<{ subscriberId: string; shipmentId?: string } | null>(null);
  const [shipmentForm, setShipmentForm] = useState<ShipmentFormValues>(blankShipmentForm);
  const [confirm, setConfirm] = useState<ConfirmDelete | null>(null);
  const [codesEmail, setCodesEmail] = useState<CodesEmailDialog | null>(null);

  const subscribersQuery = useQuery<FilmSubscriber[]>({
    queryKey: ["filmSubscribers"],
    queryFn: async () => {
      const subscribers = await sendJson("/api/subscribers", "GET");
      return subscribers as FilmSubscriber[];
    },
    enabled: !preview,
    ...(preview ? { initialData: initialSubscribers } : {}),
  });

  const subscribers = subscribersQuery.data ?? [];
  const planCounts = activePlanCounts(subscribers);
  const frequencyCounts = activeFrequencyCounts(subscribers);
  const activeTotal = planCounts["35mm"] + planCounts["120"] + planCounts.polaroid;
  const visibleSubscribers = frequencyFilter === "all"
    ? subscribers
    : subscribers.filter((subscriber) => subscriber.frequency === frequencyFilter);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["filmSubscribers"] });
  };

  const saveSubscriber = useMutation({
    mutationFn: async (input: { id?: string; values: SubscriberFormValues }) => {
      const url = input.id ? `/api/subscribers/${input.id}` : "/api/subscribers";
      const method = input.id ? "PATCH" : "POST";
      return sendJson(url, method, subscriberPayload(input.values)) as Promise<FilmSubscriber>;
    },
    onSuccess: (subscriber) => {
      toast.success(savedMessage(subscriber));
      setSubscriberDialog(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const logPerk = useMutation({
    mutationFn: async (input: { id: string; values: PerkFormValues }) => {
      return sendJson(`/api/subscribers/${input.id}/perks`, "POST", {
        perk_code: input.values.perk_code,
        used_on: input.values.used_on,
        order_number: input.values.order_number,
        notes: input.values.notes,
      }) as Promise<FilmSubscriber>;
    },
    onSuccess: () => {
      toast.success("Perk logged.");
      setPerkSubscriberId(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removePerk = useMutation({
    mutationFn: async (input: { subscriberId: string; perkId: string }) => {
      await sendJson(`/api/subscribers/${input.subscriberId}/perks/${input.perkId}`, "DELETE");
    },
    onSuccess: () => {
      toast.success("Perk log removed.");
      setConfirm(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const saveOrder = useMutation({
    mutationFn: async (input: { subscriberId: string; orderId?: string; values: OrderFormValues }) => {
      const url = input.orderId
        ? `/api/subscribers/${input.subscriberId}/orders/${input.orderId}`
        : `/api/subscribers/${input.subscriberId}/orders`;
      return sendJson(url, input.orderId ? "PATCH" : "POST", {
        placed_on: input.values.placed_on,
        amount: input.values.amount,
        reference: input.values.reference,
        notes: input.values.notes,
      });
    },
    onSuccess: (_data, input) => {
      toast.success(input.orderId ? "Order updated." : "Order added.");
      setOrderDialog(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removeOrder = useMutation({
    mutationFn: async (input: { subscriberId: string; orderId: string }) => {
      await sendJson(`/api/subscribers/${input.subscriberId}/orders/${input.orderId}`, "DELETE");
    },
    onSuccess: () => {
      toast.success("Order removed. Any film sent with it stays on the subscriber.");
      setConfirm(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const saveShipment = useMutation({
    mutationFn: async (input: { subscriberId: string; shipmentId?: string; values: ShipmentFormValues }) => {
      const url = input.shipmentId
        ? `/api/subscribers/${input.subscriberId}/shipments/${input.shipmentId}`
        : `/api/subscribers/${input.subscriberId}/shipments`;
      return sendJson(url, input.shipmentId ? "PATCH" : "POST", {
        shipped_on: input.values.shipped_on,
        tracking_number: input.values.tracking_number,
        notes: input.values.notes,
        order_id: input.values.order_id,
        items: input.values.items.map((item) => ({
          film_name: item.film_name,
          format: item.format,
          quantity: item.quantity,
        })),
      });
    },
    onSuccess: (_data, input) => {
      toast.success(input.shipmentId ? "Shipment updated." : "Shipment added.");
      setShipmentDialog(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removeShipment = useMutation({
    mutationFn: async (input: { subscriberId: string; shipmentId: string }) => {
      await sendJson(`/api/subscribers/${input.subscriberId}/shipments/${input.shipmentId}`, "DELETE");
    },
    onSuccess: () => {
      toast.success("Shipment removed.");
      setConfirm(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const orderSubscriber = subscribers.find((subscriber) => subscriber.id === orderDialog?.subscriberId);
  const shipmentSubscriber = subscribers.find((subscriber) => subscriber.id === shipmentDialog?.subscriberId);
  const perkSubscriber = subscribers.find((subscriber) => subscriber.id === perkSubscriberId);
  const editingSubscriber = typeof subscriberDialog === "string"
    ? subscribers.find((subscriber) => subscriber.id === subscriberDialog)
    : null;
  const removing = removePerk.isPending || removeOrder.isPending || removeShipment.isPending;

  const sendCodesEmail = useMutation({
    mutationFn: async (subscriber: FilmSubscriber) => {
      if (preview) throw new Error("This sample page does not send email.");
      return sendJson(`/api/subscribers/${subscriber.id}/codes-email`, "POST") as Promise<{ sent_at?: string; warning?: string }>;
    },
    onSuccess: (result) => {
      if (result.warning) toast.error(result.warning);
      else toast.success("Codes email sent.");
      setCodesEmail(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function openCodesEmail(subscriber: FilmSubscriber) {
    const ready = codesEmailHtml?.[subscriber.id];
    setCodesEmail({
      subscriber,
      html: ready ?? null,
      loading: !ready,
      error: null,
    });
    if (ready) return;
    void sendJson(`/api/subscribers/${subscriber.id}/codes-email`, "GET")
      .then((payload) => {
        const html = (payload as { html?: string }).html ?? null;
        setCodesEmail((current) => {
          if (!current || current.subscriber.id !== subscriber.id) return current;
          return {
            ...current,
            html,
            loading: false,
            error: html ? null : "The preview could not be prepared.",
          };
        });
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "The preview could not be prepared.";
        setCodesEmail((current) => {
          if (!current || current.subscriber.id !== subscriber.id) return current;
          return { ...current, loading: false, error: message };
        });
      });
  }

  function openAddSubscriber() {
    setSubscriberForm(blankSubscriberForm());
    setSubscriberDialog("add");
  }

  function openEditSubscriber(subscriber: FilmSubscriber) {
    setSubscriberForm(subscriberToForm(subscriber));
    setSubscriberDialog(subscriber.id);
  }

  function openPerk(subscriber: FilmSubscriber) {
    setPerkForm(blankPerkForm());
    setPerkSubscriberId(subscriber.id);
  }

  function openAddOrder(subscriberId: string) {
    setOrderForm(blankOrderForm());
    setOrderDialog({ subscriberId });
  }

  function openEditOrder(subscriberId: string, order: SubscriberOrder) {
    setOrderForm(orderToForm(order));
    setOrderDialog({ subscriberId, orderId: order.id });
  }

  function openAddShipment(subscriberId: string, orderId = "") {
    setShipmentForm({ ...blankShipmentForm(), order_id: orderId });
    setShipmentDialog({ subscriberId });
  }

  function openEditShipment(subscriberId: string, shipment: SubscriberShipment) {
    setShipmentForm(shipmentToForm(shipment));
    setShipmentDialog({ subscriberId, shipmentId: shipment.id });
  }

  function askRemove(next: ConfirmDelete) {
    setConfirm(next);
  }

  function runConfirm() {
    if (!confirm) return;
    if (confirm.kind === "perk") removePerk.mutate(confirm);
    if (confirm.kind === "order") removeOrder.mutate(confirm);
    if (confirm.kind === "shipment") removeShipment.mutate(confirm);
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-stone-50 via-orange-50/30 to-amber-50/20">
      <InternalHeader title="Subscribers" subtitle={`${activeTotal} active`} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <p className="text-base leading-relaxed text-slate-700">
            {describeActiveSubscribers(planCounts, frequencyCounts)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SUBSCRIPTION_PLANS.map((plan) => (
              <Stat key={plan} label={PLAN_LABELS[plan]} value={String(planCounts[plan])} hint="active" />
            ))}
            {BILLING_FREQUENCIES.map((frequency) => (
              <Stat
                key={frequency}
                label={FREQUENCY_LABELS[frequency]}
                value={String(frequencyCounts[frequency])}
                hint="active"
              />
            ))}
          </div>
        </section>

        <p className="text-sm leading-relaxed text-slate-600">
          A film subscription at Yours, includes one free set of 4x6” prints with developing each month, 20% off developing, and 40% off prints with code SUB40PRINTS at{" "}
          <a
            href="https://prints.yoursdurham.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-slate-300 underline-offset-2"
          >
            prints.yoursdurham.com
          </a>
          . Log a perk when you use the code at checkout. The codes are SUBFREEPRINTS, SUBDEV20, and SUB40PRINTS.
        </p>
        <p className="text-sm leading-relaxed text-slate-600">
          <Link
            href={layoutPreview ? "/subscribers/codes-email?preview=1" : "/subscribers/codes-email"}
            className="font-medium text-amber-800 underline decoration-amber-300 underline-offset-2"
          >
            Preview the codes email
          </Link>
          {" "}before sending it. Each subscriber has a button, and you confirm before it goes out.
        </p>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Billing frequency">
            {FREQUENCY_FILTERS.map((filter) => {
              const selected = frequencyFilter === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFrequencyFilter(filter.value)}
                  className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${selected ? "border-amber-500 bg-amber-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
          <Button type="button" onClick={openAddSubscriber} className="bg-amber-600 text-white hover:bg-amber-700">
            <Plus className="mr-2 h-4 w-4" />
            Add a subscriber
          </Button>
        </div>

        {subscribersQuery.isLoading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
          </div>
        ) : subscribersQuery.isError ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-950" role="alert">
            {subscribersQuery.error instanceof Error
              ? subscribersQuery.error.message
              : "The subscriber list could not be loaded."}
          </p>
        ) : subscribers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-sm leading-relaxed text-slate-600">
            No subscribers yet. Add the people who have a film subscription at Yours,.
          </p>
        ) : visibleSubscribers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-sm leading-relaxed text-slate-600">
            No subscribers on that billing schedule.
          </p>
        ) : (
          <ul className="space-y-5">
            {visibleSubscribers.map((subscriber) => (
              <li key={subscriber.id}>
                <SubscriberCard
                  subscriber={subscriber}
                  onEdit={() => openEditSubscriber(subscriber)}
                  onLogPerk={() => openPerk(subscriber)}
                  onAddOrder={() => openAddOrder(subscriber.id)}
                  onEditOrder={(order) => openEditOrder(subscriber.id, order)}
                  onDeleteOrder={(order) => askRemove({
                    kind: "order",
                    subscriberId: subscriber.id,
                    orderId: order.id,
                    title: "Remove this order?",
                    body: "The films sent with it stay on the subscriber. They just won’t be tied to this order.",
                  })}
                  onAddShipment={(orderId) => openAddShipment(subscriber.id, orderId)}
                  onEditShipment={(shipment) => openEditShipment(subscriber.id, shipment)}
                  onDeleteShipment={(shipment) => askRemove({
                    kind: "shipment",
                    subscriberId: subscriber.id,
                    shipmentId: shipment.id,
                    title: "Remove this shipment?",
                    body: "This takes that film off the subscriber’s log, including the tally of films sent so far.",
                  })}
                  onDeletePerk={(perk) => askRemove({
                    kind: "perk",
                    subscriberId: subscriber.id,
                    perkId: perk.id,
                    title: "Remove this perk log?",
                    body: `${PERK_LABELS[perk.perk_code].title} on ${dateLabel(perk.used_on)} will come off ${subscriber.name}’s record.`,
                  })}
                  onSendCodes={() => openCodesEmail(subscriber)}
                />
              </li>
            ))}
          </ul>
        )}
      </main>

      <Dialog open={subscriberDialog !== null} onOpenChange={(open) => { if (!open) setSubscriberDialog(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-slate-800">
              {subscriberDialog === "add" ? "Add a subscriber" : `Edit ${editingSubscriber?.name ?? "subscriber"}`}
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4 pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              saveSubscriber.mutate({
                id: subscriberDialog === "add" ? undefined : subscriberDialog ?? undefined,
                values: subscriberForm,
              });
            }}
          >
            <SubscriberFields values={subscriberForm} onChange={setSubscriberForm} idPrefix="subscriber-form" />
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setSubscriberDialog(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saveSubscriber.isPending}
                className="flex-1 bg-amber-600 text-white hover:bg-amber-700"
              >
                {saveSubscriber.isPending ? "Saving..." : subscriberDialog === "add" ? "Save subscriber" : "Save changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={perkSubscriberId !== null} onOpenChange={(open) => { if (!open) setPerkSubscriberId(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-slate-800">
              Log a perk{perkSubscriber ? ` for ${perkSubscriber.name}` : ""}
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4 pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!perkSubscriberId) return;
              logPerk.mutate({ id: perkSubscriberId, values: perkForm });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Perk" htmlFor="perk-code">
                <select
                  id="perk-code"
                  required
                  value={perkForm.perk_code}
                  onChange={(event) => setPerkForm({ ...perkForm, perk_code: event.target.value as PerkCode | "" })}
                  className={selectClass}
                >
                  <option value="">Choose a perk</option>
                  {PERK_CODES.map((code) => (
                    <option key={code} value={code}>{PERK_LABELS[code].title} ({PERK_LABELS[code].checkoutCode})</option>
                  ))}
                </select>
              </Field>
              <Field label="Day it was used" htmlFor="perk-date">
                <Input
                  id="perk-date"
                  type="date"
                  required
                  value={perkForm.used_on}
                  onChange={(event) => setPerkForm({ ...perkForm, used_on: event.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Order number" htmlFor="perk-order" hint="Optional. A film order with this number is linked when we have one.">
                <Input
                  id="perk-order"
                  value={perkForm.order_number}
                  onChange={(event) => setPerkForm({ ...perkForm, order_number: event.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Note" htmlFor="perk-note" hint="Optional.">
                <Input
                  id="perk-note"
                  value={perkForm.notes}
                  onChange={(event) => setPerkForm({ ...perkForm, notes: event.target.value })}
                  className={fieldClass}
                />
              </Field>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setPerkSubscriberId(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={logPerk.isPending} className="flex-1 bg-amber-600 text-white hover:bg-amber-700">
                {logPerk.isPending ? "Saving..." : "Log perk"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={orderDialog !== null} onOpenChange={(open) => { if (!open) setOrderDialog(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-slate-800">
              {orderDialog?.orderId ? "Edit order" : "Add an order"}
              {orderSubscriber ? ` for ${orderSubscriber.name}` : ""}
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4 pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!orderDialog) return;
              saveOrder.mutate({
                subscriberId: orderDialog.subscriberId,
                orderId: orderDialog.orderId,
                values: orderForm,
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Day it was placed" htmlFor="order-date">
                <Input
                  id="order-date"
                  type="date"
                  required
                  value={orderForm.placed_on}
                  onChange={(event) => setOrderForm({ ...orderForm, placed_on: event.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Amount" htmlFor="order-amount" hint="Optional.">
                <Input
                  id="order-amount"
                  inputMode="decimal"
                  value={orderForm.amount}
                  onChange={(event) => setOrderForm({ ...orderForm, amount: event.target.value })}
                  placeholder="36.00"
                  className={fieldClass}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Reference" htmlFor="order-reference" hint="Optional. A Square invoice, series number, or Squarespace order number.">
                  <Input
                    id="order-reference"
                    value={orderForm.reference}
                    onChange={(event) => setOrderForm({ ...orderForm, reference: event.target.value })}
                    className={fieldClass}
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Notes" htmlFor="order-notes" hint="Optional.">
                  <Textarea
                    id="order-notes"
                    value={orderForm.notes}
                    onChange={(event) => setOrderForm({ ...orderForm, notes: event.target.value })}
                    className="border-stone-200 bg-white text-sm"
                  />
                </Field>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setOrderDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveOrder.isPending} className="flex-1 bg-amber-600 text-white hover:bg-amber-700">
                {saveOrder.isPending ? "Saving..." : orderDialog?.orderId ? "Save changes" : "Save order"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={shipmentDialog !== null} onOpenChange={(open) => { if (!open) setShipmentDialog(null); }}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-slate-800">
              {shipmentDialog?.shipmentId ? "Edit shipment" : "Add a shipment"}
              {shipmentSubscriber ? ` for ${shipmentSubscriber.name}` : ""}
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4 pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!shipmentDialog) return;
              saveShipment.mutate({
                subscriberId: shipmentDialog.subscriberId,
                shipmentId: shipmentDialog.shipmentId,
                values: shipmentForm,
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Day it went out" htmlFor="shipment-date">
                <Input
                  id="shipment-date"
                  type="date"
                  required
                  value={shipmentForm.shipped_on}
                  onChange={(event) => setShipmentForm({ ...shipmentForm, shipped_on: event.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Tracking number" htmlFor="shipment-tracking" hint="Optional.">
                <Input
                  id="shipment-tracking"
                  value={shipmentForm.tracking_number}
                  onChange={(event) => setShipmentForm({ ...shipmentForm, tracking_number: event.target.value })}
                  className={fieldClass}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Tied to an order" htmlFor="shipment-order" hint="Optional. The films show up under that order.">
                  <select
                    id="shipment-order"
                    value={shipmentForm.order_id}
                    onChange={(event) => setShipmentForm({ ...shipmentForm, order_id: event.target.value })}
                    className={selectClass}
                  >
                    <option value="">Not tied to an order</option>
                    {sortOrdersNewestFirst(shipmentSubscriber?.orders ?? []).map((order) => (
                      <option key={order.id} value={order.id}>{describeOrderPlacement(order)}</option>
                    ))}
                  </select>
                </Field>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600">Films in this shipment</p>
              {shipmentForm.items.map((line, index) => (
                <div key={line.key} className="grid gap-3 rounded-lg border border-stone-100 bg-stone-50 p-3 sm:grid-cols-[1fr_8rem_5rem_auto] sm:items-end">
                  <Field label="Film" htmlFor={`film-name-${line.key}`}>
                    <Input
                      id={`film-name-${line.key}`}
                      required
                      value={line.film_name}
                      onChange={(event) => updateFilmLine(setShipmentForm, line.key, { film_name: event.target.value })}
                      placeholder="Kodak Gold 200"
                      className={fieldClass}
                    />
                  </Field>
                  <Field label="Format" htmlFor={`film-format-${line.key}`} hint={index === 0 ? "Optional." : undefined}>
                    <Input
                      id={`film-format-${line.key}`}
                      value={line.format}
                      onChange={(event) => updateFilmLine(setShipmentForm, line.key, { format: event.target.value })}
                      placeholder="35mm"
                      className={fieldClass}
                    />
                  </Field>
                  <Field label="Qty" htmlFor={`film-qty-${line.key}`}>
                    <Input
                      id={`film-qty-${line.key}`}
                      type="number"
                      required
                      min={1}
                      max={99}
                      value={line.quantity}
                      onChange={(event) => updateFilmLine(setShipmentForm, line.key, { quantity: event.target.value })}
                      className={fieldClass}
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-stone-200"
                    disabled={shipmentForm.items.length === 1}
                    onClick={() => {
                      setShipmentForm((current) => ({
                        ...current,
                        items: current.items.filter((item) => item.key !== line.key),
                      }));
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                className="border-stone-200"
                onClick={() => {
                  setShipmentForm((current) => ({
                    ...current,
                    items: [...current.items, blankFilmLine(`film-line-${current.items.length + 1}-${Date.now()}`)],
                  }));
                }}
              >
                + Add film
              </Button>
            </div>

            <Field label="Notes" htmlFor="shipment-notes" hint="Optional.">
              <Textarea
                id="shipment-notes"
                value={shipmentForm.notes}
                onChange={(event) => setShipmentForm({ ...shipmentForm, notes: event.target.value })}
                className="border-stone-200 bg-white text-sm"
              />
            </Field>

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShipmentDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveShipment.isPending} className="flex-1 bg-amber-600 text-white hover:bg-amber-700">
                {saveShipment.isPending ? "Saving..." : shipmentDialog?.shipmentId ? "Save changes" : "Save shipment"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => { if (!open && !removing) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title ?? "Remove this?"}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={removing || !confirm}
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={runConfirm}
            >
              {removing ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={codesEmail !== null}
        onOpenChange={(open) => { if (!open && !sendCodesEmail.isPending) setCodesEmail(null); }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold text-slate-800">
              {codesEmail?.subscriber.codes_email_sent_at ? "Resend codes email" : "Send codes email"}
            </DialogTitle>
          </DialogHeader>
          {codesEmail ? (
            <CodesEmailConfirm
              dialog={codesEmail}
              pending={sendCodesEmail.isPending}
              onCancel={() => setCodesEmail(null)}
              onSend={() => sendCodesEmail.mutate(codesEmail.subscriber)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function updateFilmLine(
  setShipmentForm: (updater: (current: ShipmentFormValues) => ShipmentFormValues) => void,
  key: string,
  patch: Partial<FilmLineForm>,
) {
  setShipmentForm((current) => ({
    ...current,
    items: current.items.map((item) => item.key === key ? { ...item, ...patch } : item),
  }));
}

function CodesEmailConfirm({
  dialog,
  pending,
  onCancel,
  onSend,
}: {
  dialog: CodesEmailDialog;
  pending: boolean;
  onCancel: () => void;
  onSend: () => void;
}) {
  const sentOn = formatCodesEmailSentOn(dialog.subscriber.codes_email_sent_at);
  const alreadySent = Boolean(dialog.subscriber.codes_email_sent_at);
  return (
    <div className="space-y-4">
      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-slate-500">To</dt>
          <dd className="font-medium text-slate-800">{dialog.subscriber.email}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Subject</dt>
          <dd className="font-medium text-slate-800">{SUBSCRIBER_CODES_SUBJECT}</dd>
        </div>
      </dl>
      {sentOn ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-950">
          This was already sent on {sentOn}.
        </p>
      ) : null}
      {dialog.loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
          Preparing the preview...
        </p>
      ) : dialog.error ? (
        <p className="text-sm leading-relaxed text-amber-950" role="alert">{dialog.error}</p>
      ) : dialog.html ? (
        <iframe
          title="Codes email preview"
          sandbox=""
          srcDoc={dialog.html}
          className="h-[640px] w-full rounded-lg border border-stone-200 bg-[#FFF6D3]"
        />
      ) : null}
      <div className="flex gap-3">
        <Button type="button" variant="outline" className="flex-1" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          className="flex-1 bg-amber-600 text-white hover:bg-amber-700"
          disabled={pending || dialog.loading || !dialog.html}
          onClick={onSend}
        >
          {pending ? "Sending..." : alreadySent ? "Resend codes email" : "Send codes email"}
        </Button>
      </div>
    </div>
  );
}

function SubscriberCard({
  subscriber,
  onEdit,
  onLogPerk,
  onAddOrder,
  onEditOrder,
  onDeleteOrder,
  onAddShipment,
  onEditShipment,
  onDeleteShipment,
  onDeletePerk,
  onSendCodes,
}: {
  subscriber: FilmSubscriber;
  onEdit: () => void;
  onLogPerk: () => void;
  onAddOrder: () => void;
  onEditOrder: (order: SubscriberOrder) => void;
  onDeleteOrder: (order: SubscriberOrder) => void;
  onAddShipment: (orderId?: string) => void;
  onEditShipment: (shipment: SubscriberShipment) => void;
  onDeleteShipment: (shipment: SubscriberShipment) => void;
  onDeletePerk: (perk: SubscriberPerkUse) => void;
  onSendCodes: () => void;
}) {
  const prints = freePrintsThisMonth(subscriber.perk_uses);
  const earlierPrints = perkHistory(subscriber.perk_uses, "SUBFREEPRINTS")
    .filter((use) => use.id !== prints.use?.id);
  const orders = sortOrdersNewestFirst(subscriber.orders);
  const orderIds = new Set(orders.map((order) => order.id));
  const looseShipments = shipmentsWithoutListedOrder(subscriber.shipments, orderIds);
  const tally = filmsSentTally(subscriber.shipments);
  const expected = nextOrderExpectedLabel(subscriber.orders, subscriber.frequency);
  const hasExpectedDate = expected.startsWith("Next order expected");
  const sentLabel = codesEmailSentLabel(subscriber.codes_email_sent_at);

  return (
    <article className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-slate-800">{subscriber.name}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {PLAN_LABELS[subscriber.plan]} · {frequencyLabel(subscriber.frequency)} · started {dateLabel(subscriber.start_date)}
          </p>
        </div>
        <p className={`rounded-full px-3 py-1 text-sm ${statusTone(subscriber.status)}`}>
          {STATUS_LABELS[subscriber.status]}
        </p>
      </div>

      <p className="mt-3 flex items-center gap-2 text-slate-600">
        <Mail className="h-4 w-4 shrink-0 text-slate-400" />
        {subscriber.email}
      </p>
      {sentLabel ? (
        <p className="mt-2 text-sm text-slate-600">{sentLabel}</p>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="mt-3 border-stone-200" onClick={onSendCodes}>
        {subscriber.codes_email_sent_at ? "Resend codes email" : "Send codes email"}
      </Button>
      {subscriber.squarespace_order_number ? (
        <p className="mt-1 text-sm text-slate-600">Squarespace order {subscriber.squarespace_order_number}</p>
      ) : null}
      {subscriber.customer_id ? (
        <Link
          href={`/customers/${subscriber.customer_id}`}
          className="mt-2 inline-block text-sm font-medium text-amber-800 underline decoration-amber-300 underline-offset-2"
        >
          Open customer profile
        </Link>
      ) : (
        <p className="mt-2 text-sm text-slate-500">No customer profile matches this email yet.</p>
      )}
      {subscriber.notes ? (
        <p className="mt-3 text-sm leading-relaxed text-slate-700">{subscriber.notes}</p>
      ) : null}

      <div className={`mt-4 rounded-xl px-4 py-3 ${hasExpectedDate ? "bg-amber-50" : "bg-stone-50"}`}>
        <p className="font-medium text-slate-800">{expected}</p>
      </div>

      <section className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Order list</h3>
          <Button type="button" variant="outline" size="sm" className="border-stone-200" onClick={onAddOrder}>
            Add an order
          </Button>
        </div>
        {orders.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No orders logged yet.</p>
        ) : (
          <ul className="mt-3 space-y-4">
            {orders.map((order) => {
              const films = shipmentsForOrder(subscriber.shipments, order.id);
              return (
                <li key={order.id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm text-slate-700">{describeOrderPlacement(order)}</p>
                      {order.notes ? <p className="mt-1 text-sm text-slate-500">{order.notes}</p> : null}
                    </div>
                    <span className="flex gap-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => onEditOrder(order)}>Edit</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => onDeleteOrder(order)}>Delete</Button>
                    </span>
                  </div>
                  {films.length > 0 ? (
                    <ul className="mt-2 space-y-2 border-l border-stone-200 pl-3">
                      {films.map((shipment) => (
                        <li key={shipment.id}>
                          <ShipmentLine
                            shipment={shipment}
                            onEdit={() => onEditShipment(shipment)}
                            onDelete={() => onDeleteShipment(shipment)}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            {looseShipments.length > 0 ? "Shipments not tied to an order" : "Film shipments"}
          </h3>
          <Button type="button" variant="outline" size="sm" className="border-stone-200" onClick={() => onAddShipment()}>
            Add a shipment
          </Button>
        </div>
        {looseShipments.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            {subscriber.shipments.length === 0
              ? "No film sent yet."
              : "Every shipment is listed under its order."}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {looseShipments.map((shipment) => (
              <li key={shipment.id}>
                <ShipmentLine
                  shipment={shipment}
                  onEdit={() => onEditShipment(shipment)}
                  onDelete={() => onDeleteShipment(shipment)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Films sent so far</h3>
        {tally.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No film sent yet.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {tally.map((line) => (
              <li key={line.film_name} className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2 text-sm text-slate-700">
                <span className="font-medium text-slate-800">{line.film_name}</span>
                <span className="text-slate-500"> · {rollsLabel(line.rolls)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className={`mt-5 rounded-xl px-4 py-3 ${prints.available ? "bg-emerald-50" : "bg-stone-100"}`}>
        <p className="font-medium text-slate-800">
          {prints.available ? "Free prints available" : "Free prints used this month"}
        </p>
        {prints.available ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            One free set of 4x6” prints with developing is still open this month.
          </p>
        ) : prints.use ? (
          <PerkLine use={prints.use} onDelete={() => onDeletePerk(prints.use as SubscriberPerkUse)} />
        ) : null}
      </div>

      {earlierPrints.length > 0 ? (
        <div className="mt-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Earlier free prints</h3>
          <ul className="mt-2 space-y-2">
            {earlierPrints.map((use) => (
              <li key={use.id}>
                <PerkLine use={use} onDelete={() => onDeletePerk(use)} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        {(["SUBDEV20", "SUBPRINTS40"] as const).map((code) => {
          const history = perkHistory(subscriber.perk_uses, code);
          return (
            <section key={code}>
              <h3 className="text-sm font-medium text-slate-800">{PERK_LABELS[code].title}</h3>
              <p className="text-sm text-slate-600">
                {timesUsedLabel(history.length)} · code {PERK_LABELS[code].checkoutCode}
              </p>
              {history.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {history.map((use) => (
                    <li key={use.id}>
                      <PerkLine use={use} onDelete={() => onDeletePerk(use)} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="border-stone-200" onClick={onEdit}>
          Edit
        </Button>
        <Button type="button" variant="outline" size="sm" className="border-stone-200" onClick={onLogPerk}>
          <Ticket className="mr-2 h-3.5 w-3.5" />
          Log a perk
        </Button>
      </div>
    </article>
  );
}

function ShipmentLine({
  shipment,
  onEdit,
  onDelete,
}: {
  shipment: SubscriberShipment;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p className="text-sm text-slate-700">{describeShipment(shipment)}</p>
        {shipment.notes ? <p className="mt-1 text-sm text-slate-500">{shipment.notes}</p> : null}
      </div>
      <span className="flex gap-1">
        <Button type="button" variant="ghost" size="sm" onClick={onEdit}>Edit</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDelete}>Delete</Button>
      </span>
    </div>
  );
}

function PerkLine({ use, onDelete }: { use: SubscriberPerkUse; onDelete: () => void }) {
  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
      <p>
        {dateLabel(use.used_on)}
        {use.order_number ? ` · order ${use.order_number}` : ""}
        {use.notes ? ` · ${use.notes}` : ""}
      </p>
      <Button type="button" size="sm" variant="ghost" onClick={onDelete}>
        Remove
      </Button>
    </div>
  );
}

function SubscriberFields({
  idPrefix,
  values,
  onChange,
}: {
  idPrefix: string;
  values: SubscriberFormValues;
  onChange: (values: SubscriberFormValues) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Name" htmlFor={`${idPrefix}-name`}>
        <Input
          id={`${idPrefix}-name`}
          required
          value={values.name}
          onChange={(event) => onChange({ ...values, name: event.target.value })}
          className={fieldClass}
        />
      </Field>
      <Field label="Email" htmlFor={`${idPrefix}-email`}>
        <Input
          id={`${idPrefix}-email`}
          type="email"
          required
          autoComplete="off"
          value={values.email}
          onChange={(event) => onChange({ ...values, email: event.target.value })}
          className={fieldClass}
        />
      </Field>
      <Field label="Plan" htmlFor={`${idPrefix}-plan`}>
        <select
          id={`${idPrefix}-plan`}
          required
          value={values.plan}
          onChange={(event) => onChange({ ...values, plan: event.target.value as SubscriptionPlan | "" })}
          className={selectClass}
        >
          <option value="">Choose a plan</option>
          {SUBSCRIPTION_PLANS.map((plan) => (
            <option key={plan} value={plan}>{PLAN_LABELS[plan]}</option>
          ))}
        </select>
      </Field>
      <Field label="Billing" htmlFor={`${idPrefix}-frequency`}>
        <select
          id={`${idPrefix}-frequency`}
          required
          value={values.frequency}
          onChange={(event) => onChange({ ...values, frequency: event.target.value as BillingFrequency })}
          className={selectClass}
        >
          {BILLING_FREQUENCIES.map((frequency) => (
            <option key={frequency} value={frequency}>{FREQUENCY_LABELS[frequency]}</option>
          ))}
        </select>
      </Field>
      <Field label="Status" htmlFor={`${idPrefix}-status`}>
        <select
          id={`${idPrefix}-status`}
          required
          value={values.status}
          onChange={(event) => onChange({ ...values, status: event.target.value as SubscriberStatus })}
          className={selectClass}
        >
          {SUBSCRIBER_STATUSES.map((status) => (
            <option key={status} value={status}>{STATUS_LABELS[status]}</option>
          ))}
        </select>
      </Field>
      <Field label="Start date" htmlFor={`${idPrefix}-start`}>
        <Input
          id={`${idPrefix}-start`}
          type="date"
          required
          value={values.start_date}
          onChange={(event) => onChange({ ...values, start_date: event.target.value })}
          className={fieldClass}
        />
      </Field>
      <Field label="Squarespace order number" htmlFor={`${idPrefix}-order`} hint="Optional.">
        <Input
          id={`${idPrefix}-order`}
          value={values.squarespace_order_number}
          onChange={(event) => onChange({ ...values, squarespace_order_number: event.target.value })}
          className={fieldClass}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Notes" htmlFor={`${idPrefix}-notes`} hint="Optional.">
          <Textarea
            id={`${idPrefix}-notes`}
            value={values.notes}
            onChange={(event) => onChange({ ...values, notes: event.target.value })}
            className="border-stone-200 bg-white text-sm"
          />
        </Field>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-base font-semibold text-slate-800">{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor} className={labelClass}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function statusTone(status: SubscriberStatus) {
  if (status === "active") return "bg-emerald-50 text-emerald-900";
  if (status === "paused") return "bg-amber-50 text-amber-900";
  return "bg-stone-100 text-stone-600";
}
