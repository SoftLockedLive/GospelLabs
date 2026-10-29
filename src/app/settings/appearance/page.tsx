import type { Metadata } from "next";
import { MotionSelector } from "@/components/settings/motion-selector";
import { SettingsGroup, SettingsPage } from "@/components/settings/settings-page";
import { ThemeSelector } from "@/components/settings/theme-selector";

export const metadata: Metadata = { title: "Appearance" };

export default function AppearanceSettingsPage() {
  return (
    <SettingsPage title="Appearance">
      <SettingsGroup title="Theme">
        <ThemeSelector />
      </SettingsGroup>
      <SettingsGroup title="Motion" description="How much things move on screen.">
        <MotionSelector />
      </SettingsGroup>
    </SettingsPage>
  );
}
