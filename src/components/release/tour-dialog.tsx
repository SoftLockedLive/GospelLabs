"use client";

/**
 * A short tour of Gospel Labs: the daily puzzle, one step per way to study, then privacy. Offered
 * to new learners from the welcome line (with a last step to choose a look),
 * to returning learners after a major update, and any time from Settings › About.
 */
import { BookOpenText, Compass, NotebookPen, Palette, Puzzle, ShieldCheck, Sunrise, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { LookChoice } from "@/components/settings/theme-selector";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

interface TourStep {
  icon: LucideIcon;
  label: string;
  title: string;
  text: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    icon: Puzzle,
    label: "Daily puzzle",
    title: "A new puzzle every day",
    text: "Solve today’s scripture puzzle at the top of Home. Everyone gets the same one.",
  },
  {
    icon: Compass,
    label: "Guided studies",
    title: "Start with a real question",
    text: "Take a question people really ask and search the scriptures for answers, one short activity at a time. Hints point you to the verses. Nothing is graded.",
  },
  {
    icon: BookOpenText,
    label: "More ways in",
    title: "Read closely",
    text: "Highlight a short passage and compare related scriptures in Scripture Explorer, or study the Savior’s attributes in Character of Christ.",
  },
  {
    icon: Sunrise,
    label: "Connect with Christ",
    title: "Time with the Savior",
    text: "A few quiet minutes with the Savior: see Him in an account from His life, think through a question about His teachings, or reflect on a verse.",
  },
  {
    icon: NotebookPen,
    label: "Notebook and Map",
    title: "Keep what you discover",
    text: "Finishing a guided study adds a Discovery Card to your Notebook, along with anything else you choose to save. Your Map shows how your discoveries connect.",
  },
  {
    icon: ShieldCheck,
    label: "Private by design",
    title: "Your study stays with you",
    text: "There’s no account or tracking, and nothing you write is sent to an AI or a server. Everything is saved in this browser on this device, so back it up now and then in Settings. Found a problem? Report it from Settings › Send feedback.",
  },
];

/** The welcome's last step: the look picker that used to sit in the welcome card. */
const LOOK_STEP: TourStep = { icon: Palette, label: "Your look", title: "Choose your look", text: "" };

interface TourDialogProps {
  open: boolean;
  onClose: () => void;
  /** The last step's button. "Start studying" by default; "Done" where the tour is a reminder (Settings, What's new). */
  finishLabel?: string;
  /** Called, after closing, when the learner finishes the tour with the last step's button. */
  onFinish?: () => void;
  /** Ends with a choice of look (the welcome, for someone new). */
  withLook?: boolean;
}

export function TourDialog({ open, onClose, finishLabel = "Start studying", onFinish, withLook = false }: TourDialogProps) {
  const [index, setIndex] = useState(0);
  const steps = withLook ? [...TOUR_STEPS, LOOK_STEP] : TOUR_STEPS;
  const step = steps[index];
  const last = index === steps.length - 1;
  const Icon = step.icon;

  const close = () => {
    onClose();
    setIndex(0);
  };

  const finish = () => {
    close();
    onFinish?.();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="A quick tour"
      description={`Step ${index + 1} of ${steps.length}`}
      footer={
        <>
          {index > 0 && (
            <Button variant="ghost" onClick={() => setIndex(index - 1)}>
              Back
            </Button>
          )}
          {last ? (
            <Button onClick={finish} data-autofocus>
              {finishLabel}
            </Button>
          ) : (
            <Button onClick={() => setIndex(index + 1)} data-autofocus>
              Next
            </Button>
          )}
        </>
      }
    >
      {/* key: each step is announced and animated as new content. */}
      <section key={index} aria-live="polite" className="motion-reveal flex flex-col gap-3 pb-1">
        <p className="flex items-center gap-2 kicker text-muted">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-accent-soft">
            <Icon className="size-4" />
          </span>
          {step.label}
        </p>
        <h3 className="font-serif text-xl leading-snug text-fg">{step.title}</h3>
        {step === LOOK_STEP ? <LookChoice hideLegend /> : <p className="text-sm leading-relaxed text-muted">{step.text}</p>}
        <ol aria-hidden className="mt-2 flex gap-1.5">
          {steps.map((tourStep, i) => (
            <li key={tourStep.label} className={i === index ? "h-1.5 w-6 rounded-full bg-accent" : "h-1.5 w-1.5 rounded-full bg-line-strong"} />
          ))}
        </ol>
      </section>
    </Dialog>
  );
}
