"use client";

import { LogOut, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { GOOGLE_SIGN_IN } from "@/sync/config";
import { useAccount, type AccountState } from "@/sync/status";
import { SettingsGroup } from "./settings-page";

/** The account client, downloaded only when it's used. */
const account = () => import("@/sync/account");

type Message = { tone: "status" | "alert"; text: string } | null;

async function attempt(task: () => Promise<void>, setMessage: (message: Message) => void): Promise<boolean> {
  try {
    await task();
    return true;
  } catch (error) {
    setMessage({ tone: "alert", text: (await account()).describeAccountError(error) });
    return false;
  }
}

function Feedback({ message }: { message: Message }) {
  return (
    <>
      <div role="status">{message?.tone === "status" && <p className="text-sm text-muted">{message.text}</p>}</div>
      {message?.tone === "alert" && (
        <p role="alert" className="text-sm text-danger">
          {message.text}
        </p>
      )}
    </>
  );
}

/** Settings › Account: sign in to sync, or see sync and manage the account. */
export function AccountSettings() {
  const state = useAccount();
  return state.session ? <SignedIn state={state} /> : <SignedOut notice={state.phase === "expired" ? state.message : null} />;
}

function SignedOut({ notice }: { notice: string | null }) {
  const [mode, setMode] = useState<"sign-in" | "create">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const creating = mode === "create";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const { signIn, createAccount } = await account();
    await attempt(() => (creating ? createAccount(email, password) : signIn(email, password)), setMessage);
    setBusy(false);
  };

  const forgot = async () => {
    if (!email.trim()) {
      setMessage({ tone: "alert", text: "Type your email first." });
      return;
    }
    if (await attempt(async () => (await account()).requestPasswordReset(email), setMessage)) {
      setMessage({ tone: "status", text: "If that email has an account, a reset link is on its way." });
    }
  };

  const google = async () => {
    setMessage(null);
    await attempt(async () => (await account()).signInWithGoogle(), setMessage);
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className="flex max-w-sm flex-col gap-4" aria-label={creating ? "Create account" : "Sign in"}>
        <Field label="Email">
          {(props) => (
            <Input {...props} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          )}
        </Field>
        <Field label="Password" hint={creating ? "At least 8 characters." : undefined}>
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete={creating ? "new-password" : "current-password"}
              minLength={creating ? 8 : undefined}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? (creating ? "Creating…" : "Signing in…") : creating ? "Create account" : "Sign in"}
          </Button>
          {!creating && (
            <Button type="button" variant="link" onClick={forgot}>
              Forgot password?
            </Button>
          )}
        </div>
        <Feedback message={message ?? (notice ? { tone: "status", text: notice } : null)} />
        <p className="text-sm text-muted">
          {creating ? "Have an account? " : "New here? "}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="px-1"
            onClick={() => {
              setMode(creating ? "sign-in" : "create");
              setMessage(null);
            }}
          >
            {creating ? "Sign in" : "Create an account"}
          </Button>
        </p>
      </form>
      {GOOGLE_SIGN_IN && (
        <div className="flex max-w-sm flex-col gap-2 border-t border-line pt-5">
          <Button type="button" variant="secondary" onClick={google}>
            Continue with Google
          </Button>
          <p className="text-xs leading-relaxed text-subtle">
            Google shares only your name and email with SoftLocked. Google learns that you signed in here, nothing about
            your study.
          </p>
        </div>
      )}
    </div>
  );
}

function syncLine({ phase, message, lastSyncedAt }: AccountState, now: number): string {
  if (phase === "syncing") return "Syncing…";
  if (phase === "offline") return "Offline. Syncs when you’re back online.";
  if (phase === "verify") return "Confirm your email to start syncing. The link is in your inbox.";
  if (phase === "error") return message ?? "Couldn’t sync. It will try again later.";
  if (!lastSyncedAt) return "Not synced yet.";
  const minutes = Math.floor((now - lastSyncedAt) / 60_000);
  if (minutes < 1) return "Synced just now.";
  if (minutes < 60) return `Synced ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago.`;
  return `Last synced ${new Date(lastSyncedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`;
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function SignedIn({ state }: { state: AccountState }) {
  const now = useNow(30_000);
  const [message, setMessage] = useState<Message>(null);
  const [confirming, setConfirming] = useState<"server-data" | "account" | null>(null);
  const [busy, setBusy] = useState(false);
  const session = state.session!;

  const syncNow = async () => {
    setMessage(null);
    await attempt(async () => (await account()).syncNow(), setMessage);
  };
  const resend = async () => {
    if (await attempt(async () => (await account()).resendConfirmation(), setMessage)) {
      setMessage({ tone: "status", text: `Sent to ${session.email}.` });
    }
  };
  const signOut = async () => {
    await attempt(async () => (await account()).signOut(), setMessage);
  };
  const remove = async () => {
    setBusy(true);
    const { deleteServerData, deleteAccount } = await account();
    const done = await attempt(confirming === "account" ? deleteAccount : deleteServerData, setMessage);
    setBusy(false);
    if (done) setConfirming(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-base text-fg">
          Signed in as <span className="font-semibold break-all">{session.email}</span>
        </p>
        <p className="text-sm text-muted" data-testid="sync-status">
          {syncLine(state, now)}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {state.phase === "verify" ? (
          <>
            <Button variant="secondary" onClick={syncNow}>
              <RefreshCw aria-hidden />
              I’ve confirmed it
            </Button>
            <Button variant="link" onClick={resend}>
              Send the link again
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={syncNow} disabled={state.phase === "syncing"}>
            <RefreshCw aria-hidden />
            Sync now
          </Button>
        )}
        <Button variant="secondary" onClick={signOut}>
          <LogOut aria-hidden />
          Sign out
        </Button>
      </div>
      <p className="-mt-3 text-sm text-muted">Signing out keeps everything on this device.</p>
      {!confirming && <Feedback message={message} />}

      <SettingsGroup title="Delete">
        <div className="flex flex-col items-start gap-3">
          <Button variant="danger" onClick={() => setConfirming("server-data")}>
            <Trash2 aria-hidden />
            Delete my Gospel Labs data from the server
          </Button>
          <Button variant="link" size="sm" className="px-0" onClick={() => setConfirming("account")}>
            Delete my whole SoftLocked account
          </Button>
        </div>
      </SettingsGroup>

      <Dialog
        open={confirming !== null}
        onClose={() => {
          setConfirming(null);
          setMessage(null);
        }}
        title={confirming === "account" ? "Delete your SoftLocked account?" : "Delete your data from the server?"}
        description={
          confirming === "account"
            ? "Your account and its data in every SoftLocked app are deleted. Everything on this device stays."
            : "Your synced Gospel Labs data is deleted from the server and this device signs out. Everything on this device stays."
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(null)} data-autofocus>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} disabled={busy}>
              <Trash2 aria-hidden />
              {busy ? "Deleting…" : confirming === "account" ? "Delete account" : "Delete from server"}
            </Button>
          </>
        }
      >
        <Feedback message={message} />
      </Dialog>
    </div>
  );
}
