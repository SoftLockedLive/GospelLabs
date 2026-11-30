/** The SoftLocked account server (PocketBase). One account across SoftLocked apps; each app is joined separately. */
export const ACCOUNT_URL = (process.env.NEXT_PUBLIC_ACCOUNT_URL || "https://account.softlockedlive.com").replace(/\/+$/, "");

/** This app's name on the server ("memberships" and "docs" rows). */
export const ACCOUNT_APP = "gospellabs";

/** "Continue with Google" shows only once the Google sign-in client exists on the server (NEXT_PUBLIC_ACCOUNT_GOOGLE=1). */
export const GOOGLE_SIGN_IN = process.env.NEXT_PUBLIC_ACCOUNT_GOOGLE === "1";
