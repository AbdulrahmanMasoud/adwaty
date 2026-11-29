"use client";

import { useState, type FormEvent } from "react";
import { useToast } from "@/components/ui/toast";

/** "Notify me when this tool launches". Wired to /api/notify in the DB step. */
export function NotifyForm({
  toolId,
  labels,
}: {
  toolId: string;
  labels: {
    emailPlaceholder: string;
    notify: string;
    notifyDone: string;
    notifyDoneMsg: string;
  };
}) {
  const toast = useToast();
  const [email, setEmail] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    // TODO(db step): POST /api/notify { toolId, email }
    void toolId;
    toast({
      kind: "success",
      title: labels.notifyDone,
      message: labels.notifyDoneMsg,
    });
    setEmail("");
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto mt-6 flex max-w-md flex-col gap-2 sm:flex-row"
    >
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
      <button className="h-12 rounded-full bg-coral px-6 font-bold text-white hover:brightness-105">
        {labels.notify}
      </button>
    </form>
  );
}
