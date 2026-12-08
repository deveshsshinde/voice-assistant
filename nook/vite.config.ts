import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Serves the real API (server/routes.ts) at /api in `vite dev` and `vite preview`, with in-memory storage. */
function nookApi(): Plugin {
  const mount = async (use: (fn: (req: any, res: any, next: () => void) => void) => void, load: (id: string) => Promise<any>) => {
    let handler: ((req: any, res: any) => Promise<void>) | null = null;
    use(async (req, res, next) => {
      if (!req.url || !/^\/api(\/|\?|$)/.test(req.url)) return next();
      if (!handler) {
        const [{ createDeps, handle }, { MemoryStore }, { nodeHandler }] = await Promise.all([
          load('/server/routes.ts'),
          load('/server/store.ts'),
          load('/server/node-adapter.ts'),
        ]);
        const deps = createDeps(new MemoryStore(), (url: string, init?: RequestInit) => fetch(url, init), 'nook-dev-salt');
        handler = nodeHandler((r: Request) => handle(r, deps));
      }
      await handler!(req, res);
    });
  };
  return {
    name: 'nook-api',
    configureServer(server) {
      return mount((fn) => server.middlewares.use(fn), (id) => server.ssrLoadModule(id));
    },
    async configurePreviewServer(server) {
      // Preview has no module loader, so start a throwaway dev server just to load the API code.
      const { createServer } = await import('vite');
      const loader = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
      server.httpServer?.once('close', () => loader.close());
      return mount((fn) => server.middlewares.use(fn), (id) => loader.ssrLoadModule(id));
    },
  };
}

export default defineConfig({
  plugins: [react(), nookApi()],
  test: { environment: 'node' },
} as never);
