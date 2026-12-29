import { brandAsset, ICON_512 } from '#lib/server/brand-assets.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => brandAsset(ICON_512, 'image/png');
