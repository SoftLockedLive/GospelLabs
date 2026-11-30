/**
 * Every piece of curated content says who has read it (review-status.ts).
 * Only the owner marks an item reviewed (in the content editor); everything
 * else, including content that was ready before review statuses existed, is
 * ai-draft.
 */
import { describe, expect, it } from "vitest";
import { QUESTION_BANK } from "@/lib/question-bank";
import { STUDY_CONTENT } from "@/lib/study-content";
import { curatedQuestionSchema } from "./question-bank";
import { isReviewed, REVIEW_STATUSES, reviewStatusSchema } from "./review-status";
import { connectSessionSchema } from "./study/content-schema";

const items = [
  ...STUDY_CONTENT.investigations.map((item) => ({ kind: "investigation", ...item })),
  ...STUDY_CONTENT.attributes.map((item) => ({ kind: "attribute", ...item })),
  ...STUDY_CONTENT.passages.map((item) => ({ kind: "passage", ...item })),
  ...STUDY_CONTENT.connectSessions.map((item) => ({ kind: "connect", ...item })),
  ...QUESTION_BANK.map((item) => ({ kind: "question", status: "ready" as const, ...item })),
];

describe("review status", () => {
  it("accepts only the three statuses", () => {
    expect(REVIEW_STATUSES).toEqual(["ai-draft", "ceo-reviewed", "leader-reviewed"]);
    expect(reviewStatusSchema.safeParse("reviewed").success).toBe(false);
    expect(isReviewed("ai-draft")).toBe(false);
    expect(isReviewed("ceo-reviewed")).toBe(true);
    expect(isReviewed("leader-reviewed")).toBe(true);
  });

  it("is required on every content type", () => {
    const without = <T extends object>(item: T) => Object.fromEntries(Object.entries(item).filter(([key]) => key !== "reviewStatus"));
    expect(connectSessionSchema.safeParse(STUDY_CONTENT.connectSessions[0]).success).toBe(true);
    expect(connectSessionSchema.safeParse(without(STUDY_CONTENT.connectSessions[0])).success).toBe(false);
    expect(curatedQuestionSchema.safeParse(QUESTION_BANK[0]).success).toBe(true);
    expect(curatedQuestionSchema.safeParse(without(QUESTION_BANK[0])).success).toBe(false);
  });

  it("is on every item, and every draft is an ai-draft", () => {
    expect(items.length).toBeGreaterThan(60);
    for (const item of items) {
      expect(REVIEW_STATUSES, `${item.kind} ${item.id}`).toContain(item.reviewStatus);
      if (item.status === "draft") expect(item.reviewStatus, `${item.kind} ${item.id}`).toBe("ai-draft");
    }
  });
});
