"use client";

import Image from "next/image";
import { useState } from "react";

// Yerel SVG bayrak (public/flags/xx.svg, flag-icons 7.9.0, MIT; bkz. public/flags/LICENSE-flag-icons.txt).
// Windows emoji bayrak çizmediği için emoji kullanılmaz. Dosya yoksa harf rozeti gösterilir.
export function Flag({ code, className = "" }: { code: string; className?: string }) {
  const c = code.toLowerCase();
  const [failed, setFailed] = useState(false);
  if (!/^[a-z]{2}$/.test(c) || failed) {
    return (
      <span aria-hidden="true" className={`inline-grid h-4 w-5 shrink-0 place-items-center rounded-sm bg-surface-2 text-[9px] font-semibold text-fg-muted ${className}`}>
        {code.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <Image
      src={`/flags/${c}.svg`}
      alt=""
      aria-hidden="true"
      width={20}
      height={15}
      unoptimized
      onError={() => setFailed(true)}
      className={`inline-block h-[15px] w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 ${className}`}
    />
  );
}
