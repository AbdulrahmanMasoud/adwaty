"use client";

import { useActionState } from "react";
import { cn } from "@/lib/cn";
import { login, saveRule, verifyCode, type FormState } from "./actions";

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
