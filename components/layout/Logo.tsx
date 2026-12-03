import Image from "next/image";
import { cn } from "@/lib/utils";

/** The BlankLabels.com logo, used exactly as supplied. On dark backgrounds it sits on a white chip so it stays unaltered. */
export function Logo({ className, invert }: { className?: string; invert?: boolean }) {
  return (
    <span className={cn("inline-flex items-center", invert && "rounded-[10px] bg-white px-2.5 py-1.5", className)}>
      <Image src="/logo.png" alt="BlankLabels.com" width={226} height={136} priority className="h-[68px] w-auto" />
    </span>
  );
}
