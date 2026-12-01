"use client";
// Try before you sign up: enter your website, watch Maya learn your business, see real leads.
// Doing anything with a lead (reveal the contact, write the email, mark it) asks you to create an account;
// the analysis and the leads you saw carry over into it.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Prospect } from "@/lib/gtm/prospect";
import type { TeamState } from "@/lib/agents/team";

type Phase = "idle" | "reading" | "leads" | "blocked" | "error";
const STEPS = [
  ["Your website", "We learn your product, customers and pricing."],
  ["Your buyers", "The ideal customer and the people to contact."],
  ["Your first leads", "Companies showing a buying signal right now."],
  ["Launch", "Create your account, connect your mailbox, go."],
] as const;

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

export default function Start() {
  const [input, setInput] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [t, setT] = useState<TeamState | null>(null);
  const [leads, setLeads] = useState<Prospect[] | null>(null);
  const [leadErr, setLeadErr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gate, setGate] = useState<string | null>(null); // why the sign-up modal is open
  const previewed = useRef(false);
  const started = useRef<string | null>(null); // the URL already sent for reading (dev StrictMode runs effects twice)

  const begin = useCallback(async (raw: string) => {
    const u = raw.trim();
    if (!u || started.current === u) return;
    started.current = u;
    setUrl(u);
    setPhase("reading");
    setError(null);
    window.history.replaceState(null, "", `/start?url=${encodeURIComponent(u)}`);
    const r = await fetch("/api/team", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ setupUrl: u, player: "there", quick: true }) }).catch(() => null);
    if (r?.status === 403) return setPhase("blocked");
    if (!r?.ok) {
      const j = await r?.json().catch(() => ({}));
      setError((j as { error?: string })?.error || "We couldn't read that website. Check the address and try again.");
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    const u = new URLSearchParams(window.location.search).get("url");
    if (u) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from the landing page's website box
      setInput(u);
      void begin(u);
    }
  }, [begin]);

  // Poll what Maya has learned so far.
  useEffect(() => {
    if (!url || phase === "blocked" || phase === "error" || phase === "idle") return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/gtm?url=${encodeURIComponent(url)}`, { cache: "no-store" }).catch(() => null);
      if (stop || !r) return;
      if (r.status === 403) return setPhase("blocked");
      const j = (await r.json().catch(() => null)) as { state?: TeamState } | null;
      if (j?.state) setT(j.state);
    };
    void tick();
    const id = setInterval(tick, 4000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [url, phase]);

  // Once the ideal customer is known, look for real leads (once per page load).
  useEffect(() => {
    if (!url || !t?.icpSpec || previewed.current) return;
    previewed.current = true;
    setPhase("leads");
    void (async () => {
      const r = await fetch("/api/gtm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, action: "preview" }) }).catch(() => null);
      const j = (await r?.json().catch(() => null)) as { results?: Prospect[]; error?: string } | null;
      if (!r?.ok) setLeadErr(j?.error || "Couldn't search for leads just now.");
      setLeads(j?.results ?? []);
    })();
  }, [url, t?.icpSpec]);

  const step = !url ? 0 : !t?.company ? 0 : !t.icpSpec ? 1 : !leads ? 2 : 3;
  const personas = (t?.personas ?? []).filter((p) => p.enabled !== false);

  return (
    <main className="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="p-6 lg:p-14">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <span className="h-2.5 w-2.5 rounded-full bg-accent" /> Deal Room
        </Link>

        <div className="mt-10 max-w-3xl">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            {t?.company ? `Here's what we learned about ${t.company}` : "Launch your AI sales agent"}
          </h1>
          <p className="mt-3 text-muted">
            {t?.icpSpec ? "From your website alone. Look around: no account needed until you want to act on a lead." : url ? "Maya is reading your website to learn what you sell, who buys it and who you compete with. No account needed yet." : "Enter your website. Maya reads it to learn what you sell, who buys it and who you compete with, then finds your first leads. No account needed to look."}
          </p>

          <form
            className="mt-6 flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              previewed.current = false;
              setT(null);
              setLeads(null);
              setLeadErr(null);
              void begin(input);
            }}
          >
            <input
              required
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="yourcompany.com"
              aria-label="Company website"
              className="w-full rounded-xl border border-line bg-white px-3 py-2.5 outline-none focus:border-ink"
            />
            <button disabled={phase === "reading" && !t?.company} className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {url ? "Change" : "Find my buyers"}
            </button>
          </form>

          {phase === "blocked" && (
            <div className="card mt-6 p-6 text-sm">
              This company already has a Deal Room workspace.{" "}
              <Link href="/login" className="font-medium underline">
                Log in
              </Link>{" "}
              to see it.
            </div>
          )}
          {phase === "error" && <p className="mt-4 text-sm text-rose-600">{error}</p>}

          {url && phase !== "blocked" && phase !== "error" && (
            <div className="mt-8 space-y-4">
              {!t?.company ? (
                <div className="card flex items-center gap-3 p-6 text-sm">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" /> Maya is reading {host(url.startsWith("http") ? url : `https://${url}`)}…
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="card p-6">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">What you sell</p>
                    <p className="mt-1 text-lg">{t.offering}</p>
                    {t.intake?.customers && (
                      <>
                        <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted">Customers on your site</p>
                        <p className="mt-1">{t.intake.customers}</p>
                      </>
                    )}
                  </div>
                  <div className="card p-6">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Who buys it</p>
                    {t.icpSpec ? (
                      <>
                        <p className="mt-1 text-lg">{t.icpSpec.summary}</p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {t.icpSpec.industries.map((x) => (
                            <span key={x.name} className="rounded-full bg-paper px-2.5 py-1 text-xs">{x.name}</span>
                          ))}
                          <span className="rounded-full bg-paper px-2.5 py-1 text-xs">{t.icpSpec.companySize.headcount} employees</span>
                          {t.icpSpec.regions.map((x) => (
                            <span key={x.name} className="rounded-full bg-paper px-2.5 py-1 text-xs">{x.name}</span>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-accent" /> Working out your ideal customer…
                      </p>
                    )}
                    {!!t.competitors?.length && (
                      <>
                        <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted">Competitors (never contacted)</p>
                        <p className="mt-1 text-sm">{t.competitors.map((c) => c.name).join(", ")}</p>
                      </>
                    )}
                  </div>
                </div>
              )}

              {personas.length > 0 && (
                <div className="card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">Who the agent will contact</p>
                    <button onClick={() => setGate("Create your account to edit who the agent contacts.")} className="text-xs underline">
                      Edit
                    </button>
                  </div>
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {personas.slice(0, 6).map((p) => (
                      <li key={p.id} className="rounded-xl bg-paper p-3 text-sm">
                        <b className="font-medium">{p.label}</b>
                        <span className="block text-xs text-muted">{p.titles.slice(0, 3).join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {t?.icpSpec && (
                <div className="card p-6">
                  <p className="font-medium">Your first leads</p>
                  <p className="text-sm text-muted">Real companies showing a buying signal right now, found from your website alone.</p>
                  {!leads && (
                    <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-accent" /> Searching the web for companies that match… about 20 seconds.
                    </p>
                  )}
                  {leadErr && <p className="mt-3 text-sm text-rose-600">{leadErr}</p>}
                  {leads && leads.length === 0 && !leadErr && <p className="mt-3 text-sm text-muted">No fresh matches this minute. Create your account and the agent keeps searching every day.</p>}
                  {leads && leads.length > 0 && (
                    <ul className="mt-4 divide-y divide-line">
                      {leads.map((r, i) => (
                        <li key={`${r.company}-${i}`} className="py-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="font-medium">
                                {r.company} {r.domain && <span className="text-sm font-normal text-muted">{r.domain}</span>}
                              </p>
                              <p className="text-sm">{r.signal}</p>
                              <p className="text-xs text-muted">
                                {r.why}{" "}
                                {r.sourceUrl && (
                                  <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                                    {host(r.sourceUrl)}
                                  </a>
                                )}
                              </p>
                            </div>
                            <div className="flex gap-1.5">
                              <button onClick={() => setGate(`Create your account to mark ${r.company} as a good fit.`)} className="rounded-full border border-line px-3 py-1 text-xs hover:border-emerald-500">
                                👍 Good fit
                              </button>
                              <button onClick={() => setGate(`Create your account and Arjun writes the email to ${r.company}.`)} className="rounded-full border border-line px-3 py-1 text-xs hover:border-ink">
                                Write email
                              </button>
                            </div>
                          </div>
                          <button
                            onClick={() => setGate(`Create your account to see who to contact at ${r.company}.`)}
                            className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl bg-paper px-3 py-2 text-left text-sm"
                          >
                            <span className="select-none blur-[5px]" aria-hidden>
                              Decision maker · Job title · name@{r.domain || "company.com"}
                            </span>
                            <span className="shrink-0 text-xs font-medium">🔒 Reveal contact</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {leads && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                      <p className="text-sm text-muted">Your agent finds more like these every day and writes to them from your own mailbox.</p>
                      <div className="flex gap-2">
                        <button onClick={() => setGate("Create your account to see more leads.")} className="rounded-xl border border-line bg-white px-3 py-2 text-sm hover:border-ink">
                          Show more
                        </button>
                        <button onClick={() => setGate("Create your account to launch your agent.")} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white">
                          Launch my agent
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <aside className="border-line p-6 lg:border-l lg:p-10">
        <ol className="space-y-4 text-sm lg:sticky lg:top-10">
          {STEPS.map(([title, d], i) => (
            <li key={title} className="flex gap-3">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold shadow-sm ${i < step ? "bg-ink text-white" : i === step && url ? "bg-accent text-white" : "bg-white"}`}>
                {i < step ? "✓" : i + 1}
              </span>
              <span>
                <b className="font-medium">{title}</b>
                <span className="block text-muted">{d}</span>
              </span>
            </li>
          ))}
          <li className="pt-4 text-xs text-muted">14-day free trial · 50 verified contacts · no card needed</li>
          <li className="text-sm text-muted">
            Already have an account?{" "}
            <Link href="/login" className="text-ink underline">
              Log in
            </Link>
          </li>
        </ol>
      </aside>

      {gate && <SignUp reason={gate} url={url ?? input} leads={leads ?? []} onClose={() => setGate(null)} />}
    </main>
  );
}

function SignUp({ reason, url, leads, onClose }: { reason: string; url: string; leads: Prospect[]; onClose: () => void }) {
  const [site, setSite] = useState(url);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="signup-title" className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        className="card w-full max-w-md space-y-4 p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          const r = await fetch("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: site, name, email, password }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) {
            setBusy(false);
            return setError((j as { error?: string }).error || "Sign up failed");
          }
          // Keep the leads they just saw.
          if (leads.length) await fetch("/api/gtm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "addProspects", prospects: leads }) }).catch(() => {});
          window.location.href = "/app/setup";
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="signup-title" className="text-xl font-semibold tracking-tight">Create your account</h2>
            <p className="mt-1 text-sm text-muted">{reason} Everything you&apos;ve seen comes with you.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-muted hover:text-ink">
            ✕
          </button>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Company website</span>
          <input required value={site} onChange={(e) => setSite(e.target.value)} className="w-full rounded-xl border border-line bg-white px-3 py-2.5 outline-none focus:border-ink" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Your name</span>
          <input required autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-line bg-white px-3 py-2.5 outline-none focus:border-ink" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Work email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-line bg-white px-3 py-2.5 outline-none focus:border-ink" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Password</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-line bg-white px-3 py-2.5 outline-none focus:border-ink" />
          <span className="mt-1 block text-xs text-muted">At least 8 characters.</span>
        </label>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Creating your agent…" : "Launch my agent"}
        </button>
        <p className="text-center text-xs text-muted">
          By continuing you agree to the <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy</Link> policy.
        </p>
      </form>
    </div>
  );
}
