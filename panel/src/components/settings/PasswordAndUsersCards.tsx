"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button, Card, cx, errorText, ErrorState, Field, inputCls, Loading } from "@/components/ui/primitives";
import { api, type AdminUserItem } from "@/lib/api";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

export function PasswordAndUsersCards() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  return (
    <>
      <Card title="Şifre & Hesap Güvenliği" id="s-password">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">{user?.email}</p>
            <p className="text-xs text-fg-muted">Kendi şifrenizi istediğiniz zaman güncelleyebilirsiniz.</p>
          </div>
          <Link
            href="/change-password"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium hover:bg-surface-2"
          >
            <Icon name="lock" className="size-4" />
            Şifre Değiştir
          </Link>
        </div>
      </Card>

      {isAdmin && <AdminUsersCard />}
    </>
  );
}

function randomTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const arr = globalThis.crypto.getRandomValues(new Uint8Array(12));
  return Array.from(arr, (n) => chars[n % chars.length]).join("");
}

function AdminUsersCard() {
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const list = useAsync(() => api.adminUsers(), []);
  const [selected, setSelected] = useState<AdminUserItem | null>(null);
  const [newPwd, setNewPwd] = useState("");
  const [mustChange, setMustChange] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);

  // Yeni bayi formu
  const [cEmail, setCEmail] = useState("");
  const [cName, setCName] = useState("");
  const [cPwd, setCPwd] = useState("");
  const [cMust, setCMust] = useState(true);

  const savePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await api.adminSetUserPassword({ userId: selected.id, password: newPwd, mustChangePassword: mustChange });
      setMsg(`${selected.email} için şifre güncellendi.`);
      setNewPwd("");
      setSelected(null);
      list.reload();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (u: AdminUserItem) => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await api.adminSetUserPassword({ userId: u.id, isActive: !u.is_active });
      setMsg(`${u.email} ${!u.is_active ? "aktif edildi" : "pasife alındı"}.`);
      list.reload();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };

  const createDealer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await api.adminCreateUser({ email: cEmail.trim(), fullName: cName.trim(), password: cPwd, role: "DEALER", mustChangePassword: cMust });
      setMsg(`Yeni bayi oluşturuldu: ${cEmail.trim()}`);
      setCEmail("");
      setCName("");
      setCPwd("");
      list.reload();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };

  const users = list.data?.users ?? [];

  return (
    <Card title="Bayi & Şifre Yönetimi" id="s-users">
      <p className="mb-4 text-[13px] text-fg-muted">
        Şifresi tanımlanmamış veya şifresini unutmuş bayilere buradan şifre atayabilir, hesapları aktif/pasif yapabilir ve yeni bayi ekleyebilirsiniz.
      </p>

      {list.loading && !list.data ? (
        <Loading rows={3} />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-xs text-fg-muted">
                  <th className="px-3 py-2">Kullanıcı</th>
                  <th className="px-3 py-2">Rol</th>
                  <th className="px-3 py-2">Şifre Durumu</th>
                  <th className="px-3 py-2 text-right">Bakiye</th>
                  <th className="px-3 py-2 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const statusLabel = !u.is_active
                    ? "Pasif"
                    : !u.has_password
                      ? "Şifre yok"
                      : u.must_change_password
                        ? "Değişim bekliyor"
                        : "Aktif";
                  const statusCls = !u.is_active
                    ? "bg-err-soft text-err"
                    : !u.has_password
                      ? "bg-err-soft text-err"
                      : u.must_change_password
                        ? "bg-warn-soft text-warn"
                        : "bg-ok-soft text-ok";
                  return (
                    <tr key={u.id} className="border-b border-line last:border-0">
                      <td className="px-3 py-2">
                        <p className="font-medium">{u.full_name}</p>
                        <p className="font-mono text-xs text-fg-muted">
                          {u.dealer_code ? `#${u.dealer_code} · ` : ""}
                          {u.email}
                        </p>
                        {u.has_reset_request && (
                          <span className="mt-1 inline-block rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-medium text-warn">
                            Sıfırlama talebi
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {u.role === "VIEWER" ? (
                          <span className="rounded-full bg-surface-2 px-2 py-0.5 font-sans text-xs font-medium text-fg-muted">
                            İzleyici
                          </span>
                        ) : (
                          u.role
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className={cx("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", statusCls)}>
                          {statusLabel}
                        </span>
                      </td>
                      <td className="num px-3 py-2 text-right">{money(u.balance, lang)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <div className="inline-flex gap-1.5">
                          {u.id === user?.id ? (
                            <Link
                              href="/change-password"
                              className="inline-flex h-8 items-center rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-medium hover:bg-surface-2"
                            >
                              Kendi Şifrem
                            </Link>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setSelected(u);
                                setNewPwd(randomTempPassword());
                                setMustChange(true);
                              }}
                            >
                              {u.has_password ? "Şifre Sıfırla" : "Şifre Belirle"}
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => void toggleActive(u)} disabled={busy || u.id === user?.id}>
                            {u.is_active ? "Pasif Yap" : "Aktif Et"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selected && (
            <form onSubmit={savePwd} className="space-y-3 rounded-lg border border-accent/50 bg-accent-soft/30 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Şifre Belirle: <span className="font-mono">{selected.email}</span></p>
                <button type="button" onClick={() => setSelected(null)} className="text-xs text-fg-muted hover:text-fg">Vazgeç</button>
              </div>
              <Field id="adm-new-pwd" label="Yeni şifre" hint="Göz simgesiyle kontrol edebilir veya otomatik şifreyi kopyalayıp bayiye iletebilirsiniz.">
                <PasswordInput id="adm-new-pwd" value={newPwd} onChange={setNewPwd} autoComplete="new-password" required minLength={8} />
              </Field>
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                <input type="checkbox" checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} />
                İlk girişte bayiyi kendi şifresini değiştirmeye yönlendir
              </label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" size="sm" disabled={busy || newPwd.length < 8}>Şifreyi Kaydet</Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setNewPwd(randomTempPassword())}>Rastgele Üret</Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(newPwd).then(() => setMsg("Şifre panoya kopyalandı.")).catch(() => undefined);
                  }}
                >
                  Kopyala
                </Button>
              </div>
            </form>
          )}

          <form onSubmit={createDealer} className="space-y-3 rounded-lg border border-line bg-surface-2 p-3.5">
            <p className="text-sm font-semibold">Yeni Bayi Ekle</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id="nu-name" label="Ad Soyad / Bayi Adı">
                <input id="nu-name" required value={cName} onChange={(e) => setCName(e.target.value)} className={inputCls} />
              </Field>
              <Field id="nu-email" label="E-posta">
                <input id="nu-email" type="email" required value={cEmail} onChange={(e) => setCEmail(e.target.value)} className={inputCls} />
              </Field>
              <Field id="nu-pwd" label="Geçici Şifre">
                <PasswordInput id="nu-pwd" required minLength={8} value={cPwd} onChange={setCPwd} autoComplete="new-password" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-xs text-fg-muted">
              <input type="checkbox" checked={cMust} onChange={(e) => setCMust(e.target.checked)} />
              İlk girişte şifre değişimini zorunlu kıl
            </label>
            <Button type="submit" variant="primary" size="sm" disabled={busy}>Bayi Oluştur</Button>
          </form>

          {msg && <p className="text-xs text-ok">{msg}</p>}
          {err !== null && <p role="alert" className="text-xs text-err">{errorText(t, err)}</p>}
        </div>
      )}
    </Card>
  );
}
