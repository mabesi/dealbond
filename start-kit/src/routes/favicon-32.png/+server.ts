import { brandAsset, FAVICON_32 } from "$lib/server/brand-assets";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = () => brandAsset(FAVICON_32, "image/png");
