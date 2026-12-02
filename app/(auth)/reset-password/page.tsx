import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/forms/AuthForms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <div className="container-x py-12 lg:py-20">
      <Suspense fallback={<div className="mx-auto h-80 max-w-md animate-pulse rounded-[20px] bg-white" aria-hidden />}>
        <AuthForm mode="reset" />
      </Suspense>
    </div>
  );
}
