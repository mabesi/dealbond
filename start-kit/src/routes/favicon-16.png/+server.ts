import { brandAsset, FAVICON_16 } from "$lib/server/brand-assets";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = () => brandAsset(FAVICON_16, "image/png");
