"use client";

import { useRouter } from "next/navigation";
import { Uploader } from "@/components/admin/MediaPicker";

export function UploadBox() {
  const router = useRouter();
  return <Uploader onDone={() => router.refresh()} />;
}
