"use client";

import { forwardRef, useEffect, useRef } from "react";
import type { TxStatus } from "@/lib/api";
import { ApiFailure } from "@/lib/api";
import type { DictKey } from "@/i18n/dict";
import { useT } from "@/components/providers/Prefs";
import { Icon, type IconName } from "./Icon";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-accent text-accent-fg hover:bg-accent-hover",
        variant === "secondary" && "border border-line-strong bg-surface text-fg hover:bg-surface-2",
        variant === "ghost" && "text-fg-muted hover:bg-surface-2 hover:text-fg",
        variant === "danger" && "border border-err text-err hover:bg-err-soft",
        className
      )}
      {...rest}
    />
  );
});

export function Card({
  title,
  action,
  children,
  className,
  bodyClass = "p-4 sm:p-5",
  id,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
  id?: string;
}) {
  return (
    <section aria-labelledby={title && id ? `${id}-h` : undefined} className={cx("rounded-lg border border-line bg-surface", className)}>
      {title && (
        <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-2 sm:px-5">
          <h2 id={id ? `${id}-h` : undefined} className="text-[15px] font-semibold">
            {title}
          </h2>
          {action}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-fg-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const STATUS_STYLE: Record<TxStatus, { cls: string; icon: IconName }> = {
  SUCCESS: { cls: "bg-ok-soft text-ok", icon: "check" },
  FAILED: { cls: "bg-err-soft text-err", icon: "undo" },
  UNKNOWN_PENDING: { cls: "bg-warn-soft text-warn", icon: "alert" },
  PENDING: { cls: "bg-info-soft text-info", icon: "clock" },
};

export function StatusBadge({ status }: { status: TxStatus }) {
  const t = useT();
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.PENDING;
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", s.cls)}>
      <Icon name={s.icon} className="size-3.5" />
      {t(`status.${status}` as DictKey)}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("skeleton", className ?? "h-4 w-full")} />;
}

export function Loading({ rows = 4, label }: { rows?: number; label?: string }) {
  const t = useT();
  return (
    <div role="status" aria-live="polite" className="space-y-3 py-2">
      <span className="sr-only">{label ?? t("common.loading")}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={i % 2 ? "h-4 w-4/5" : "h-4 w-full"} />
      ))}
    </div>
  );
}

export function Empty({ text, icon = "list" }: { text: string; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-fg-muted">
      <Icon name={icon} className="size-6 text-fg-subtle" />
      <p>{text}</p>
    </div>
  );
}

export function errorText(t: ReturnType<typeof useT>, e: unknown): string {
  const code = e instanceof ApiFailure ? e.code : "INTERNAL_ERROR";
  const key = `err.${code}` as DictKey;
  const s = t(key);
  if (s !== key) return s;
  if (e instanceof ApiFailure && e.message && e.message !== code && !e.message.startsWith("HTTP_")) {
    return e.message;
  }
  return t("err.generic", { code });
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 py-8 text-center">
      <Icon name="alert" className="size-6 text-err" />
      <div>
        <p className="font-medium">{t("common.error")}</p>
        <p className="mt-1 text-fg-muted">{error instanceof ApiFailure && error.code !== "NETWORK" ? errorText(t, error) : t("common.errorHint")}</p>
      </div>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className="flex items-center gap-1 text-[13px] text-err">
          <Icon name="alert" className="size-3.5" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-fg-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const inputCls =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-fg placeholder:text-fg-subtle aria-[invalid=true]:border-err";

export function Modal({
  open,
  onClose,
  title,
  children,
  labelId,
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  labelId: string;
  dismissable?: boolean;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelId}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      className="m-auto w-[min(92vw,460px)] rounded-xl border border-line bg-surface p-0"
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 id={labelId} className="text-lg font-semibold">
              {title}
            </h2>
            {dismissable && (
              <button type="button" onClick={onClose} className="rounded-md p-1 text-fg-muted hover:bg-surface-2" aria-label={t("common.close")}>
                <Icon name="close" />
              </button>
            )}
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Chip({
  active,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cx(
        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-fg-muted hover:text-fg"
      )}
      {...rest}
    >
      {active && <Icon name="check" className="size-3.5" />}
      {children}
    </button>
  );
}
