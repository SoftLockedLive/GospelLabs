import type { Metadata } from "next";
import { AccountConfirm } from "@/components/settings/account-confirm";
import { SettingsPage } from "@/components/settings/settings-page";

export const metadata: Metadata = { title: "Account" };

/** Where the account emails' links land: #verify=<token> confirms an email, #reset=<token> sets a new password. */
export default function AccountConfirmPage() {
  return (
    <SettingsPage title="Account">
      <AccountConfirm />
    </SettingsPage>
  );
}
