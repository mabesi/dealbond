import { brandAsset, OG_IMAGE } from '#lib/server/brand-assets.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => brandAsset(OG_IMAGE, 'image/jpeg');
