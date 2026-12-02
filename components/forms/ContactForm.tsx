"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { contactSchema, type ContactInput } from "@/lib/schemas";
import { FormSuccess } from "./FormSuccess";

export function ContactForm() {
  const honeypot = useRef<HTMLInputElement>(null);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({ resolver: zodResolver(contactSchema), defaultValues: { topic: "Order question" } });

  if (done)
    return (
      <FormSuccess
        title="Thanks - your message is in"
        nextSteps={["Our team reads every message.", "We reply by email within one business day."]}
      />
    );

  return (
    <form noValidate onSubmit={handleSubmit(async (v) => {
        setServerError(null);
        try {
          const res = await fetch("/api/forms/contact", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...v, website: honeypot.current?.value ?? "" }),
          });
          const body = await res.json().catch(() => ({}));
          if (res.ok) return setDone(true);
          if (body.fields) for (const [k, msg] of Object.entries(body.fields as Record<string, string>)) setError(k as keyof ContactInput, { message: msg });
          setServerError(body.error ?? "We couldn't send your message. Please try again or call us.");
        } catch {
          setServerError("We couldn't reach the server. Please check your connection or call us.");
        }
      })} className="grid gap-5 sm:grid-cols-2">
      <Input label="Name" required autoComplete="name" error={errors.name?.message} {...register("name")} />
      <Input label="Email" type="email" required autoComplete="email" error={errors.email?.message} {...register("email")} />
      <Input label="Phone" type="tel" autoComplete="tel" error={errors.phone?.message} {...register("phone")} />
      <Select label="Topic" options={["Order question", "Product help", "Custom quote", "Bulk pricing", "Other"]} {...register("topic")} />
      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <Textarea label="Message" required className="sm:col-span-2" rows={5} error={errors.message?.message} {...register("message")} />
      <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {isSubmitting ? "Sending..." : "Send message"}
        </Button>
        {serverError && (
          <p role="alert" className="text-sm text-danger">
            {serverError}
          </p>
        )}
      </div>
    </form>
  );
}
