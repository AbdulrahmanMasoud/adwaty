"use client";

import { useState, type FormEvent } from "react";
import { Flag } from "lucide-react";
import { useToast } from "@/components/ui/toast";

type Field = { label: string; value: string };

const text = (el: Element | null | undefined) =>
  (el as HTMLElement | null)?.innerText?.replace(/\s+/g, " ").trim() ?? "";

/**
 * What the tool shows right now: every labelled field with its value, and
 * the results panel's text. Read from the page, so it works for every
 * calculator without each one wiring it up.
 */
function snapshot(): { inputs: Field[]; results: string } {
  const root = document.querySelector("[data-tool-root]");
  if (!root) return { inputs: [], results: "" };
  const inputs: Field[] = [];
  const seen = new Set<Element>();
  const labelFor = (id: string) =>
    text(root.querySelector(`label[for="${CSS.escape(id)}"]`));

  for (const el of root.querySelectorAll(
    'input, textarea, button[aria-haspopup="listbox"], [role="radiogroup"]',
  )) {
    if (seen.has(el) || el.closest("[data-report-form]")) continue;
    seen.add(el);
    if (el.matches('[role="radiogroup"]')) {
      const by = el.getAttribute("aria-labelledby");
      const label = by ? text(document.getElementById(by)) : "";
      const value = text(el.querySelector('[aria-checked="true"]'));
      inputs.push({ label, value });
    } else if (el.matches("button")) {
      inputs.push({ label: labelFor(el.id), value: text(el) });
    } else {
      const input = el as HTMLInputElement;
      if (input.type === "file" || input.type === "hidden") continue;
      const label =
        text(input.labels?.[0]) || input.getAttribute("aria-label") || "";
      const value =
        input.type === "checkbox" ? (input.checked ? "✓" : "✗") : input.value;
      inputs.push({ label, value });
    }
  }
  const results = text(root.querySelector("[aria-live]")).slice(0, 4000);
  return { inputs: inputs.filter((f) => f.label || f.value), results };
}

export function CalcReport({
  toolId,
  locale,
  t,
}: {
  toolId: string;
  locale: string;
  t: {
    reportOpen: string;
    reportTitle: string;
    reportHelp: string;
    reportMessage: string;
    reportMessagePh: string;
    reportEmail: string;
    reportAttached: string;
    reportSend: string;
    reportCancel: string;
    reportDone: string;
    reportDoneMsg: string;
    reportFail: string;
    reportFailMsg: string;
    reportSlow: string;
    reportSlowMsg: string;
  };
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [snap, setSnap] = useState<ReturnType<typeof snapshot> | null>(null);

  function start() {
    setSnap(snapshot());
    setOpen(true);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const website = new FormData(e.currentTarget).get("website");
    // take the snapshot again: they may have changed the numbers meanwhile
    const s = snapshot();
    setBusy(true);
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          toolId,
          locale,
          message,
          email,
          website,
          ...s,
        }),
      });
      if (res.ok) {
        toast({
          kind: "success",
          title: t.reportDone,
          message: t.reportDoneMsg,
        });
        setOpen(false);
        setMessage("");
      } else if (res.status === 429) {
        toast({ kind: "warn", title: t.reportSlow, message: t.reportSlowMsg });
      } else {
        toast({ kind: "error", title: t.reportFail, message: t.reportFailMsg });
      }
    } catch {
      toast({ kind: "error", title: t.reportFail, message: t.reportFailMsg });
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={start}
        className="mt-5 inline-flex items-center gap-2 rounded-full border border-stone-300 px-4 py-2 text-sm font-bold text-stone-700 hover:border-coral hover:text-coral"
      >
        <Flag className="size-4" aria-hidden="true" />
        {t.reportOpen}
      </button>
    );

  return (
    <form
      data-report-form
      onSubmit={submit}
      className="mt-5 space-y-3 rounded-2xl bg-stone-50 p-4"
    >
      <p className="font-bold">{t.reportTitle}</p>
      <p className="text-sm text-stone-500">{t.reportHelp}</p>
      <label className="block">
        <span className="fld-label">{t.reportMessage}</span>
        <textarea
          required
          minLength={3}
          maxLength={2000}
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t.reportMessagePh}
          className="fld w-full"
          dir="auto"
        />
      </label>
      <label className="block">
        <span className="fld-label">{t.reportEmail}</span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="fld w-full"
          dir="ltr"
          autoComplete="email"
        />
      </label>
      {/* honeypot */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />
      {snap && (snap.inputs.length > 0 || snap.results) && (
        <details className="text-sm text-stone-600">
          <summary className="cursor-pointer">{t.reportAttached}</summary>
          <ul className="mt-2 space-y-1">
            {snap.inputs.map((f, i) => (
              <li key={i} dir="auto">
                <span className="text-stone-500">{f.label}:</span> {f.value}
              </li>
            ))}
          </ul>
          {snap.results && (
            <p className="mt-2 whitespace-pre-line" dir="auto">
              {snap.results}
            </p>
          )}
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-coral px-5 py-2 font-bold text-white disabled:opacity-60"
        >
          {t.reportSend}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full px-4 py-2 font-bold text-stone-600"
        >
          {t.reportCancel}
        </button>
      </div>
    </form>
  );
}
