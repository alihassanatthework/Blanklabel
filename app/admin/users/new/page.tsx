import { Notice, PageHead } from "@/components/admin/kit";
import { UserForm } from "@/components/admin/UserForm";
import { allRoles, requireStaff } from "@/lib/server/auth";
import type { SP } from "@/lib/server/kit";
import { createUser } from "../actions";

export default async function NewUser({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("users");
  const roles = [...(await allRoles()).entries()].map(([slug, r]) => ({ slug, label: r.label }));
  return (
    <div className="max-w-3xl">
      <PageHead title="Add new user" />
      <Notice sp={await searchParams} />
      <UserForm mode="new" roles={roles} action={createUser} u={{ role: "editor" }} />
    </div>
  );
}
