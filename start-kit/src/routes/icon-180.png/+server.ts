import { brandAsset, ICON_180 } from "#lib/server/brand-assets";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = () => brandAsset(ICON_180, "image/png");
