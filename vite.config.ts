import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import pairHandler from './api/pair';
import googleAuthHandler from './api/google-auth';

/**
 * Dev-only middleware so /api/pair and /api/google-auth work locally with `npm run dev`
 * identically to how Vercel Serverless Functions serve them in production.
 */
function localApiPlugin(): Plugin {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [k, v] of Object.entries(env)) {
        if (process.env[k] === undefined) {
          process.env[k] = v;
        }
      }

      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const urlStr = req.url || '';
        const parsed = new URL(urlStr, 'http://localhost');
        if (parsed.pathname !== '/api/pair' && parsed.pathname !== '/api/google-auth') {
          next();
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const query: Record<string, string> = {};
          parsed.searchParams.forEach((v, k) => {
            query[k] = v;
          });

          let statusCode = 200;
          const apiRes = {
            setHeader(name: string, value: string) {
              res.setHeader(name, value);
            },
            status(code: number) {
              statusCode = code;
              return apiRes;
            },
            json(payload: unknown) {
              res.statusCode = statusCode;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(payload));
            },
          };

          const apiReq = {
            method: req.method,
            query,
            body: rawBody || undefined,
          };

          try {
            if (parsed.pathname === '/api/pair') {
              await pairHandler(apiReq, apiRes);
            } else {
              await googleAuthHandler(apiReq, apiRes);
            }
          } catch (err) {
            apiRes.status(500).json({
              error: err instanceof Error ? err.message : 'Local API error',
            });
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
