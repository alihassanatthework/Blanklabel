"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Loader2, Lock, Pencil, ShoppingCart } from "lucide-react";
import * as m from "motion/react-m";
import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { FreeShippingNote, OrderSummaryRows, useCartTotals } from "@/components/cart/CartParts";
import { ProductVisual, visualProps } from "@/components/product/ProductVisual";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { checkoutSchema, type CheckoutFormValues } from "@/lib/schemas";
import { useCatalog } from "@/components/layout/CatalogProvider";
import { lineOption } from "@/lib/pricing";
import { lineKey } from "@/lib/store/cart";
import { useHydrated } from "@/lib/store/ui";
import { cn, money } from "@/lib/utils";

type Values = CheckoutFormValues;
const STEP_FIELDS: FieldPath<Values>[][] = [["email", "phone", "firstName", "lastName", "address", "city", "state", "zip"], ["delivery"]];

type Config = { provider: "stripe" | "mock" | "unavailable"; publishableKey: string | null };
interface Bridge {
  validate: () => Promise<string | null>;
  confirm: (clientSecret: string, returnUrl: string) => Promise<string | null>;
}
interface Pending {
  orderNumber: string;
  token: string;
  clientSecret: string | null;
  provider: string;
  fingerprint: string;
}

/** Lives inside <Elements>: renders Stripe's hosted payment fields and exposes validate/confirm to the form. */
function StripeBridge({ bridge }: { bridge: React.RefObject<Bridge | null> }) {
  const stripe = useStripe();
  const elements = useElements();
  useEffect(() => {
    if (!stripe || !elements) return;
    bridge.current = {
      validate: async () => (await elements.submit()).error?.message ?? null,
      confirm: async (clientSecret, returnUrl) => {
        const r = await stripe.confirmPayment({ elements, clientSecret, confirmParams: { return_url: returnUrl } });
        return r.error?.message ?? null;
      },
    };
    return () => {
      bridge.current = null;
    };
  }, [stripe, elements, bridge]);
  return <PaymentElement options={{ layout: "tabs" }} />;
}

export function CheckoutForm() {
  const router = useRouter();
  const hydrated = useHydrated();
  const { site } = useCatalog();
  const [step, setStep] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const bridge = useRef<Bridge | null>(null);
  const pending = useRef<Pending | null>(null);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(checkoutSchema), defaultValues: { delivery: "ground", company: "" } });
  const delivery = watch("delivery");
  const state = watch("state");
  const { lines, promo, subtotal, discount, shipping, tax, taxKnown, total, stock, stockOk, ready } = useCartTotals({
    delivery,
    state: /^[A-Za-z]{2}$/.test(state ?? "") ? state : null,
  });

  useEffect(() => {
    fetch("/api/checkout/config")
      .then((r) => r.json())
      .then(setConfig)
      .catch(() => setConfig({ provider: "unavailable", publishableKey: null }));
  }, []);
  const stripePromise = useMemo<Promise<Stripe | null> | null>(
    () => (config?.provider === "stripe" && config.publishableKey ? loadStripe(config.publishableKey) : null),
    [config],
  );

  if (!hydrated) return <div className="mt-8 h-96 animate-pulse rounded-[16px] bg-white" aria-hidden />;
  if (lines.length === 0)
    return (
      <Card className="mt-8 flex flex-col items-center gap-4 px-6 py-16 text-center">
        <ShoppingCart aria-hidden className="size-10 text-navy-700" />
        <p className="text-h3">Your cart is empty</p>
        <ButtonLink href="/shop?sort=best">Shop best sellers</ButtonLink>
      </Card>
    );

  const next = async (i: number) => {
    if (await trigger(STEP_FIELDS[i])) setStep(i + 1);
  };

  const onSubmit = handleSubmit(async (v) => {
    setPayError(null);
    if (!stockOk) {
      setPayError("Some items in your cart are no longer available in that quantity. Please review your cart.");
      return;
    }
    setProcessing(true);
    try {
      if (config?.provider === "stripe") {
        const err = await bridge.current?.validate();
        if (err) throw new Error(err);
      }
      // Reuse the unpaid order on a retry (e.g. after a card decline) so it never double-reserves stock.
      const fingerprint = JSON.stringify([v, lines.map((l) => [l.productId, l.option, l.qty]), promo]);
      let order = pending.current;
      if (!order || order.fingerprint !== fingerprint) {
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...v,
            lines: lines.map(({ productId, qty, option }) => ({ productId, qty, option })),
            promo,
            replaces: order ? { orderNumber: order.orderNumber, token: order.token } : undefined,
          }),
        });
        const body = await res.json();
        if (!res.ok) {
          pending.current = null;
          if (body.fields) {
            for (const [k, msg] of Object.entries(body.fields as Record<string, string>)) setError(k as FieldPath<Values>, { message: msg });
            setStep(0);
          }
          throw new Error(body.error ?? "We couldn't place your order.");
        }
        order = { orderNumber: body.orderNumber, token: body.lookupToken, clientSecret: body.clientSecret, provider: body.provider, fingerprint };
        pending.current = order;
      }

      const returnUrl = `${window.location.origin}/checkout/success?order=${order.orderNumber}&token=${order.token}`;
      if (order.provider === "stripe" && order.clientSecret) {
        const err = await bridge.current?.confirm(order.clientSecret, returnUrl);
        if (err) throw new Error(err); // declined etc.; success redirects away
        return;
      }
      // Local-development mock provider (no Stripe keys): runs the same mark-as-paid path as the real webhook.
      const pay = await fetch("/api/checkout/mock-pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: order.orderNumber, token: order.token }),
      });
      if (!pay.ok) throw new Error((await pay.json()).error ?? "Payment failed");
      router.push(returnUrl); // the success page empties the cart once the order is confirmed paid
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Something went wrong. You have not been charged.");
    } finally {
      setProcessing(false);
    }
  });

  const header = (i: number, title: string) => (
    <div className="flex items-center justify-between gap-4">
      <h2 className="flex items-center gap-3 text-h4">
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-full text-sm font-bold",
            step > i ? "bg-teal-600 text-white" : step === i ? "bg-navy-700 text-white" : "bg-navy-50 text-ink-600",
          )}
        >
          {step > i ? <Check aria-hidden className="size-4" strokeWidth={3} /> : i + 1}
        </span>
        {title}
      </h2>
      {step > i && (
        <button type="button" onClick={() => setStep(i)} className="flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:underline">
          <Pencil aria-hidden className="size-3.5" /> Edit
          <span className="sr-only">{title}</span>
        </button>
      )}
    </div>
  );

  const v = getValues();
  const paymentBlock =
    config === null ? (
      <div className="mt-5 h-24 animate-pulse rounded-[10px] bg-bg" aria-hidden />
    ) : config.provider === "stripe" && stripePromise ? (
      <div className="mt-5">
        <Elements
          stripe={stripePromise}
          options={{ mode: "payment", amount: Math.max(50, Math.round(total * 100)), currency: "usd", appearance: { theme: "stripe" } }}
        >
          <StripeBridge bridge={bridge} />
        </Elements>
      </div>
    ) : config.provider === "mock" ? (
      <p className="mt-5 rounded-[10px] border border-dashed border-line bg-bg p-4 text-sm text-ink-600">
        <strong className="text-navy-900">Development mode:</strong> no Stripe keys are configured, so no card is taken. Placing the order runs the full order, stock and email flow
        with a simulated payment. Set <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_PUBLISHABLE_KEY</code> to enable real payments.
      </p>
    ) : (
      <p role="alert" className="mt-5 rounded-[10px] bg-danger/10 p-4 text-sm text-danger">
        Online payment is temporarily unavailable. Please call us to place your order.
      </p>
    );

  return (
    <div className="mt-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <form noValidate onSubmit={onSubmit} className="space-y-4" aria-label="Checkout">
          {/* Step 1 */}
          <Card className="p-5 sm:p-6">
            {header(0, "Contact & shipping address")}
            {step > 0 && (
              <p className="mt-3 pl-11 text-sm text-ink-600">
                {v.firstName} {v.lastName} · {v.email} · {v.address}, {v.city}, {v.state} {v.zip}
              </p>
            )}
            <Collapse open={step === 0}>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Input label="Email" type="email" required autoComplete="email" error={errors.email?.message} {...register("email")} />
                <Input label="Phone" type="tel" autoComplete="tel" error={errors.phone?.message} {...register("phone")} />
                <Input label="First name" required autoComplete="given-name" error={errors.firstName?.message} {...register("firstName")} />
                <Input label="Last name" required autoComplete="family-name" error={errors.lastName?.message} {...register("lastName")} />
                <Input label="Company" autoComplete="organization" className="sm:col-span-2" {...register("company")} />
                <Input label="Street address" required autoComplete="street-address" className="sm:col-span-2" error={errors.address?.message} {...register("address")} />
                <Input label="City" required autoComplete="address-level2" error={errors.city?.message} {...register("city")} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="State" required autoComplete="address-level1" maxLength={2} error={errors.state?.message} {...register("state")} />
                  <Input label="ZIP" required autoComplete="postal-code" inputMode="numeric" error={errors.zip?.message} {...register("zip")} />
                </div>
                <div className="sm:col-span-2">
                  <Button onClick={() => next(0)}>Continue to delivery</Button>
                </div>
              </div>
            </Collapse>
          </Card>

          {/* Step 2 */}
          <Card className="p-5 sm:p-6">
            {header(1, "Delivery")}
            {step > 1 && <p className="mt-3 pl-11 text-sm text-ink-600">{delivery === "expedited" ? `Expedited - ${money(shipping)}` : shipping === 0 ? "Free ground" : `Ground - ${money(shipping)}`}</p>}
            <Collapse open={step === 1}>
              <fieldset className="mt-5 space-y-3">
                <legend className="sr-only">Delivery method</legend>
                {[
                  { id: "ground", title: "Ground", note: "2-5 business days" },
                  { id: "expedited", title: "Expedited", note: "1-2 business days" },
                ].map((o) => (
                  <label
                    key={o.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] p-4",
                      delivery === o.id ? "border-navy-700 bg-navy-50" : "border-line hover:border-navy-700/40",
                    )}
                  >
                    <input type="radio" value={o.id} {...register("delivery")} className="size-5 accent-[var(--color-navy-700)]" />
                    <span className="flex-1">
                      <span className="block font-semibold text-navy-900">{o.title}</span>
                      <span className="text-sm text-ink-600">{o.note}</span>
                    </span>
                    <span className="text-sm font-semibold text-ink-600">{o.id === delivery && ready ? (shipping === 0 ? "Free" : money(shipping)) : o.id === "expedited" ? money(site.expeditedShipping) : "Free"}</span>
                  </label>
                ))}
                <Button onClick={() => next(1)}>Continue to payment</Button>
              </fieldset>
            </Collapse>
          </Card>

          {/* Step 3 */}
          <Card className="p-5 sm:p-6">
            {header(2, "Payment")}
            <Collapse open={step === 2}>
              <div>
                {paymentBlock}
                {!stockOk && ready && (
                  <p role="alert" className="mt-4 flex items-start gap-2 rounded-[10px] bg-danger/10 p-3 text-sm text-danger">
                    <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Some items are no longer available in that quantity. <Link href="/cart" className="font-semibold underline">Review your cart</Link>.
                    </span>
                  </p>
                )}
                {payError && (
                  <p role="alert" className="mt-4 rounded-[10px] bg-danger/10 p-3 text-sm text-danger">
                    {payError}
                  </p>
                )}
                <Button type="submit" className="mt-6 w-full sm:w-auto" disabled={processing || config?.provider === "unavailable" || !ready || !stockOk}>
                  {processing ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Lock aria-hidden className="size-4" />}
                  {processing ? "Processing..." : `Pay ${money(total)}`}
                </Button>
                <p className="mt-3 text-xs text-ink-600">Card details are handled by Stripe and never touch our servers.</p>
              </div>
            </Collapse>
          </Card>
        </form>

        <aside aria-label="Order summary" className="lg:sticky lg:top-24 lg:self-start">
          <Card className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-h4">Order summary</h2>
              <Link href="/cart" className="text-sm font-semibold text-navy-700 hover:underline">
                Edit cart
              </Link>
            </div>
            <ul className="space-y-3">
              {lines.map((l) => (
                <li key={lineKey(l)} className="flex items-center gap-3">
                  <span className="relative w-14 shrink-0 rounded-[8px] border border-line bg-bg p-1">
                    <ProductVisual {...visualProps(l.product)} size="sm" />
                    <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-navy-700 text-[11px] font-bold text-white">
                      {l.qty}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {l.product.shortName}
                    <span className="block text-xs font-normal text-ink-600">{lineOption(l.product, l.option).label}</span>
                    {stock[lineKey(l)] && !stock[lineKey(l)].ok && (
                      <span className="block text-xs text-danger">
                        Only {stock[lineKey(l)].available.toLocaleString("en-US")} {l.product.unitName}s left
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {shipping === 0 && ready && <FreeShippingNote />}
            <OrderSummaryRows subtotal={subtotal} discount={discount} shipping={shipping} total={total} promo={promo} tax={tax} taxKnown={taxKnown} />
          </Card>
        </aside>
      </div>

      <AnimatePresence>
        {processing && (
          <m.div
            role="status"
            aria-live="assertive"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-white/80 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex flex-col items-center gap-4">
              <Loader2 aria-hidden className="size-10 animate-spin text-navy-700" />
              <p className="font-semibold text-navy-900">Processing your payment. Please don&apos;t close this page.</p>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <m.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="overflow-hidden"
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}
