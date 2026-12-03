"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useCart } from "@/lib/store/cart";

type Mode = "login" | "register" | "forgot" | "reset";

async function post(action: string, body: unknown) {
  const res = await fetch(`/api/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data: data as { error?: string; fields?: Record<string, string>; needs2fa?: boolean } };
}

/** Merge this device's cart into the saved cart, then adopt the merged result (cross-device cart). */
async function mergeCart() {
  const { lines, promo } = useCart.getState();
  const res = await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines, promo }) });
  if (!res.ok) return;
  const merged: { lines: { productId: string; qty: number }[]; promo: string | null } = await res.json();
  useCart.setState({ lines: merged.lines, promo: merged.promo, version: useCart.getState().version + 1 });
}

const COPY: Record<Mode, { title: string; cta: string; sub: string }> = {
  login: { title: "Sign in", cta: "Sign in", sub: "Staff sign in." },
  register: { title: "Create your account", cta: "Create account", sub: "Save your printer, track orders and reorder in one click." },
  forgot: { title: "Reset your password", cta: "Send reset link", sub: "We'll email you a link that works for one hour." },
  reset: { title: "Choose a new password", cta: "Save new password", sub: "At least 10 characters." },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const [needs2fa, setNeeds2fa] = useState(false);
  const honeypot = useRef<HTMLInputElement>(null);
  const c = COPY[mode];

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setFields({});
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    setBusy(true);
    try {
      if (mode === "login") {
        const r = await post("login", { email: get("email"), password: get("password"), code: get("code") || undefined });
        if (r.data.needs2fa) setNeeds2fa(true);
        if (!r.ok) return setError(r.data.error ?? "Couldn't sign in.");
        await mergeCart();
        router.push(safeNext);
        router.refresh();
      } else if (mode === "register") {
        const r = await post("register", { name: get("name"), email: get("email"), password: get("password"), company: get("company"), phone: get("phone"), website: honeypot.current?.value ?? "" });
        if (!r.ok) {
          setFields(r.data.fields ?? {});
          return setError(r.data.error ?? "Couldn't create your account.");
        }
        await mergeCart();
        router.push("/");
        router.refresh();
      } else if (mode === "forgot") {
        const r = await post("forgot", { email: get("email") });
        if (!r.ok) return setError(r.data.error ?? "Something went wrong.");
        setSent(true);
      } else {
        const r = await post("reset", { token: sp.get("token") ?? "", password: get("password") });
        if (!r.ok) {
          setFields(r.data.fields ?? {});
          return setError(r.data.error ?? "Couldn't reset your password.");
        }
        router.push("/login?reset=1");
      }
    } catch {
      setError("We couldn't reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <Card className="mx-auto max-w-md p-6 sm:p-8">
        <h1 className="text-h2">Check your email</h1>
        <p className="mt-3 text-ink-600">If an account exists for that address, a reset link is on its way. It expires in one hour.</p>
      </Card>
    );

  return (
    <Card className="mx-auto max-w-md p-6 sm:p-8">
      <h1 className="text-h2">{c.title}</h1>
      <p className="mt-2 text-ink-600">{c.sub}</p>
      {sp.get("reset") && mode === "login" && (
        <p role="status" className="mt-4 rounded-[10px] bg-teal-600/10 p-3 text-sm font-medium text-teal-600">
          Password updated. Sign in with your new password.
        </p>
      )}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {mode === "register" && <Input name="name" label="Full name" required autoComplete="name" error={fields.name} />}
        {mode !== "reset" && <Input name="email" type="email" label="Email" required autoComplete="email" defaultValue={sp.get("email") ?? ""} error={fields.email} />}
        {mode === "register" && (
          <>
            <Input name="company" label="Company (optional)" autoComplete="organization" />
            <Input name="phone" label="Phone (optional)" type="tel" autoComplete="tel" error={fields.phone} />
            <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
          </>
        )}
        {mode !== "forgot" && (
          <Input
            name="password"
            type="password"
            label={mode === "reset" ? "New password" : "Password"}
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            hint={mode === "login" ? undefined : "At least 10 characters"}
            error={fields.password}
          />
        )}
        {mode === "login" && needs2fa && (
          <Input name="code" label="Authentication code" autoComplete="one-time-code" inputMode="numeric" hint="From your authenticator app, or a recovery code" />
        )}
        {error && (
          <p role="alert" className="rounded-[10px] bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {c.cta}
        </Button>
      </form>
      <div className="mt-5 space-y-2 text-sm text-ink-600">
        {mode === "login" && (
          <>
            <p>
              <Link href="/forgot-password" className="font-semibold text-navy-700 hover:underline">Forgot your password?</Link>
            </p>
          </>
        )}
        {mode === "register" && (
          <p>
            Already have an account? <Link href="/login" className="font-semibold text-navy-700 hover:underline">Sign in</Link>
          </p>
        )}
      </div>
    </Card>
  );
}

export function VerifyEmail() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<"working" | "ok" | "bad">("working");
  useEffect(() => {
    if (!token) return setState("bad");
    post("verify", { token }).then((r) => setState(r.ok ? "ok" : "bad"));
  }, [token]);
  return (
    <Card className="mx-auto max-w-md p-6 text-center sm:p-8" role="status">
      {state === "working" && <p>Confirming your email...</p>}
      {state === "ok" && (
        <>
          <h1 className="text-h2">Email confirmed</h1>
          <p className="mt-3 text-ink-600">Thanks - your account is verified.</p>
          <Link href="/account" className="mt-5 inline-block font-semibold text-navy-700 hover:underline">Go to my account</Link>
        </>
      )}
      {state === "bad" && (
        <>
          <h1 className="text-h2">Link expired</h1>
          <p className="mt-3 text-ink-600">This confirmation link is invalid or has expired.</p>
        </>
      )}
    </Card>
  );
}
