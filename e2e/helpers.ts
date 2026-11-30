import { expect, type Page } from "@playwright/test";
import { RECORD_FROM_1_1 } from "../src/persistence/legacy-fixtures";

/**
 * Saves a research project the way My research (retired in 4.2) left it on a device: straight into the
 * `investigations` store. Opens Settings › Backup and data first, so the database exists.
 */
export async function seedResearch(page: Page, record: object = RECORD_FROM_1_1) {
  await page.goto("/settings/data");
  await expect(page.getByRole("list", { name: "Saved on this device" })).toBeVisible();
  await putRawRecord(page, record);
}

/** A research project for seeding: RECORD_FROM_1_1 with its own id and title. */
export const researchRecord = (id: string, title: string) => ({ ...RECORD_FROM_1_1, id, title });

/**
 * Stores a record directly in the app's IndexedDB, exactly as given (for
 * example, as an older version saved it). Open a page of the app first so
 * the database exists.
 */
export function putRawRecord(page: Page, record: object) {
  return page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("gospel-labs");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("investigations", "readwrite");
          transaction.objectStore("investigations").put(value);
          transaction.oncomplete = () => {
            request.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    record,
  );
}

/** Reads a stored record directly from IndexedDB, without the app's validation. */
export function getRawRecord(page: Page, id: string) {
  return page.evaluate(
    (key) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const request = indexedDB.open("gospel-labs");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const get = request.result.transaction("investigations").objectStore("investigations").get(key);
          get.onsuccess = () => {
            request.result.close();
            resolve(get.result);
          };
        };
      }),
    id,
  );
}
