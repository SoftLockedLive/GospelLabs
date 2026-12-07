"use client";

import { Eye, EyeOff, LoaderCircle, LogOut, Mail, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { HoldButton } from "@/components/ui/hold-button";
import { cn } from "@/lib/cn";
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

/** Which way this device last signed in, for the "Last used" badge. Only a hint on this device, never synced. */
const LAST_SIGN_IN_KEY = "gospel-labs:last-sign-in";
type SignInMethod = "google" | "email";

const noSubscription = () => () => {};

function readLastSignIn(): SignInMethod | null {
  try {
    const value = window.localStorage.getItem(LAST_SIGN_IN_KEY);
    return value === "google" || value === "email" ? value : null;
  } catch {
    return null;
  }
}

function rememberSignIn(method: SignInMethod) {
  try {
    window.localStorage.setItem(LAST_SIGN_IN_KEY, method);
  } catch {
    // Private mode: no badge next time, nothing else changes.
  }
}

/** A plain check of the email's shape, shown once the learner leaves the box (the server has the last word). */
function emailProblem(email: string): string | undefined {
  const value = email.trim();
  if (!value) return undefined;
  if (!value.includes("@")) return "That email is missing an @.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "That email looks unfinished.";
  return undefined;
}

function LastUsed() {
  return <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">Last used</span>;
}

function Spinner() {
  return <LoaderCircle aria-hidden className="motion-safe:animate-spin" />;
}

/** Google's "G", in its own colours (Google's sign-in button guidelines). */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5!">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function SignedOut({ notice }: { notice: string | null }) {
  const [mode, setMode] = useState<"sign-in" | "create">("sign-in");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<SignInMethod | null>(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  // Read after hydration (the page is prerendered without it).
  const lastUsed = useSyncExternalStore(noSubscription, readLastSignIn, () => null);
  // With Google on, email is the second way in: a button that opens the form (open already if it was used last).
  const [opened, setEmailOpen] = useState(!GOOGLE_SIGN_IN);
  const emailOpen = opened || lastUsed === "email";
  const inFlight = useRef(false);
  const creating = mode === "create";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    const problem = email.trim() ? emailProblem(email) : "Type your email.";
    if (problem) {
      setEmailError(problem);
      return;
    }
    if (!password) {
      setMessage({ tone: "alert", text: "Type your password." });
      return;
    }
    inFlight.current = true;
    setBusy("email");
    setMessage(null);
    const { signIn, createAccount } = await account();
    const ok = await attempt(() => (creating ? createAccount(email, password) : signIn(email, password)), setMessage);
    if (ok) rememberSignIn("email");
    setFailed(!ok);
    setBusy(null);
    inFlight.current = false;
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
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy("google");
    setMessage(null);
    if (await attempt(async () => (await account()).signInWithGoogle(), setMessage)) rememberSignIn("google");
    setBusy(null);
    inFlight.current = false;
  };

  const submitLabel = creating ? "Create account" : "Sign in";

  return (
    <div className="flex max-w-sm flex-col gap-5">
      {GOOGLE_SIGN_IN && (
        <div className="flex flex-col gap-2">
          <Button type="button" variant="secondary" size="lg" className="relative w-full" onClick={google} disabled={busy !== null}>
            {busy === "google" ? <Spinner /> : <GoogleMark />}
            Continue with Google
            {lastUsed === "google" && <span className="absolute -top-2.5 right-3"><LastUsed /></span>}
          </Button>
          <p className="text-xs leading-relaxed text-subtle">
            Google shares only your name and email with SoftLocked. Google learns that you signed in here, nothing about
            your study.
          </p>
        </div>
      )}

      {GOOGLE_SIGN_IN && !emailOpen && (
        <Button type="button" variant="secondary" size="lg" className="w-full" onClick={() => setEmailOpen(true)}>
          <Mail aria-hidden />
          Continue with email
        </Button>
      )}

      {emailOpen && (
        <form
          onSubmit={submit}
          noValidate
          className={cn("flex flex-col gap-4", GOOGLE_SIGN_IN && "motion-reveal border-t border-line pt-5")}
          aria-label={submitLabel}
        >
          <Field label="Email" error={emailError}>
            {(props) => (
              <Input
                {...props}
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                className="h-12"
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (emailError) setEmailError(emailProblem(event.target.value));
                }}
                onBlur={() => setEmailError(emailProblem(email))}
              />
            )}
          </Field>
          <Field label="Password" hint={creating ? "At least 8 characters." : undefined}>
            {(props) => (
              <div className="relative">
                <Input
                  {...props}
                  type={showPassword ? "text" : "password"}
                  autoComplete={creating ? "new-password" : "current-password"}
                  minLength={creating ? 8 : undefined}
                  required
                  value={password}
                  className="h-12 pr-14"
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-muted hover:text-fg"
                >
                  {showPassword ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
                </button>
              </div>
            )}
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy !== null}>
            {busy === "email" && <Spinner />}
            {busy === "email" ? (creating ? "Creating…" : "Signing in…") : failed ? "Try again" : submitLabel}
            {lastUsed === "email" && GOOGLE_SIGN_IN && busy === null && <LastUsed />}
          </Button>
          <Feedback message={message ?? (notice ? { tone: "status", text: notice } : null)} />
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="text-sm text-muted">
              {creating ? "Have an account? " : "New here? "}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-11 px-1"
                onClick={() => {
                  setMode(creating ? "sign-in" : "create");
                  setMessage(null);
                  setFailed(false);
                }}
              >
                {creating ? "Sign in" : "Create an account"}
              </Button>
            </p>
            {!creating && (
              <Button type="button" variant="link" size="sm" className="h-11 px-1" onClick={forgot}>
                Forgot password?
              </Button>
            )}
          </div>
        </form>
      )}

      <Link href="/settings/privacy" className="inline-flex min-h-11 w-fit items-center text-sm text-muted underline decoration-line-strong underline-offset-4 hover:text-fg">
        Privacy
      </Link>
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
            <HoldButton onConfirm={remove} disabled={busy}>
              {busy ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <Trash2 aria-hidden />}
              {busy ? "Deleting…" : confirming === "account" ? "Hold to delete account" : "Hold to delete from server"}
            </HoldButton>
          </>
        }
      >
        <Feedback message={message} />
      </Dialog>
    </div>
  );
}
