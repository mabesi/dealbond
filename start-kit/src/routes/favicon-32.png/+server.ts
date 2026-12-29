import { brandAsset, FAVICON_32 } from '#lib/server/brand-assets.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => brandAsset(FAVICON_32, 'image/png');
