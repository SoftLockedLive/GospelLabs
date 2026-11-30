import type { Metadata } from "next";
import { SettingsPage } from "@/components/settings/settings-page";

export const metadata: Metadata = { title: "Privacy" };

const PRIVACY_POINTS = [
  "No analytics, advertising, or tracking of any kind.",
  "Nothing you write is ever sent to an AI.",
  "Without an account, nothing leaves this device. Everything you save stays in this browser and in your backups.",
  "An account is optional. If you sign in, your study syncs to SoftLocked’s own server, a computer at the owner’s home, not a cloud company. Only you can read it there, and you can delete it any time in Settings › Account.",
  "Progress records what you’ve studied, never how spiritual you are. Nothing you write or reflect on is graded.",
  "Clearing this site’s data in your browser deletes everything you’ve saved here, so export backups regularly.",
];

export default function PrivacySettingsPage() {
  return (
    <SettingsPage title="Privacy" description="Your personal study stays private.">
      <ul className="flex list-disc flex-col gap-3 pl-5 text-base leading-relaxed text-fg marker:text-muted">
        {PRIVACY_POINTS.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <p className="border-t border-line pt-5 text-sm leading-relaxed text-muted">
        Gospel Labs is an independent study tool and is not an official product of The Church of Jesus Christ of
        Latter-day Saints. Explanations written by Gospel Labs are labeled as suggestions; they are not doctrine or
        revelation, and nothing in the app evaluates your conclusions or your testimony.
      </p>
    </SettingsPage>
  );
}
