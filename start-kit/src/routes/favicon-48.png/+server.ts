import { brandAsset, FAVICON_48 } from '#lib/server/brand-assets.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => brandAsset(FAVICON_48, 'image/png');
