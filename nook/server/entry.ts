/**
 * Vercel Function entry point. scripts/build-vercel.mjs bundles this file into
 * .vercel/output/functions/api.func, and every /api/* request is routed here.
 */
import { createDeps, handle } from './routes';
import { defaultStore } from './store';
import { nodeHandler } from './node-adapter';

if (!process.env.REPORT_SALT) console.warn('[nook-api] REPORT_SALT is not set; using a fixed fallback salt.');

const deps = createDeps(defaultStore(), (url, init) => fetch(url, init), process.env.REPORT_SALT ?? 'nook-fallback-salt');

export default nodeHandler((request) => handle(request, deps));
