"use client";

/**
 * Read & reflect's start page (Personal Study in 4.2): pick a passage, narrowed by a topic if you like. The passage opens in Scripture
 * Explorer, where highlights, notes, and Save to Notebook already live, so everything lands in the Notebook
 * and Journal. Nothing is stored here.
 */
import { ChevronRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { summarizeExploration } from "@/domain/study/explorer";
import { explorerHref } from "@/lib/routes";
import { useExplorations } from "@/persistence/study-hooks";

export interface PersonalPassage {
  id: string;
  title: string;
  /** The scripture reference, e.g. "Alma 7:11–13". */
  reference: string;
  /** Ids of the topics (passage themes) it's about. */
  topics: string[];
}

export interface PersonalTopic {
  id: string;
  label: string;
}

export function PersonalStart({ passages, topics }: { passages: readonly PersonalPassage[]; topics: readonly PersonalTopic[] }) {
  const [topic, setTopic] = useState<string | null>(null);
  const explorations = useExplorations("passage");
  const explored = new Set(
    explorations.status === "ready" ? explorations.value.filter((e) => summarizeExploration(e).explored).map((e) => e.contentId) : [],
  );
  const shown = topic ? passages.filter((passage) => passage.topics.includes(topic)) : passages;
  const topicLabel = topics.find((t) => t.id === topic)?.label;

  return (
    <>
      <section aria-labelledby="personal-passage">
        <h2 id="personal-passage" className="text-heading text-fg">
          Pick a passage
        </h2>
        {/* Topics narrow the list: one row that scrolls sideways, so the passages stay on the first screen. */}
        <ul aria-label="Topics" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          <li className="shrink-0">
            <TopicButton pressed={topic === null} onClick={() => setTopic(null)}>
              All
            </TopicButton>
          </li>
          {topics.map((t) => (
            <li key={t.id} className="shrink-0">
              <TopicButton pressed={topic === t.id} onClick={() => setTopic(topic === t.id ? null : t.id)}>
                {t.label}
              </TopicButton>
            </li>
          ))}
        </ul>
        <p aria-live="polite" className="sr-only">
          {topicLabel ? `${shown.length} ${shown.length === 1 ? "passage" : "passages"} about ${topicLabel}.` : ""}
        </p>
        <ul className="mt-2 flex flex-col divide-y divide-line border-y border-line">
          {shown.map((passage) => (
            <li key={passage.id}>
              <Link href={explorerHref(passage.id)} className="group flex min-h-16 items-center gap-4 rounded-lg py-3 hover:bg-surface-raised sm:px-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-[1.0625rem] font-semibold text-fg">{passage.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
                    <span>{passage.reference}</span>
                    {explored.has(passage.id) && (
                      <span className="inline-flex items-center gap-1 text-green">
                        <CircleCheck aria-hidden className="size-3.5" />
                        Started
                      </span>
                    )}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function TopicButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 items-center rounded-full border px-4 whitespace-nowrap text-base font-medium motion-press",
        pressed ? "border-accent bg-accent-soft text-fg" : "border-line-strong bg-surface text-fg hover:bg-surface-raised",
      )}
    >
      {children}
    </button>
  );
}
