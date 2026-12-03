import Link from "next/link";
import { Card, Field, Notice, PageHead, btn, btnGhost, input, textarea } from "@/components/admin/kit";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { one, type SP } from "@/lib/server/kit";
import { type MenuItem, deleteMenu, saveMenu } from "../actions";

const toText = (items: MenuItem[], d = 0): string => items.map((i) => `${"-".repeat(d)}${d ? " " : ""}${i.label} | ${i.url}\n${toText(i.children, d + 1)}`).join("");
const Tree = ({ items }: { items: MenuItem[] }) => <ul className="ml-4 list-disc text-sm">{items.map((i, n) => <li key={n}>{i.label} <span className="text-ink-600">{i.url}</span>{i.children.length > 0 && <Tree items={i.children} />}</li>)}</ul>;

export default async function Menus({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("appearance");
  const sp = await searchParams;
  const db = await getDb();
  const menus = (await db.query<{ id: number; name: string; location: string | null; items: MenuItem[] }>("select * from menus order by name")).rows;
  const sel = one(sp.id) === "new" ? null : menus.find((m) => String(m.id) === one(sp.id)) ?? menus[0] ?? null;
  const pages = (await db.query<{ title: string; slug: string }>("select title, slug from posts where type='page' and status='published' order by title")).rows;
  return (
    <div>
      <PageHead title="Menus" add={{ href: "/admin/appearance/menus?id=new", label: "New menu" }} />
      <Notice sp={sp} />
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title={sel ? `Edit menu: ${sel.name}` : "New menu"}>
          <nav className="mb-3 flex flex-wrap gap-2 text-sm">{menus.map((m) => <Link key={m.id} href={`?id=${m.id}`} className={m.id === sel?.id ? "font-bold" : "text-navy-700 hover:underline"}>{m.name}</Link>)}</nav>
          <form action={saveMenu} className="space-y-3"><input type="hidden" name="id" value={sel?.id ?? ""} />
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Menu name"><input name="name" defaultValue={sel?.name ?? ""} className={input} /></Field>
              <Field label="Display location"><select name="location" defaultValue={sel?.location ?? ""} className={input}><option value="">(none)</option><option value="header">Header</option><option value="footer">Footer</option><option value="mobile">Mobile</option></select></Field></div>
            <Field label="Items" hint="One per line: Label | /url. Start a line with - to nest it under the previous item (-- for a deeper level)."><textarea name="items" rows={12} defaultValue={sel ? toText(sel.items) : ""} className={`${textarea} font-mono`} /></Field>
            <div className="flex gap-2"><button className={btn}>Save menu</button></div></form>
          {sel && <form action={deleteMenu} className="mt-2"><input type="hidden" name="id" value={sel.id} /><button className={btnGhost}>Delete menu</button></form>}
        </Card>
        <div className="space-y-5">
          {sel && <Card title="Preview"><Tree items={sel.items} /></Card>}
          <Card title="Add pages"><p className="mb-2 text-xs text-ink-600">Copy a line into the menu:</p><ul className="max-h-60 space-y-1 overflow-auto font-mono text-xs"><li>Shop | /shop</li><li>Blog | /blog</li>{pages.map((p) => <li key={p.slug}>{p.title} | /{p.slug}</li>)}</ul></Card>
        </div>
      </div>
    </div>
  );
}
