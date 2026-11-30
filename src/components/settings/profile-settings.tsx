"use client";

import { Field, Input } from "@/components/ui/input";
import { DISPLAY_NAME_MAX, updatePreferences, usePreferences } from "@/lib/preferences";

/** The name Home greets you by. Saved as you type; an empty box means no name. */
export function ProfileSettings() {
  const { displayName } = usePreferences();
  return (
    <Field label="Your name" optional hint="Home says hi to you by name.">
      {(props) => (
        <Input
          {...props}
          type="text"
          autoComplete="given-name"
          maxLength={DISPLAY_NAME_MAX}
          value={displayName ?? ""}
          onChange={(event) => updatePreferences({ displayName: event.target.value || undefined })}
          className="max-w-sm"
        />
      )}
    </Field>
  );
}
