"use client";

import { useT } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Field, inputCls } from "@/components/ui/primitives";
import { isValidIntl, isValidTr, maskIntl, maskTr, normalizeIntl, normalizeTr } from "@/lib/phone";

// Kontrollü numara alanı. value: ekranda görünen (maskeli) metin. Doğrulama hatası alan bir kez
// dokunulduktan (touched) sonra gösterilir.
export function PhoneInput({
  id,
  mode,
  dial,
  value,
  onChange,
  touched,
  onBlur,
}: {
  id: string;
  mode: "tr" | "intl";
  dial?: string | null;
  value: string;
  onChange: (v: string) => void;
  touched: boolean;
  onBlur: () => void;
}) {
  const t = useT();
  const valid = phoneValid(mode, value, dial ?? null);
  const hasInput = value.replace(/\D/g, "").length > 0;
  const showErr = touched && hasInput && !valid;
  const err = showErr ? (mode === "tr" ? t("phone.trInvalid") : t("phone.intlInvalid", { dial: dial ?? "" })) : null;
  const hint = mode === "tr" ? t("phone.trHint") : t("phone.intlHint", { dial: dial ?? "" });
  return (
    <Field id={id} label={t("phone.trLabel")} hint={hint} error={err}>
      <div className="relative">
        <Icon name={mode === "tr" ? "phone" : "globe"} className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={value}
          placeholder={mode === "tr" ? "05XX XXX XX XX" : `+${dial ?? ""}…`}
          onChange={(e) => onChange(mode === "tr" ? maskTr(e.target.value) : maskIntl(e.target.value, dial ?? null))}
          onBlur={onBlur}
          aria-invalid={showErr}
          aria-describedby={err ? `${id}-err` : `${id}-hint`}
          className={`${inputCls} num pl-9 pr-9 tracking-wide`}
        />
        {valid && (
          <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full bg-ok-soft text-ok">
            <Icon name="check" className="size-3.5" />
          </span>
        )}
        {showErr && (
          <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full bg-err-soft text-err">
            <Icon name="x" className="size-3.5" />
          </span>
        )}
      </div>
    </Field>
  );
}

export function phoneValid(mode: "tr" | "intl", v: string, dial: string | null) {
  return mode === "tr" ? isValidTr(v) : isValidIntl(v, dial);
}

export function phoneNormalized(mode: "tr" | "intl", v: string) {
  return mode === "tr" ? normalizeTr(v) : normalizeIntl(v);
}
