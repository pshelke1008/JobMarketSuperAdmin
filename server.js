// GreatKaam — static file server for the admin control panel.
//
// This app is a client-rendered Vite bundle: no SSR, no API, no secrets. The
// bundle calls the API at RELATIVE /api/v1/* paths with cookie auth, so the
// greatkaam API service must carry a Traefik router for this hostname with
// PathPrefix(`/api/`) at a higher priority than this app's router
// (JobMarketBackend/deploy/compose.yaml). This process only serves the built
// assets and returns index.html for the client-side routes react-router owns.
//
// Express 4 deliberately: Express 5 rejects the '*' route path used for the
// SPA fallback below, and the platform's sibling frontends are on 4.x too.
//
// ESM because package.json declares "type": "module".

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT || 3000);
// 0.0.0.0 so Traefik can reach the container; binding localhost would make it
// unreachable from the proxy network.
const HOST = process.env.HOST || '0.0.0.0';

// Vite's default outDir.
const ROOT = path.join(__dirname, 'dist');

const app = express();

app.disable('x-powered-by');
app.use(compression());

// Security headers on every response. A full script/style CSP is not set here:
// the Vite bundle relies on inline styles, so an unaudited policy would break
// the SPA. frame-ancestors 'none' (plus X-Frame-Options for older browsers)
// blocks clickjacking, which is the risk a static SPA host actually carries.
app.use((_req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Liveness for the Docker healthcheck. No Traefik router points at it, so it
// is not reachable from outside the docker network.
app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));

// The bundle calls the API at relative /api/* URLs, which Traefik routes to
// the greatkaam API service BEFORE they can reach this container. One arriving
// here means the API's PathPrefix router for this hostname is missing — fail
// loudly instead of answering JSON requests with HTML, which surfaces in the
// browser as "Unexpected token <".
app.all(/^\/api(\/|$)/, (req, res) => {
  console.error(`[admin] API request reached the static server: ${req.method} ${req.path}`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(502).json({
    error: { code: 'API_ROUTING_MISSING', message: 'The API could not be reached. Please try again shortly.' },
  });
});

// Vite emits content-hashed filenames under /assets: a given URL's bytes never
// change, so cache indefinitely. fallthrough:false makes a missing asset a
// clean 404 rather than letting the SPA fallback answer a .js URL with HTML.
app.use(
  '/assets',
  express.static(path.join(ROOT, 'assets'), {
    immutable: true,
    maxAge: '1y',
    fallthrough: false,
  })
);

// Real files whose URLs are stable across deploys (favicons, anything in
// public/) are revalidated rather than cached outright.
app.use(
  express.static(ROOT, {
    index: false,
    etag: true,
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache'),
  })
);

// SPA fallback. index.html must never be cached: it is the only stable URL,
// and a stale copy pins the browser to a previous build's asset hashes.
app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(ROOT, 'index.html'));
});

// fallthrough:false above turns a missing asset into an error; answer 404s
// quietly instead of logging a stack per stale-bundle request or scanner probe.
app.use((err, _req, res, _next) => {
  const status = err?.status || err?.statusCode || (err?.code === 'ENOENT' ? 404 : 500);
  if (status === 404) {
    return res.status(404).type('text/plain').send('Not found');
  }
  console.error('[admin] unexpected error:', err);
  return res.status(500).type('text/plain').send('Internal server error');
});

const server = app.listen(PORT, HOST, () => {
  console.log(
    `greatkaam-admin listening on http://${HOST}:${PORT}  version=${process.env.APP_VERSION || 'unknown'}`
  );
});

// Compose sends SIGTERM when recreating the container; without an explicit
// close, Node holds keep-alive sockets open until Docker's stop timeout.
const shutdown = () => {
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
