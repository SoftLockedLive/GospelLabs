import { artFiles } from "@/lib/art-files";

/**
 * /art-files.json: the painting files of this build, exported as a static file for the service worker
 * (public/sw.js), which downloads the `ahead` files once and keeps them across deploys in its own cache.
 */
export const dynamic = "force-static";

export function GET() {
  return Response.json(artFiles());
}
