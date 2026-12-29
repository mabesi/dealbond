import { brandAsset, ICON_180 } from '#lib/server/brand-assets.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => brandAsset(ICON_180, 'image/png');
