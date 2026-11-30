import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDeployedInfo } from "./update-check";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("/version.json", () => {
  it("names the git commit it was built from (4.5), beside what update notices read", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_VERSION", "20261129120000");
    vi.stubEnv("NEXT_PUBLIC_APP_RELEASE", "4.5.0.0");
    vi.stubEnv("APP_COMMIT", "abc1234");
    vi.resetModules(); // app-version.ts reads the environment when first imported
    const { GET } = await import("@/app/version.json/route");
    const body = await GET().json();
    expect(body).toMatchObject({ version: "20261129120000", release: "4.5.0.0", commit: "abc1234" });
    expect(typeof body.title).toBe("string");

    // Open copies of the app read it exactly as before: the commit changes nothing for them.
    const info = await fetchDeployedInfo((async () => new Response(JSON.stringify(body))) as unknown as typeof fetch);
    expect(info).toEqual({ version: "20261129120000", release: "4.5.0.0", title: body.title, highlights: body.highlights.length ? body.highlights : undefined });
  });

  it("has an empty commit outside a build", async () => {
    vi.stubEnv("APP_COMMIT", undefined as unknown as string);
    delete process.env.APP_COMMIT;
    vi.resetModules(); // app-version.ts reads the environment when first imported
    const { GET } = await import("@/app/version.json/route");
    expect((await GET().json()).commit).toBe("");
  });
});
