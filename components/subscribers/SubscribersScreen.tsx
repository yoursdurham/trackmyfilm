"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Ticket } from "lucide-react";
import { toast } from "sonner";
import InternalHeader from "@/components/InternalHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateOnly, todayDateOnly } from "@/lib/dropoff-date";
import {
  PERK_CODES,
  PERK_LABELS,
  PLAN_LABELS,
  STATUS_LABELS,
  SUBSCRIPTION_PLANS,
  SUBSCRIBER_STATUSES,
  activePlanCounts,
  describeActiveSubscribers,
  freePrintsThisMonth,
  perkHistory,
  timesUsedLabel,
  type FilmSubscriber,
  type PerkCode,
  type SubscriberPerkUse,
  type SubscriberStatus,
  type SubscriptionPlan,
} from "@/lib/film-subscribers";

const fieldClass = "border-stone-200 bg-white";
const selectClass = "h-8 w-full rounded-lg border border-stone-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type SubscriberFormValues = {
  name: string;
  email: string;
  plan: SubscriptionPlan | "";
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

function blankSubscriberForm(): SubscriberFormValues {
  return {
    name: "",
    email: "",
    plan: "",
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

export default function SubscribersScreen({
  initialSubscribers,
}: {
  initialSubscribers?: FilmSubscriber[];
} = {}) {
  const preview = initialSubscribers !== undefined;
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [addValues, setAddValues] = useState<SubscriberFormValues>(blankSubscriberForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<SubscriberFormValues>(blankSubscriberForm);
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [perkValues, setPerkValues] = useState<PerkFormValues>(blankPerkForm);
  const [removingId, setRemovingId] = useState<string | null>(null);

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
  const counts = activePlanCounts(subscribers);

  const saveSubscriber = useMutation({
    mutationFn: async (input: { id?: string; values: SubscriberFormValues }) => {
      const payload = {
        name: input.values.name,
        email: input.values.email,
        plan: input.values.plan,
        status: input.values.status,
        start_date: input.values.start_date,
        squarespace_order_number: input.values.squarespace_order_number,
        notes: input.values.notes,
      };
      const url = input.id ? `/api/subscribers/${input.id}` : "/api/subscribers";
      const method = input.id ? "PATCH" : "POST";
      return sendJson(url, method, payload) as Promise<FilmSubscriber>;
    },
    onSuccess: (subscriber, input) => {
      toast.success(savedMessage(subscriber));
      if (input.id) setEditingId(null);
      else {
        setAdding(false);
        setAddValues(blankSubscriberForm());
      }
      void queryClient.invalidateQueries({ queryKey: ["filmSubscribers"] });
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
      setLoggingId(null);
      void queryClient.invalidateQueries({ queryKey: ["filmSubscribers"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removePerk = useMutation({
    mutationFn: async (input: { subscriberId: string; perkId: string }) => {
      await sendJson(`/api/subscribers/${input.subscriberId}/perks/${input.perkId}`, "DELETE");
    },
    onSuccess: () => {
      toast.success("Perk log removed.");
      setRemovingId(null);
      void queryClient.invalidateQueries({ queryKey: ["filmSubscribers"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <>
      <InternalHeader title="Subscribers" subtitle="Film subscriptions at Yours," />
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <p className="text-base leading-relaxed">{describeActiveSubscribers(counts)}</p>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {SUBSCRIPTION_PLANS.map((plan) => (
              <li key={plan} className="rounded-lg bg-stone-50 px-3 py-3">
                <p className="text-2xl font-medium tabular-nums text-slate-900">{counts[plan]}</p>
                <p className="mt-1 text-sm text-slate-700">{PLAN_LABELS[plan]}</p>
                <p className="text-sm text-slate-500">active</p>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          A film subscription at Yours, includes one free set of 4x6” prints with developing each month, 20% off developing, and 40% off printing. Log a perk when you use the code at checkout. The Squarespace codes are SUBFREEPRINTS, SUBDEV20, and SUBPRINTS40.
        </p>

        <div className="mt-4">
          {adding ? (
            <form
              className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
              onSubmit={(event) => {
                event.preventDefault();
                saveSubscriber.mutate({ values: addValues });
              }}
            >
              <h2 className="text-base font-medium text-slate-900">Add a subscriber</h2>
              <SubscriberFields
                idPrefix="add-subscriber"
                values={addValues}
                onChange={setAddValues}
              />
              <FormActions
                submitLabel="Save subscriber"
                pending={saveSubscriber.isPending && saveSubscriber.variables?.id === undefined}
                onCancel={() => {
                  setAdding(false);
                  setAddValues(blankSubscriberForm());
                }}
              />
            </form>
          ) : (
            <Button
              type="button"
              onClick={() => {
                setAddValues(blankSubscriberForm());
                setAdding(true);
              }}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              <Plus className="h-4 w-4" />
              Add a subscriber
            </Button>
          )}
        </div>

        <div className="mt-6">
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
          ) : (
            <ul className="space-y-4">
              {subscribers.map((subscriber) => (
                <li key={subscriber.id}>
                  <SubscriberCard
                    subscriber={subscriber}
                    editing={editingId === subscriber.id}
                    editValues={editValues}
                    onEditValues={setEditValues}
                    logging={loggingId === subscriber.id}
                    perkValues={perkValues}
                    onPerkValues={setPerkValues}
                    removingId={removingId}
                    savePending={saveSubscriber.isPending && saveSubscriber.variables?.id === subscriber.id}
                    logPending={logPerk.isPending}
                    removePending={removePerk.isPending}
                    onStartEdit={() => {
                      setLoggingId(null);
                      setRemovingId(null);
                      setEditingId(subscriber.id);
                      setEditValues(subscriberToForm(subscriber));
                    }}
                    onCancelEdit={() => setEditingId(null)}
                    onSaveEdit={() => saveSubscriber.mutate({ id: subscriber.id, values: editValues })}
                    onStartLog={() => {
                      setEditingId(null);
                      setRemovingId(null);
                      setLoggingId(subscriber.id);
                      setPerkValues(blankPerkForm());
                    }}
                    onCancelLog={() => setLoggingId(null)}
                    onSaveLog={() => logPerk.mutate({ id: subscriber.id, values: perkValues })}
                    onAskRemove={setRemovingId}
                    onCancelRemove={() => setRemovingId(null)}
                    onConfirmRemove={(perkId) => removePerk.mutate({ subscriberId: subscriber.id, perkId })}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}

function SubscriberCard({
  subscriber,
  editing,
  editValues,
  onEditValues,
  logging,
  perkValues,
  onPerkValues,
  removingId,
  savePending,
  logPending,
  removePending,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onStartLog,
  onCancelLog,
  onSaveLog,
  onAskRemove,
  onCancelRemove,
  onConfirmRemove,
}: {
  subscriber: FilmSubscriber;
  editing: boolean;
  editValues: SubscriberFormValues;
  onEditValues: (values: SubscriberFormValues) => void;
  logging: boolean;
  perkValues: PerkFormValues;
  onPerkValues: (values: PerkFormValues) => void;
  removingId: string | null;
  savePending: boolean;
  logPending: boolean;
  removePending: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onStartLog: () => void;
  onCancelLog: () => void;
  onSaveLog: () => void;
  onAskRemove: (perkId: string) => void;
  onCancelRemove: () => void;
  onConfirmRemove: (perkId: string) => void;
}) {
  const prints = freePrintsThisMonth(subscriber.perk_uses);
  const earlierPrints = perkHistory(subscriber.perk_uses, "SUBFREEPRINTS")
    .filter((use) => use.id !== prints.use?.id);

  return (
    <article className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-slate-900">{subscriber.name}</h2>
          <p className="mt-1 text-sm text-slate-700">
            {PLAN_LABELS[subscriber.plan]} · started {dateLabel(subscriber.start_date)}
          </p>
        </div>
        <p className={`rounded-full px-3 py-1 text-sm ${statusTone(subscriber.status)}`}>
          {STATUS_LABELS[subscriber.status]}
        </p>
      </div>

      <p className="mt-3 text-sm text-slate-700">{subscriber.email}</p>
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

      <div className={`mt-4 rounded-xl px-4 py-3 ${prints.available ? "bg-emerald-50" : "bg-stone-100"}`}>
        <p className="font-medium text-slate-900">
          {prints.available ? "Free prints available" : "Free prints used this month"}
        </p>
        {prints.available ? (
          <p className="mt-1 text-sm leading-relaxed text-slate-700">
            One free set of 4x6” prints with developing is still open this month.
          </p>
        ) : prints.use ? (
          <PerkLine
            use={prints.use}
            removing={removingId === prints.use.id}
            pending={removePending}
            onAskRemove={onAskRemove}
            onCancelRemove={onCancelRemove}
            onConfirmRemove={onConfirmRemove}
          />
        ) : null}
      </div>

      {earlierPrints.length > 0 ? (
        <div className="mt-3">
          <h3 className="text-sm font-medium text-slate-900">Earlier free prints</h3>
          <ul className="mt-2 space-y-2">
            {earlierPrints.map((use) => (
              <li key={use.id}>
                <PerkLine
                  use={use}
                  removing={removingId === use.id}
                  pending={removePending}
                  onAskRemove={onAskRemove}
                  onCancelRemove={onCancelRemove}
                  onConfirmRemove={onConfirmRemove}
                />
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
              <h3 className="text-sm font-medium text-slate-900">{PERK_LABELS[code].title}</h3>
              <p className="text-sm text-slate-600">
                {timesUsedLabel(history.length)} · code {code}
              </p>
              {history.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {history.map((use) => (
                    <li key={use.id}>
                      <PerkLine
                        use={use}
                        removing={removingId === use.id}
                        pending={removePending}
                        onAskRemove={onAskRemove}
                        onCancelRemove={onCancelRemove}
                        onConfirmRemove={onConfirmRemove}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>

      {editing ? (
        <form
          className="mt-4 border-t border-stone-200 pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveEdit();
          }}
        >
          <h3 className="text-sm font-medium text-slate-900">Edit {subscriber.name}</h3>
          <SubscriberFields
            idPrefix={`edit-${subscriber.id}`}
            values={editValues}
            onChange={onEditValues}
          />
          <FormActions submitLabel="Save changes" pending={savePending} onCancel={onCancelEdit} />
        </form>
      ) : null}

      {logging ? (
        <form
          className="mt-4 border-t border-stone-200 pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveLog();
          }}
        >
          <h3 className="text-sm font-medium text-slate-900">Log a perk for {subscriber.name}</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Perk" htmlFor={`perk-${subscriber.id}`}>
              <select
                id={`perk-${subscriber.id}`}
                required
                value={perkValues.perk_code}
                onChange={(event) => onPerkValues({ ...perkValues, perk_code: event.target.value as PerkCode | "" })}
                className={selectClass}
              >
                <option value="">Choose a perk</option>
                {PERK_CODES.map((code) => (
                  <option key={code} value={code}>
                    {PERK_LABELS[code].title} ({code})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Day it was used" htmlFor={`perk-date-${subscriber.id}`}>
              <Input
                id={`perk-date-${subscriber.id}`}
                type="date"
                required
                value={perkValues.used_on}
                onChange={(event) => onPerkValues({ ...perkValues, used_on: event.target.value })}
                className={fieldClass}
              />
            </Field>
            <Field label="Order number" htmlFor={`perk-order-${subscriber.id}`} hint="Optional. A film order with this number is linked when we have one.">
              <Input
                id={`perk-order-${subscriber.id}`}
                value={perkValues.order_number}
                onChange={(event) => onPerkValues({ ...perkValues, order_number: event.target.value })}
                className={fieldClass}
              />
            </Field>
            <Field label="Note" htmlFor={`perk-note-${subscriber.id}`} hint="Optional.">
              <Input
                id={`perk-note-${subscriber.id}`}
                value={perkValues.notes}
                onChange={(event) => onPerkValues({ ...perkValues, notes: event.target.value })}
                className={fieldClass}
              />
            </Field>
          </div>
          <FormActions submitLabel="Log perk" pending={logPending} onCancel={onCancelLog} />
        </form>
      ) : null}

      {editing || logging ? null : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onStartEdit}>
            Edit
          </Button>
          <Button type="button" variant="outline" onClick={onStartLog}>
            <Ticket className="h-4 w-4" />
            Log a perk
          </Button>
        </div>
      )}
    </article>
  );
}

function PerkLine({
  use,
  removing,
  pending,
  onAskRemove,
  onCancelRemove,
  onConfirmRemove,
}: {
  use: SubscriberPerkUse;
  removing: boolean;
  pending: boolean;
  onAskRemove: (perkId: string) => void;
  onCancelRemove: () => void;
  onConfirmRemove: (perkId: string) => void;
}) {
  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
      <p>
        {dateLabel(use.used_on)}
        {use.order_number ? ` · order ${use.order_number}` : ""}
        {use.notes ? ` · ${use.notes}` : ""}
      </p>
      {removing ? (
        <span className="flex items-center gap-2">
          <span>Remove this log?</span>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={pending}
            onClick={() => onConfirmRemove(use.id)}
          >
            Remove
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCancelRemove}>
            Keep
          </Button>
        </span>
      ) : (
        <Button type="button" size="sm" variant="ghost" onClick={() => onAskRemove(use.id)}>
          Remove
        </Button>
      )}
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
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            className={fieldClass}
          />
        </Field>
      </div>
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
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function FormActions({
  submitLabel,
  pending,
  onCancel,
}: {
  submitLabel: string;
  pending: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <Button type="submit" disabled={pending} className="bg-amber-600 text-white hover:bg-amber-700">
        {pending ? "Saving..." : submitLabel}
      </Button>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

function statusTone(status: SubscriberStatus) {
  if (status === "active") return "bg-emerald-50 text-emerald-900";
  if (status === "paused") return "bg-amber-50 text-amber-900";
  return "bg-stone-100 text-stone-600";
}
