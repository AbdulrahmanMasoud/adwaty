"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

/** "Notify me when this tool launches" → POST /api/notify. */
export function NotifyForm({
  toolId,
  locale,
  labels,
}: {
  toolId: string;
  locale: string;
  labels: {
    emailPlaceholder: string;
    notify: string;
    notifyDone: string;
    notifyDoneMsg: string;
    notifyFail: string;
    notifyFailMsg: string;
    notifySlow: string;
    notifySlowMsg: string;
  };
}) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const website = new FormData(e.currentTarget).get("website");
    setBusy(true);
    try {
      const res = await fetch("/api/notify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, toolId, locale, website }),
      });
      if (res.ok) {
        toast({
          kind: "success",
          title: labels.notifyDone,
          message: labels.notifyDoneMsg,
        });
        setEmail("");
      } else if (res.status === 429) {
        toast({
          kind: "warn",
          title: labels.notifySlow,
          message: labels.notifySlowMsg,
        });
      } else {
        toast({
          kind: "error",
          title: labels.notifyFail,
          message: labels.notifyFailMsg,
        });
      }
    } catch {
      toast({
        kind: "error",
        title: labels.notifyFail,
        message: labels.notifyFailMsg,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto mt-6 flex max-w-md flex-col gap-2 sm:flex-row"
    >
      {/* honeypot: hidden from people, filled by bots */}
      <input
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />
      <input
        type="email"
        required
        dir="ltr"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={labels.emailPlaceholder}
        aria-label={labels.emailPlaceholder}
        className="fld flex-1 rounded-full! px-5!"
      />
      <button
        disabled={busy}
        className={cn(
          "h-12 rounded-full bg-coral px-6 font-bold text-white hover:brightness-105",
          busy && "cursor-wait opacity-70",
        )}
      >
        {labels.notify}
      </button>
    </form>
  );
}
