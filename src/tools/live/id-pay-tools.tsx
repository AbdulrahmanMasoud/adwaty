"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Download, RefreshCw, Shuffle } from "lucide-react";
import { Segmented } from "@/components/ui/choice";
import { TextArea, TextField, Toggle } from "@/components/ui/fields";
import { AlertBox } from "@/components/ui/toast";
import { useTool } from "@/components/tools/tool-context";
import { fill, formatDecimal, intlLocale } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { saveFile } from "@/tools/engine/files";
import {
  checkCnpj,
  checkCpf,
  checkCurp,
  checkDni,
  dniLetter,
  makeCnpj,
  makeCpf,
  makeDni,
} from "@/tools/engine/ids";
import { EG_GOVS, readEgyptId } from "@/tools/engine/labor";
import {
  isVpa,
  normalizePixKey,
  pixPayload,
  readPix,
  upiLink,
  type PixKeyKind,
} from "@/tools/engine/pay-qr";
import { btn, CopyButton, Num, OutputRow, Panel } from "./shared";

/* ---------- shared pieces ---------- */

type Reason = "length" | "format" | "repeated" | "digits" | "state" | "date";

function Verdict({
  ok,
  reason,
  expected,
  children,
}: {
  ok: boolean;
  reason?: Reason;
  expected?: string;
  children?: ReactNode;
}) {
  const { t } = useTool();
  const v = t.idCheck;
  return (
    <div aria-live="polite" className="space-y-3">
      {ok ? (
        <AlertBox kind="success" title={v.valid} message={v.validMsg} />
      ) : (
        <AlertBox
          kind="error"
          title={v.invalid}
          message={
            reason === "digits" && expected
              ? fill(v.reasons.digits, { x: expected })
              : v.reasons[reason ?? "format"]
          }
        />
      )}
      {children}
    </div>
  );
}

function Generator({ make, note }: { make: () => string; note: string }) {
  const { t } = useTool();
  const [list, setList] = useState<string[]>([]);
  return (
    <Panel>
      <p className="font-bold">{t.idCheck.generate}</p>
      <p className="text-sm text-stone-500">{note}</p>
      <button
        type="button"
        className={btn()}
        onClick={() => setList(Array.from({ length: 5 }, make))}
      >
        <Shuffle className="size-4" aria-hidden="true" /> {t.idCheck.make5}
      </button>
      {list.length > 0 && (
        <>
          <pre
            dir="ltr"
            className="rounded-2xl bg-stone-50 p-3 font-mono text-sm leading-7"
          >
            {list.join("\n")}
          </pre>
          <CopyButton text={list.join("\n")} />
        </>
      )}
    </Panel>
  );
}

/* ================= CPF / CNPJ ================= */

export function CpfCnpj() {
  const { t } = useTool();
  const c = t.cpfCnpj;
  const [kind, setKind] = useState<"cpf" | "cnpj">("cpf");
  const [value, setValue] = useState("");
  const [alpha, setAlpha] = useState(false);
  const r = value.trim()
    ? kind === "cpf"
      ? checkCpf(value)
      : checkCnpj(value)
    : null;
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <Segmented
          label=""
          value={kind}
          onChange={(k) => {
            setKind(k);
            setValue("");
          }}
          options={[
            { value: "cpf", label: "CPF" },
            { value: "cnpj", label: "CNPJ" },
          ]}
        />
        <TextField
          label={kind === "cpf" ? c.cpf : c.cnpj}
          dir="ltr"
          inputMode={kind === "cpf" ? "numeric" : "text"}
          autoCapitalize="characters"
          placeholder={kind === "cpf" ? "000.000.000-00" : "00.000.000/0000-00"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {r && (
          <Verdict
            ok={r.ok}
            reason={r.ok ? undefined : r.reason}
            expected={r.ok ? undefined : r.expected}
          >
            {r.ok && "region" in r && (
              <>
                <OutputRow label={c.formatted} value={r.formatted} />
                <OutputRow label={c.region} value={r.region} />
              </>
            )}
            {r.ok && "branch" in r && (
              <>
                <OutputRow label={c.formatted} value={r.formatted} />
                <OutputRow
                  label={c.branch}
                  value={
                    r.branch === "0001" ? `${r.branch} · ${c.head}` : r.branch
                  }
                />
                {r.alpha && (
                  <p className="text-sm text-stone-500">{c.alphaNote}</p>
                )}
              </>
            )}
          </Verdict>
        )}
        <p className="text-sm text-stone-500">
          {kind === "cnpj" ? c.cnpjHint : c.cpfHint}
        </p>
      </Panel>
      <div className="space-y-4">
        {kind === "cnpj" && (
          <Panel>
            <Toggle label={c.alpha} checked={alpha} onChange={setAlpha} />
          </Panel>
        )}
        <Generator
          make={kind === "cpf" ? makeCpf : () => makeCnpj(alpha)}
          note={t.idCheck.testOnly}
        />
      </div>
    </div>
  );
}

/* ================= CURP ================= */

export function CurpValidator() {
  const { t, locale } = useTool();
  const c = t.curpValidator;
  const [value, setValue] = useState("");
  const r = value.trim() ? checkCurp(value) : null;
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <TextField
          label="CURP"
          dir="ltr"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="HEGG560427MVZRRL04"
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
        />
        {r && (
          <Verdict
            ok={r.ok}
            reason={r.ok ? undefined : r.reason}
            expected={r.ok ? undefined : r.expected}
          >
            {r.ok && (
              <>
                <OutputRow
                  label={c.birth}
                  value={new Intl.DateTimeFormat(intlLocale(locale), {
                    dateStyle: "long",
                    timeZone: "UTC",
                  }).format(r.birth)}
                  dir="auto"
                />
                <OutputRow label={c.sex} value={c.sexes[r.sex]} dir="auto" />
                <OutputRow label={c.state} value={r.state} />
              </>
            )}
          </Verdict>
        )}
      </Panel>
      <Panel>
        <p className="text-sm text-stone-500">{c.hint}</p>
        <a
          className="font-bold text-coral underline"
          href="https://www.gob.mx/curp/"
          target="_blank"
          rel="noopener noreferrer"
        >
          gob.mx/curp
        </a>
      </Panel>
    </div>
  );
}

/* ================= DNI / NIE ================= */

export function DniNie() {
  const { t } = useTool();
  const d = t.dniNie;
  const [value, setValue] = useState("");
  const [nie, setNie] = useState(false);
  const clean = value.toUpperCase().replace(/[\s.-]/g, "");
  const letter = dniLetter(clean);
  const r = clean && !letter ? checkDni(clean) : null;
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <TextField
          label={d.number}
          dir="ltr"
          autoCapitalize="characters"
          placeholder="12345678Z · X1234567L"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {letter && (
          <div aria-live="polite" className="space-y-2">
            <p className="text-sm text-stone-500">{d.letterFor}</p>
            <p dir="ltr" className="font-display text-4xl font-black">
              {clean}
              <span className="text-coral">{letter}</span>
            </p>
          </div>
        )}
        {r && (
          <Verdict
            ok={r.ok}
            reason={r.ok ? undefined : r.reason}
            expected={r.ok ? undefined : r.expected}
          >
            {r.ok && (
              <OutputRow
                label={d.kind}
                value={r.kind === "nie" ? d.nie : d.dni}
                dir="auto"
              />
            )}
          </Verdict>
        )}
        <p className="text-sm text-stone-500">{d.hint}</p>
      </Panel>
      <div className="space-y-4">
        <Panel>
          <Toggle label={d.makeNie} checked={nie} onChange={setNie} />
        </Panel>
        <Generator make={() => makeDni(nie)} note={t.idCheck.testOnly} />
      </div>
    </div>
  );
}

/* ================= QR preview shared by Pix and UPI ================= */

function QrBox({
  payload,
  file,
  caption,
}: {
  payload: string;
  file: string;
  caption?: string;
}) {
  const { t } = useTool();
  const [url, setUrl] = useState("");
  useEffect(() => {
    let cancelled = false;
    if (!payload) return;
    import("qrcode").then((QR) =>
      QR.toDataURL(payload, {
        width: 720,
        margin: 3,
        errorCorrectionLevel: "M",
        color: { dark: "#1C1917" },
      }).then((u) => !cancelled && setUrl(u)),
    );
    return () => {
      cancelled = true;
    };
  }, [payload]);
  if (!payload || !url)
    return (
      <div className="grid aspect-square place-items-center rounded-3xl border-2 border-dashed border-stone-200 p-6 text-center text-stone-400">
        {t.payQr.empty}
      </div>
    );
  return (
    <div className="space-y-3">
      <div className="rounded-3xl border border-stone-200 bg-white p-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated QR data URL */}
        <img src={url} alt={t.payQr.alt} className="mx-auto w-full max-w-72" />
        {caption && <p className="mt-2 font-bold">{caption}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn(true)}
          onClick={async () => saveFile(await (await fetch(url)).blob(), file)}
        >
          <Download className="size-4" aria-hidden="true" /> {t.payQr.download}
        </button>
        <CopyButton text={payload} primary={false} label={t.payQr.copyCode} />
      </div>
    </div>
  );
}

/* ================= Pix ================= */

export function PixQr() {
  const { t, locale } = useTool();
  const p = t.pixQr;
  const [tab, setTab] = useState<"make" | "check">("make");
  const [kind, setKind] = useState<PixKeyKind>("cpf");
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const k = key.trim() ? normalizePixKey(key, kind) : "";
  const keyOk =
    !k ||
    (kind === "cpf" && checkCpf(k).ok) ||
    (kind === "cnpj" && checkCnpj(k).ok) ||
    (kind === "phone" && /^\+\d{12,13}$/.test(k)) ||
    (kind === "email" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k)) ||
    (kind === "random" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(k));
  const payload =
    k && keyOk && name.trim() && city.trim()
      ? pixPayload({
          key: k,
          name,
          city,
          amount: amount === "" ? undefined : amount,
          message,
        })
      : "";
  const read = code.trim() ? readPix(code) : null;
  return (
    <div className="mt-8 space-y-5">
      <Segmented
        label=""
        value={tab}
        onChange={setTab}
        options={[
          { value: "make", label: p.make },
          { value: "check", label: p.check },
        ]}
      />
      {tab === "make" ? (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
          <Panel>
            <Segmented
              label={p.keyType}
              value={kind}
              onChange={setKind}
              options={(
                ["cpf", "cnpj", "phone", "email", "random"] as const
              ).map((v) => ({ value: v, label: p.kinds[v] }))}
            />
            <TextField
              label={p.key}
              dir="ltr"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            {!keyOk && <AlertBox kind="warn" title={p.badKey} />}
            <TextField
              label={p.name}
              dir="ltr"
              maxLength={25}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <TextField
              label={p.city}
              dir="ltr"
              maxLength={15}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Num
              label={p.amount}
              value={amount}
              onChange={setAmount}
              step={1}
              decimal
              unit="R$"
            />
            <TextField
              label={p.message}
              dir="auto"
              maxLength={72}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <p className="text-sm text-stone-500">{p.hint}</p>
          </Panel>
          <QrBox
            payload={payload}
            file="pix-qr.png"
            caption={
              amount ? `R$ ${formatDecimal(locale, amount, 2)}` : undefined
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          <TextArea
            label={p.paste}
            dir="ltr"
            rows={6}
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Panel>
            {!read ? (
              code.trim() ? (
                <AlertBox kind="error" title={p.notPix} />
              ) : (
                <p className="text-stone-400">{p.pasteHint}</p>
              )
            ) : (
              <div aria-live="polite" className="space-y-3">
                {read.crcOk ? (
                  <AlertBox kind="success" title={p.intact} />
                ) : (
                  <AlertBox
                    kind="error"
                    title={p.broken}
                    message={p.brokenMsg}
                  />
                )}
                {read.name && (
                  <OutputRow label={p.receiver} value={read.name} />
                )}
                {read.city && <OutputRow label={p.city} value={read.city} />}
                <OutputRow
                  label={p.amount}
                  value={
                    read.amount !== null
                      ? `R$ ${formatDecimal(locale, read.amount, 2)}`
                      : p.open
                  }
                  dir="auto"
                />
                {read.key && <OutputRow label={p.key} value={read.key} />}
                {read.url && <OutputRow label={p.dynamic} value={read.url} />}
                {read.message && (
                  <OutputRow
                    label={p.message}
                    value={read.message}
                    dir="auto"
                  />
                )}
                <p className="text-sm text-stone-500">{p.trust}</p>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}

/* ================= UPI ================= */

export function UpiQr() {
  const { t, locale } = useTool();
  const u = t.upiQr;
  const [vpa, setVpa] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState<number | "">("");
  const [note, setNote] = useState("");
  const ok = isVpa(vpa);
  const link = ok
    ? upiLink({ vpa, name, amount: amount === "" ? undefined : amount, note })
    : "";
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
      <Panel>
        <TextField
          label={u.vpa}
          dir="ltr"
          placeholder="name@okhdfcbank"
          autoCapitalize="none"
          value={vpa}
          onChange={(e) => setVpa(e.target.value.trim())}
        />
        {vpa && !ok && <AlertBox kind="warn" title={u.badVpa} />}
        <TextField
          label={u.name}
          dir="auto"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Num
          label={u.amount}
          value={amount}
          onChange={setAmount}
          step={10}
          decimal
          unit="₹"
        />
        <TextField
          label={u.note}
          dir="auto"
          maxLength={80}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {link && <OutputRow label={u.link} value={link} />}
        <p className="text-sm text-stone-500">{u.hint}</p>
      </Panel>
      <QrBox
        payload={link}
        file="upi-qr.png"
        caption={amount ? `₹ ${formatDecimal(locale, amount, 2)}` : undefined}
      />
    </div>
  );
}

/* ================= What's my IP ================= */

type IpInfo = { ip: string | null; country: string | null };

const flag = (cc: string) =>
  String.fromCodePoint(
    ...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );

const noop = () => () => {};

export function MyIp() {
  const { t, locale } = useTool();
  const m = t.myIp;
  const [info, setInfo] = useState<IpInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [n, setN] = useState(0);
  const client = useSyncExternalStore(
    noop,
    () =>
      JSON.stringify({
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        lang: navigator.language,
        w: screen.width,
        h: screen.height,
        ua: navigator.userAgent,
      }),
    () => "",
  );
  const env = client
    ? (JSON.parse(client) as {
        tz: string;
        lang: string;
        w: number;
        h: number;
        ua: string;
      })
    : null;
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ip", { cache: "no-store" })
      .then((r) => r.json() as Promise<IpInfo>)
      .then((d) => {
        if (cancelled) return;
        setInfo(d);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [n]);
  const country =
    info?.country &&
    new Intl.DisplayNames([intlLocale(locale)], { type: "region" }).of(
      info.country,
    );
  const v6 = info?.ip?.includes(":");
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel className="text-center">
        <p className="text-sm text-stone-500">{m.your}</p>
        <p
          dir="ltr"
          aria-live="polite"
          className={cn(
            "font-display font-black break-all",
            v6 ? "text-2xl" : "text-4xl",
          )}
        >
          {failed ? "—" : info ? (info.ip ?? "—") : "…"}
        </p>
        {info?.ip && (
          <p className="text-sm text-stone-500">{v6 ? "IPv6" : "IPv4"}</p>
        )}
        {country && (
          <p className="text-lg font-bold">
            <span aria-hidden="true">{flag(info!.country!)} </span>
            {country}
          </p>
        )}
        <div className="flex justify-center gap-2">
          {info?.ip && <CopyButton text={info.ip} />}
          <button
            type="button"
            className={btn()}
            onClick={() => setN((x) => x + 1)}
          >
            <RefreshCw className="size-4" aria-hidden="true" /> {m.refresh}
          </button>
        </div>
        {failed && <AlertBox kind="warn" title={m.failed} />}
      </Panel>
      <Panel>
        <p className="font-bold">{m.device}</p>
        {env && (
          <>
            <OutputRow label={m.timezone} value={env.tz} />
            <OutputRow label={m.language} value={env.lang} />
            <OutputRow label={m.screen} value={`${env.w} × ${env.h}`} />
            <OutputRow label={m.agent} value={env.ua} />
          </>
        )}
        <p className="text-sm text-stone-500">{m.hint}</p>
      </Panel>
    </div>
  );
}

/* ================= Egyptian national ID ================= */

export function EgyptNationalId() {
  const { t, locale } = useTool();
  const c = t.egyptNationalId;
  const [value, setValue] = useState("");
  const today = useSyncExternalStore(
    noop,
    () => new Date().toISOString().slice(0, 10),
    () => "",
  );
  const r = value.trim() ? readEgyptId(value, today || undefined) : null;
  let details: ReactNode = null;
  if (r?.ok) {
    const { y, m, d } = r.birth;
    const born = Date.UTC(y, m - 1, d);
    const birth = new Intl.DateTimeFormat(intlLocale(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(born);
    let age: number | null = null;
    if (today) {
      const [ty, tm, td] = today.split("-").map(Number);
      age = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
    }
    details = (
      <>
        <OutputRow label={c.birth} value={birth} dir="auto" />
        {age !== null && (
          <OutputRow
            label={c.age}
            value={fill(c.years, { n: formatDecimal(locale, age) })}
            dir="auto"
          />
        )}
        <OutputRow
          label={c.gov}
          value={EG_GOVS[r.gov][locale === "ar" ? "ar" : "en"]}
          dir="auto"
        />
        <OutputRow
          label={c.gender}
          value={r.male ? c.male : c.female}
          dir="auto"
        />
      </>
    );
  }
  return (
    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-2">
      <Panel>
        <TextField
          label={c.number}
          dir="ltr"
          inputMode="numeric"
          placeholder="29001011234567"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {r && !r.ok && (
          <AlertBox
            kind="error"
            title={c.invalid}
            message={c.reasons[r.reason]}
          />
        )}
        <p className="text-sm text-stone-500">{c.hint}</p>
      </Panel>
      <div aria-live="polite" className="space-y-4">
        {r?.ok && (
          <Panel>
            {details}
            <p className="text-sm text-stone-500">{c.caveat}</p>
          </Panel>
        )}
        <Panel>
          <p className="font-bold">{c.layoutTitle}</p>
          <p className="text-sm leading-7 text-stone-600">{c.layout}</p>
        </Panel>
      </div>
    </div>
  );
}
