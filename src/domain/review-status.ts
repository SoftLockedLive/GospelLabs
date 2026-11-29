/**
 * Who has read a piece of curated content: every investigation, Character of
 * Christ attribute, Explorer passage, Connect session, and question-bank
 * question carries one. It's for the owner and the content editor, never shown
 * to learners. It is separate from an item's `review` (its doctrinal notes)
 * and from its `status` (whether learners see it at all).
 *
 *   - ai-draft: written with AI and not yet read by the owner;
 *   - ceo-reviewed: read and approved by the owner;
 *   - leader-reviewed: also read by a Church leader.
 */
import { z } from "zod";

export const REVIEW_STATUSES = ["ai-draft", "ceo-reviewed", "leader-reviewed"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const reviewStatusSchema = z.enum(REVIEW_STATUSES).meta({ description: "Who has read this item: ai-draft, ceo-reviewed, or leader-reviewed. Never shown to learners." });

/** True once the owner (or a leader after them) has read the item. */
export const isReviewed = (status: ReviewStatus) => status !== "ai-draft";
