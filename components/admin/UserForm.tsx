import { Card, Field, btn, input, textarea } from "@/components/admin/kit";
import { MediaPick } from "@/components/admin/MediaPick";
import { PasswordField } from "@/components/admin/PasswordField";

export interface UserFormData {
  id?: string; email?: string; username?: string | null; first_name?: string; last_name?: string; nickname?: string; display_name?: string; website?: string; bio?: string;
  role?: string; color_scheme?: string; phone?: string | null; company?: string | null; avatar_id?: number | null; billing?: Record<string, string>; shipping?: Record<string, string>;
}
const ADDR = ["first_name", "last_name", "company", "address1", "address2", "city", "state", "postcode", "country", "phone"];

export function AddressFields({ prefix, v, title }: { prefix: string; v?: Record<string, string>; title: string }) {
  return (
    <Card title={title}>
      <div className="grid gap-3 sm:grid-cols-2">
        {ADDR.map((k) => (
          <Field key={k} label={k.replace(/\d/, " $&").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}>
            <input name={`${prefix}_${k}`} defaultValue={v?.[k] ?? ""} className={input} />
          </Field>
        ))}
        {prefix === "billing" && (
          <Field label="Email"><input name="billing_email" defaultValue={v?.email ?? ""} className={input} /></Field>
        )}
      </div>
    </Card>
  );
}

export function UserForm({ u, roles, action, mode, self }: { u?: UserFormData; roles: { slug: string; label: string }[]; action: (fd: FormData) => Promise<void>; mode: "new" | "edit" | "profile"; self?: boolean }) {
  return (
    <form action={action} className="space-y-5">
      {u?.id && <input type="hidden" name="id" value={u.id} />}
      <Card title="Account">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Username"><input name="username" defaultValue={u?.username ?? ""} className={input} disabled={mode === "profile"} /></Field>
          {mode !== "profile" && <Field label="Email" ><input name="email" type="email" required defaultValue={u?.email ?? ""} className={input} /></Field>}
          <Field label="First name"><input name="first_name" defaultValue={u?.first_name ?? ""} className={input} /></Field>
          <Field label="Last name"><input name="last_name" defaultValue={u?.last_name ?? ""} className={input} /></Field>
          <Field label="Nickname"><input name="nickname" defaultValue={u?.nickname ?? ""} className={input} /></Field>
          <Field label="Display name"><input name="display_name" defaultValue={u?.display_name ?? ""} className={input} /></Field>
          <Field label="Website"><input name="website" defaultValue={u?.website ?? ""} className={input} /></Field>
          <Field label="Phone"><input name="phone" defaultValue={u?.phone ?? ""} className={input} /></Field>
          {mode !== "profile" && (
            <Field label="Role">
              <select name="role" defaultValue={u?.role ?? "subscriber"} className={input} disabled={self}>
                {roles.map((r) => <option key={r.slug} value={r.slug}>{r.label}</option>)}
              </select>
              {self && <input type="hidden" name="role" value={u?.role} />}
            </Field>
          )}
          <Field label="Admin colour scheme">
            <select name="color_scheme" defaultValue={u?.color_scheme ?? "default"} className={input}>
              {["default", "light", "midnight", "ocean", "sunrise"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Biographical info" className="mt-3"><textarea name="bio" rows={3} defaultValue={u?.bio ?? ""} className={textarea} /></Field>
        <div className="mt-3"><MediaPick name="avatar_id" value={u?.avatar_id ?? null} label="Profile picture" /></div>
      </Card>
      {mode === "new" ? (
        <Card title="Password">
          <PasswordField required={false} />
          <p className="mt-2 text-xs text-ink-600">Leave empty to generate a random password. Tick the box below to email a set-password link.</p>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="welcome" defaultChecked /> Send the new user a welcome email with a set-password link</label>
        </Card>
      ) : mode === "edit" ? (
        <Card title="Set new password"><PasswordField label="New password (leave empty to keep)" /></Card>
      ) : null}
      {mode !== "profile" && (<><AddressFields prefix="billing" v={u?.billing} title="Customer billing address" /><AddressFields prefix="shipping" v={u?.shipping} title="Customer shipping address" /></>)}
      <button className={btn}>{mode === "new" ? "Add user" : "Update"}</button>
    </form>
  );
}
