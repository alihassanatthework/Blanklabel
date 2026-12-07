import { notFound } from "next/navigation";
import { ADDONS } from "@/lib/admin/addons";

export default function AddonGate({ children }: { children: React.ReactNode }) {
  if (!ADDONS.marketing) notFound();
  return children;
}
