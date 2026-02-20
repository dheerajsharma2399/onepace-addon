// server.js — Express HTTP server for the One Pace Stremio Addon

const express = require('express');
const cors = require('cors');
const manifest = require('./manifest');
const { catalogHandler, metaHandler, streamHandler } = require('./addon');

const app = express();
const PORT = process.env.PORT || 7000;

app.use(cors());
app.use(express.json());

// ── Logging middleware ────────────────────────────────────────────────────────
app.use((req, _res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── Respond helper ────────────────────────────────────────────────────────────
function respond(res, data) {
  res.setHeader('Content-Type', 'application/json');
  // Long cache for manifests/meta; short for streams (live seeder counts)
  res.setHeader('Cache-Control', 'max-age=3600, stale-while-revalidate=3600');
  res.json(data);
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTES
// ─────────────────────────────────────────────────────────────────────────────

// Manifest — AIOStreams hits this first
app.get('/manifest.json', (_req, res) => {
  respond(res, manifest);
});

// Health check
app.get('/', (req, res) => {
  // Behind Dokploy/reverse proxy, req.hostname returns the internal container name.
  // PUBLIC_URL env var (set in Dokploy) takes priority; fallback to the Host header.
  const publicHost = process.env.PUBLIC_URL || req.headers.host || req.hostname;
  res.json({
    status: 'ok',
    addon: manifest.name,
    version: manifest.version,
    install: `stremio://${publicHost}/manifest.json`,
  });
});

// Catalog
app.get('/catalog/:type/:id.json', async (req, res) => {
  try {
    const extra = {};
    // Parse extra params (e.g., ?search=romance)
    const rawExtra = req.query;
    if (rawExtra.search) extra.search = rawExtra.search;

    const result = await catalogHandler({
      type: req.params.type,
      id: req.params.id,
      extra,
    });
    respond(res, result);
  } catch (e) {
    console.error('[Catalog Error]', e);
    res.status(500).json({ metas: [] });
  }
});

// Catalog with extra (Stremio passes extra as path segments)
app.get('/catalog/:type/:id/:extra.json', async (req, res) => {
  try {
    const extra = {};
    const extraStr = decodeURIComponent(req.params.extra);
    // e.g., "search=romance%20dawn"
    extraStr.split('&').forEach((part) => {
      const [k, v] = part.split('=');
      if (k && v) extra[k] = decodeURIComponent(v);
    });

    const result = await catalogHandler({
      type: req.params.type,
      id: req.params.id,
      extra,
    });
    respond(res, result);
  } catch (e) {
    console.error('[Catalog/Extra Error]', e);
    res.status(500).json({ metas: [] });
  }
});

// Meta
app.get('/meta/:type/:id.json', async (req, res) => {
  try {
    const result = await metaHandler({
      type: req.params.type,
      id: decodeURIComponent(req.params.id),
    });
    respond(res, result);
  } catch (e) {
    console.error('[Meta Error]', e);
    res.status(500).json({ meta: null });
  }
});

// Stream
app.get('/stream/:type/:id.json', async (req, res) => {
  try {
    // Lower cache TTL for streams (seeder counts change)
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'max-age=300, stale-while-revalidate=600');
    const result = await streamHandler({
      type: req.params.type,
      id: decodeURIComponent(req.params.id),
    });
    res.json(result);
  } catch (e) {
    console.error('[Stream Error]', e);
    res.status(500).json({ streams: [] });
  }
});

// 404 fallback — never redirect to GitHub
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ─────────────────────────────────────────────────────────────────────────────
// START
// ─────────────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🏴‍☠️  One Pace Addon running on port ${PORT}`);
  console.log(`   Local:   http://localhost:${PORT}/manifest.json`);
  console.log(`   Install: stremio://localhost:${PORT}/manifest.json\n`);
});

module.exports = app;
