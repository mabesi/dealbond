import { brandAsset, ICON_192 } from "$lib/server/brand-assets";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = () => brandAsset(ICON_192, "image/png");
