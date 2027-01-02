"use client";

import { usePrefs } from "@/components/providers/Prefs";
import { LANG_META, LANGS, type Lang } from "@/i18n/dict";
import { cx } from "@/components/ui/primitives";

export function LangSwitcher({ className }: { className?: string }) {
  const { lang, setLang, t } = usePrefs();
  return (
    <label className={cx("inline-flex items-center", className)}>
      <span className="sr-only">{t("set.language")}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        aria-label={t("set.language")}
        className="h-8 max-w-[126px] cursor-pointer rounded-lg border border-line bg-surface px-2 text-xs font-medium text-fg hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
      >
        {LANGS.map((code) => (
          <option key={code} value={code}>
            {LANG_META[code].native}
          </option>
        ))}
      </select>
    </label>
  );
}
