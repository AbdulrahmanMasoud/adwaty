"use client";

import { useActionState } from "react";
import { cn } from "@/lib/cn";
import {
  addMember,
  changePassword,
  login,
  manageMember,
  saveRule,
  updateName,
  verifyCode,
  type FormState,
} from "./actions";
import { ROLE_HINT, ROLE_LABEL, type Role } from "@/lib/admin/roles";

const field =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 outline-none focus:border-coral focus:ring-2 focus:ring-coral/20";
const label = "mb-1 block text-sm font-bold text-stone-700";
const primary =
  "inline-flex h-11 w-full items-center justify-center rounded-full bg-coral px-5 font-bold text-white transition hover:brightness-105 disabled:opacity-50";

function Errors({ state }: { state: FormState }) {
  const list = state.errors ?? (state.error ? [state.error] : []);
  if (!list.length) return null;
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
    >
      <ul className="list-disc space-y-1 ps-5">
        {list.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </div>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className={label} htmlFor="email">
          الإيميل
        </label>
        <input
          id="email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="username"
          defaultValue={state.email}
          required
          className={field}
        />
      </div>
      <div>
        <label className={label} htmlFor="password">
          الباسورد
        </label>
        <input
          id="password"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          className={field}
        />
      </div>
      <Errors state={state} />
      <button className={primary} disabled={pending}>
        {pending ? "بنتأكد…" : "دخول"}
      </button>
    </form>
  );
}

export function CodeForm({ setup = false }: { setup?: boolean }) {
  const [state, action, pending] = useActionState(verifyCode, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="setup" value={setup ? "1" : "0"} />
      <div>
        <label className={label} htmlFor="code">
          الكود من تطبيق Authenticator
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          dir="ltr"
          required
          autoFocus
          className={cn(field, "text-center text-2xl tracking-[0.4em]")}
        />
      </div>
      <Errors state={state} />
      <button className={primary} disabled={pending}>
        {pending ? "بنتأكد…" : setup ? "فعّل التحقق بخطوتين" : "تأكيد"}
      </button>
    </form>
  );
}

export type RuleFormValues = {
  id: string;
  titleAr: string;
  titleEn: string;
  reviewedAt: string;
  reviewEveryMonths: number;
  effectiveFrom: string;
  sourceTitles: string;
  sourceUrls: string;
  methodAr: string;
  methodEn: string;
  notes: string;
  data: string;
};

export function RuleForm({ v }: { v: RuleFormValues }) {
  const [state, action, pending] = useActionState(saveRule, {});
  // after a submit React resets the form to these: keep what was typed
  const cur = { ...v, ...state.values } as Record<string, string | number>;
  const area = (name: keyof RuleFormValues, rows: number, ltr = false) => (
    <textarea
      id={name}
      name={name}
      rows={rows}
      defaultValue={String(cur[name])}
      dir={ltr ? "ltr" : "auto"}
      spellCheck={false}
      className={cn(field, ltr && "font-mono text-sm")}
    />
  );
  return (
    <form action={action} key={state.n} className="space-y-4">
      <input type="hidden" name="id" value={v.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="titleAr">
            العنوان بالعربي
          </label>
          <input
            id="titleAr"
            name="titleAr"
            defaultValue={cur.titleAr}
            className={field}
          />
        </div>
        <div>
          <label className={label} htmlFor="titleEn">
            العنوان بالإنجليزي
          </label>
          <input
            id="titleEn"
            name="titleEn"
            dir="ltr"
            defaultValue={cur.titleEn}
            className={field}
          />
        </div>
        <div>
          <label className={label} htmlFor="reviewedAt">
            آخر مراجعة
          </label>
          <input
            id="reviewedAt"
            name="reviewedAt"
            type="date"
            defaultValue={cur.reviewedAt}
            className={field}
          />
        </div>
        <div>
          <label className={label} htmlFor="reviewEveryMonths">
            تتراجع كل (شهور)
          </label>
          <input
            id="reviewEveryMonths"
            name="reviewEveryMonths"
            type="number"
            min={1}
            max={60}
            defaultValue={cur.reviewEveryMonths}
            className={field}
          />
        </div>
        <div>
          <label className={label} htmlFor="effectiveFrom">
            سارية من (اختياري)
          </label>
          <input
            id="effectiveFrom"
            name="effectiveFrom"
            type="date"
            defaultValue={cur.effectiveFrom}
            className={field}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="sourceTitles">
            عناوين المصادر (سطر لكل مصدر)
          </label>
          {area("sourceTitles", 5)}
        </div>
        <div>
          <label className={label} htmlFor="sourceUrls">
            روابط المصادر (بنفس الترتيب)
          </label>
          {area("sourceUrls", 5, true)}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="methodAr">
            طريقة الحساب بالعربي (سطر لكل خطوة)
          </label>
          {area("methodAr", 6)}
        </div>
        <div>
          <label className={label} htmlFor="methodEn">
            طريقة الحساب بالإنجليزي (نفس عدد الخطوات)
          </label>
          {area("methodEn", 6)}
        </div>
      </div>

      <div>
        <label className={label} htmlFor="notes">
          ملاحظات للمراجع (مش بتظهر للزوار)
        </label>
        {area("notes", 3)}
      </div>

      <div>
        <label className={label} htmlFor="data">
          القيم (JSON) — نفس الشكل والمفاتيح، الأرقام بس اللي تتغير
        </label>
        {area("data", 18, true)}
      </div>

      <div>
        <label className={label} htmlFor="note">
          إيه اللي اتغير؟ (بيتسجل في السجل)
        </label>
        <input
          id="note"
          name="note"
          maxLength={500}
          defaultValue={state.values?.note ?? ""}
          className={field}
        />
      </div>

      <Errors state={state} />
      <button className={cn(primary, "sm:w-auto")} disabled={pending}>
        {pending ? "بيتحفظ…" : "احفظ"}
      </button>
    </form>
  );
}

/* ================= account & team ================= */

function Ok({ state }: { state: FormState }) {
  return state.ok ? (
    <p
      role="status"
      className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm break-words text-teal-800"
    >
      {state.ok}
    </p>
  ) : null;
}

const smallPrimary =
  "inline-flex h-10 items-center justify-center rounded-xl bg-coral px-4 text-sm font-bold text-white transition hover:bg-coral-dark disabled:opacity-50";

export function PasswordForm({ forced = false }: { forced?: boolean }) {
  const [state, action, pending] = useActionState(changePassword, {});
  const input = (name: string, l: string, auto: string) => (
    <div>
      <label className={label} htmlFor={name}>
        {l}
      </label>
      <input
        id={name}
        name={name}
        type="password"
        dir="ltr"
        autoComplete={auto}
        required
        minLength={name === "current" ? 1 : 12}
        className={field}
      />
    </div>
  );
  return (
    <form action={action} className="max-w-md space-y-4">
      {input(
        "current",
        forced ? "الباسورد المؤقت" : "الباسورد الحالي",
        "current-password",
      )}
      {input("next", "الباسورد الجديد (12 حرف على الأقل)", "new-password")}
      {input("again", "اكتبه تاني", "new-password")}
      <Errors state={state} />
      <Ok state={state} />
      <button className={smallPrimary} disabled={pending}>
        {pending ? "بيتحفظ…" : "غيّر الباسورد"}
      </button>
    </form>
  );
}

/** Shown instead of every page until a temporary password is replaced. */
export function ForcePassword() {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-6">
      <h1 className="mb-2 font-display text-2xl font-black">
        اختار باسورد جديد
      </h1>
      <p className="mb-5 text-stone-500">
        الحساب ده اتعمل بباسورد مؤقت. غيّره الأول علشان تكمل.
      </p>
      <PasswordForm forced />
    </div>
  );
}

export function NameForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(updateName, {});
  return (
    <form action={action} className="flex max-w-md flex-wrap items-end gap-3">
      <div className="min-w-48 flex-1">
        <label className={label} htmlFor="name">
          الاسم اللي بيظهر
        </label>
        <input
          id="name"
          name="name"
          defaultValue={name}
          maxLength={80}
          className={field}
        />
      </div>
      <button className={smallPrimary} disabled={pending}>
        احفظ
      </button>
      <div className="w-full">
        <Errors state={state} />
        <Ok state={state} />
      </div>
    </form>
  );
}

export function AddMemberForm() {
  const [state, action, pending] = useActionState(addMember, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={label} htmlFor="m-email">
            الإيميل
          </label>
          <input
            id="m-email"
            name="email"
            type="email"
            dir="ltr"
            required
            className={field}
          />
        </div>
        <div>
          <label className={label} htmlFor="m-name">
            الاسم
          </label>
          <input id="m-name" name="name" className={field} />
        </div>
        <div>
          <label className={label} htmlFor="m-role">
            الصلاحية
          </label>
          <select
            id="m-role"
            name="role"
            defaultValue="support"
            className={field}
          >
            {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]} — {ROLE_HINT[r]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Errors state={state} />
      <Ok state={state} />
      <button className={smallPrimary} disabled={pending}>
        {pending ? "بيتعمل…" : "ضيف للفريق"}
      </button>
    </form>
  );
}

/** One member's controls; each button posts the same form with its `op`. */
export function MemberControls({
  id,
  role,
  disabled,
  self,
}: {
  id: number;
  role: Role;
  disabled: boolean;
  self: boolean;
}) {
  const [state, action, pending] = useActionState(manageMember, {});
  const op =
    "rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-bold hover:bg-stone-50 disabled:opacity-50";
  if (self)
    return (
      <span className="text-xs text-stone-400">ده إنت — من صفحة حسابي</span>
    );
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          name="role"
          defaultValue={role}
          aria-label="الصلاحية"
          className="h-8 rounded-lg border border-stone-300 bg-white px-2 text-xs font-bold"
        >
          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        <button name="op" value="role" className={op} disabled={pending}>
          غيّر
        </button>
        <button
          name="op"
          value={disabled ? "enable" : "disable"}
          className={op}
          disabled={pending}
        >
          {disabled ? "شغّل الحساب" : "أوقف"}
        </button>
        <button name="op" value="password" className={op} disabled={pending}>
          باسورد مؤقت
        </button>
        <button name="op" value="reset2fa" className={op} disabled={pending}>
          صفّر 2FA
        </button>
        <button name="op" value="signout" className={op} disabled={pending}>
          خروج من الأجهزة
        </button>
      </div>
      <Errors state={state} />
      <Ok state={state} />
    </form>
  );
}
