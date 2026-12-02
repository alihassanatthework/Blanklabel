import { H1, Panel, btn, btnGhost, when } from "@/components/admin/ui";
import { requireStaff } from "@/lib/server/auth";
import { getDb } from "@/lib/server/db";
import { handleMessage } from "../actions";

export default async function Messages() {
  await requireStaff("messages");
  const db = await getDb();
  const { rows } = await db.query<{ id: number; name: string; email: string; phone: string | null; topic: string; message: string; status: string; created_at: Date }>(
    "select * from contact_messages where status <> 'spam' order by (status = 'new') desc, id desc limit 100",
  );
  return (
    <div>
      <H1>Contact messages</H1>
      <div className="space-y-3">
        {rows.length === 0 && <p className="text-ink-600">No messages yet.</p>}
        {rows.map((m) => (
          <Panel key={m.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {m.name} <span className="font-normal text-ink-600">&lt;{m.email}&gt; {m.phone}</span>
                </p>
                <p className="text-xs text-ink-600">
                  {m.topic} · {when(m.created_at)} · {m.status}
                </p>
              </div>
              {m.status === "new" && (
                <form action={handleMessage} className="flex gap-2">
                  <input type="hidden" name="id" value={m.id} />
                  <button name="status" value="handled" className={btn}>
                    Mark handled
                  </button>
                  <button name="status" value="spam" className={btnGhost}>
                    Spam
                  </button>
                </form>
              )}
            </div>
            <p className="mt-2 text-sm whitespace-pre-wrap">{m.message}</p>
          </Panel>
        ))}
      </div>
    </div>
  );
}
