import { brandAsset, FAVICON_16 } from '#lib/server/brand-assets.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => brandAsset(FAVICON_16, 'image/png');
