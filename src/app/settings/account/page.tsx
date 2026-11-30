import type { Metadata } from "next";
import { AccountSettings } from "@/components/settings/account-settings";
import { SettingsPage } from "@/components/settings/settings-page";

export const metadata: Metadata = { title: "Account" };

export default function AccountSettingsPage() {
  return (
    <SettingsPage title="Account" description="Optional. Sign in to sync your study across your devices.">
      <AccountSettings />
    </SettingsPage>
  );
}
