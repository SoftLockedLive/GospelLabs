"use client";

/** Change difficulty mid-investigation. Changes apply at once; finished steps are kept. */
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DIFFICULTIES, DIFFICULTY_DESCRIPTIONS, DIFFICULTY_LABELS, type Difficulty } from "@/domain/study/vocabulary";
import { ChoiceCards } from "./choice-cards";

interface StudySettingsProps {
  difficulty: Difficulty;
  onDifficulty: (difficulty: Difficulty) => void;
}

export function StudySettings({ difficulty, onDifficulty }: StudySettingsProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="link" onClick={() => setOpen(true)} className="h-11 px-3" aria-haspopup="dialog">
        <SlidersHorizontal aria-hidden />
        {DIFFICULTY_LABELS[difficulty]}
        <span className="sr-only">: change difficulty</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Study settings"
        description="Steps you’ve finished stay finished at the level you did them. Unfinished steps switch to the new level."
        className="max-w-2xl"
        footer={
          <Button data-autofocus onClick={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="flex flex-col gap-6 pb-1">
          <ChoiceCards
            legend="Difficulty"
            value={difficulty}
            onChange={onDifficulty}
            options={DIFFICULTIES.map((value) => ({ value, label: DIFFICULTY_LABELS[value], description: DIFFICULTY_DESCRIPTIONS[value] }))}
          />
        </div>
      </Dialog>
    </>
  );
}
