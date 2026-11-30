"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

type Link_ = { kind: "verify" | "reset"; token: string } | null;
type State = "working" | "done" | "failed" | "form";

function readLink(): Link_ {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const verify = params.get("verify");
  const reset = params.get("reset");
  if (verify) return { kind: "verify", token: verify };
  if (reset) return { kind: "reset", token: reset };
  return null;
}

/** Confirms an email or sets a new password from an account email's link. */
export function AccountConfirm() {
  const [link, setLink] = useState<Link_>(null);
  const [state, setState] = useState<State>("working");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handled = useRef(false);

  useEffect(() => {
    // A link works once: don't use it twice when an effect runs again.
    if (handled.current) return;
    handled.current = true;
    const found = readLink();
    // The token is no longer needed in the address bar (or in history).
    history.replaceState(null, "", window.location.pathname);
    void (async () => {
      await Promise.resolve();
      setLink(found);
      if (!found) return setState("failed");
      if (found.kind === "reset") return setState("form");
      try {
        await (await import("@/sync/account")).confirmEmail(found.token);
        setState("done");
      } catch {
        setState("failed");
      }
    })();
  }, []);

  const reset = async (event: FormEvent) => {
    event.preventDefault();
    if (!link) return;
    setError(null);
    const account = await import("@/sync/account");
    try {
      await account.confirmPasswordReset(link.token, password);
      setState("done");
    } catch (cause) {
      setError(account.describeAccountError(cause));
    }
  };

  const back = (
    <Link href="/settings/account" className="font-semibold text-accent underline-offset-4 hover:underline">
      Go to Account
    </Link>
  );

  if (state === "working") return <p className="text-base text-muted">Checking the link…</p>;
  if (state === "failed")
    return (
      <p role="alert" className="text-base text-fg">
        This link didn’t work. It may have expired or been used already. {back}
      </p>
    );
  if (state === "done")
    return (
      <p role="status" className="text-base text-fg">
        {link?.kind === "reset" ? "Password changed. Sign in with it now." : "Email confirmed."} {back}
      </p>
    );
  return (
    <form onSubmit={reset} className="flex max-w-sm flex-col gap-4" aria-label="New password">
      <Field label="New password" hint="At least 8 characters." error={error ?? undefined}>
        {(props) => (
          <Input {...props} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        )}
      </Field>
      <div>
        <Button type="submit">Save password</Button>
      </div>
    </form>
  );
}
