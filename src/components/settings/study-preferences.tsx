"use client";

import { useId } from "react";
import { ChoiceCard } from "@/components/ui/choice-card";
import { HelpText } from "@/components/ui/help-text";
import { Switch } from "@/components/ui/switch";
import {
  DIFFICULTIES,
  DIFFICULTY_DESCRIPTIONS,
  DIFFICULTY_LABELS,
  STUDY_LENGTHS,
  STUDY_LENGTH_LABELS,
  type StudyLength,
} from "@/domain/study/vocabulary";
import { updatePreferences, usePreferences, type Preferences } from "@/lib/preferences";

const LENGTH_DESCRIPTIONS: Record<StudyLength, string> = {
  quick: "Just the key steps.",
  deep: "Every step, plus side questions.",
};

type ActivityOption = keyof Preferences["activity"];

const ACTIVITY_OPTIONS: { key: ActivityOption; label: string; description: string }[] = [
  {
    key: "offerBranches",
    label: "Offer side questions",
    description: "Short detours that bring you right back.",
  },
  {
    key: "showReflections",
    label: "Offer a place to write",
    description: "During reflections.",
  },
  {
    key: "suggestDifficulty",
    label: "Suggest a difficulty",
    description: "Suggests another level when activities seem too easy or too hard.",
  },
];

/**
 * Preferred session length, default difficulty, activity options, and the daily puzzle's streak. Saved in this browser and included in backups.
 * Beginning or resuming an investigation also saves its length and difficulty here (see StartScreen).
 */
export function StudyPreferences() {
  const preferences = usePreferences();
  const lengthName = useId();
  const difficultyName = useId();
  const difficultyHelpId = useId();

  return (
    <div className="flex flex-col gap-8">
      <fieldset>
        <legend className="mb-3 text-sm font-medium text-fg">Preferred session length</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {STUDY_LENGTHS.map((length) => (
            <ChoiceCard
              key={length}
              name={lengthName}
              value={length}
              checked={preferences.studyLength === length}
              onChange={() => updatePreferences({ studyLength: length })}
              label={STUDY_LENGTH_LABELS[length]}
              description={LENGTH_DESCRIPTIONS[length]}
            />
          ))}
        </div>
      </fieldset>

      <fieldset aria-describedby={difficultyHelpId}>
        <legend className="mb-1 text-sm font-medium text-fg">Default difficulty</legend>
        <HelpText id={difficultyHelpId} icon={false} className="mb-3">
          Higher levels ask for different thinking, not more questions.
        </HelpText>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DIFFICULTIES.map((difficulty, index) => (
            <ChoiceCard
              key={difficulty}
              name={difficultyName}
              value={difficulty}
              checked={preferences.difficulty === difficulty}
              onChange={() => updatePreferences({ difficulty })}
              label={DIFFICULTY_LABELS[difficulty]}
              description={DIFFICULTY_DESCRIPTIONS[difficulty]}
              leading={<DifficultyMark level={index + 1} />}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-medium text-fg">During activities</legend>
        <div className="flex flex-col divide-y divide-line rounded-xl border border-line-strong bg-surface">
          {ACTIVITY_OPTIONS.map((option) => (
            <Switch
              key={option.key}
              className="px-4 py-3.5"
              label={option.label}
              description={option.description}
              checked={preferences.activity[option.key]}
              onChange={(checked) => updatePreferences((current) => ({ activity: { ...current.activity, [option.key]: checked } }))}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-medium text-fg">Daily puzzle</legend>
        <div className="rounded-xl border border-line-strong bg-surface">
          <Switch
            className="px-4 py-3.5"
            label="Hide my streak"
            description="Your past puzzles stay in your history."
            checked={preferences.hideStreak}
            onChange={(checked) => updatePreferences({ hideStreak: checked })}
          />
        </div>
      </fieldset>
    </div>
  );
}

/** Four small bars, filled up to the level: a shape, not a grade. */
function DifficultyMark({ level }: { level: number }) {
  return (
    <span className="flex h-4 items-end gap-0.5">
      {[1, 2, 3, 4].map((bar) => (
        <span key={bar} className={bar <= level ? "w-1 rounded-sm bg-current" : "w-1 rounded-sm bg-line-strong"} style={{ height: `${bar * 25}%` }} />
      ))}
    </span>
  );
}
