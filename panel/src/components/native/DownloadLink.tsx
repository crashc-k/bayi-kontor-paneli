"use client";

import type { ComponentProps } from "react";
import { handleDownloadClick } from "@/lib/nativeActions";

// Tarayıcıda düz <a download>; Android uygulamasında paylaş/kaydet ekranı. fallbackName: sunucu dosya adı vermezse.
export function DownloadLink({ href, fallbackName, ...rest }: Omit<ComponentProps<"a">, "href" | "onClick"> & { href: string; fallbackName: string }) {
  return <a {...rest} href={href} download onClick={(e) => handleDownloadClick(e, href, fallbackName)} />;
}
