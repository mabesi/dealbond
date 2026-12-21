import { brandAsset, FAVICON_ICO } from "#lib/server/brand-assets";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = () => brandAsset(FAVICON_ICO, "image/x-icon");
