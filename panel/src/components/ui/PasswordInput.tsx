"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cx, inputCls } from "@/components/ui/primitives";

// Şifre alanı: sağda erişilebilir "Şifreyi göster / gizle" düğmesi içerir.
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete = "current-password",
  placeholder,
  required,
  minLength,
  maxLength = 200,
  className,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  className?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cx(inputCls, "pr-10", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
        aria-pressed={visible}
        title={visible ? "Şifreyi gizle" : "Şifreyi göster"}
        className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
      >
        <Icon name={visible ? "eyeOff" : "eye"} className="size-4" />
      </button>
    </div>
  );
}
