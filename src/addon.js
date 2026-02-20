// addon.js  — Catalog / Meta / Stream handlers

const { fetchArcs, arcToId, episodeToId, SERIES_ID } = require('./onepace-api');

const POSTER = 'https://onepace.net/images/one-pace-logo.webp';
const BG = 'https://onepace.net/images/one-pace-background.webp';

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function arcPoster(arc) {
  const img = arc.images && arc.images[0];
  return img ? `https://onepace.net${img.src}` : POSTER;
}

function bestTorrent(torrents = []) {
  if (!torrents.length) return null;
  // Prefer highest resolution with most seeders
  const sorted = [...torrents].sort((a, b) => {
    const resA = parseInt(a.resolution) || 0;
    const resB = parseInt(b.resolution) || 0;
    if (resB !== resA) return resB - resA;
    return (b.seeders || 0) - (a.seeders || 0);
  });
  return sorted[0];
}

// infoHashPositions: { [hash]: [epId, epId, ...] } — used to detect multi-file packs.
// Populated by streamHandler before calling this function.
function episodeToStreamObjects(arc, ep, infoHashPositions = {}) {
  const streams = [];
  const epTitle = ep.invariant_title || ep.title;
  const arcTitle = arc.invariant_title || arc.title;

  (ep.torrents || []).forEach((t) => {
    const hash = t.infohash
      ? t.infohash.toLowerCase()
      : extractInfoHash(t.magnet);
    if (!hash) return;

    // ── Gap 2: Normalise resolution ─────────────────────────────────────────
    // API can return 1080 (int), "1080" or "1080p" (string) — always emit "1080p"
    const res = t.resolution
      ? String(t.resolution).replace(/p$/i, '') + 'p'
      : 'Unknown';

    // ── Gap 3: Multi-file pack detection ────────────────────────────────────
    // If the same infoHash appears on several episodes in the arc, it's a pack.
    // Use the episode's position in that list as fileIdx so RD picks the right file.
    const positions = infoHashPositions[hash] || [];
    const isPackTorrent = positions.length > 1;
    const packPos = isPackTorrent ? positions.indexOf(String(ep.id)) : 0;
    const fileIdx = packPos >= 0 ? packPos : 0;
    const packLabel = isPackTorrent ? ` 📦 file ${fileIdx + 1}/${positions.length}` : '';

    const name = `One Pace\n${arcTitle} | ${epTitle}`;

    // ── Gap 1 — Stream A: infoHash for Real-Debrid / AllDebrid via AIOStreams ─
    streams.push({
      infoHash: hash,
      fileIdx,
      name,
      title: `[${res}] 🔴 RD/AD · One Pace${packLabel}`,
      behaviorHints: {
        notWebReady: true,
        bingeGroup: `onepace-${arc.id}`,
      },
    });

    // ── Gap 1 — Stream B: raw magnet as direct P2P / no-Debrid fallback ─────
    const magnet = t.magnet || `magnet:?xt=urn:btih:${hash}`;
    streams.push({
      url: magnet,
      name,
      title: `[${res}] 🧲 P2P · One Pace${packLabel}`,
      behaviorHints: {
        notWebReady: true,
        bingeGroup: `onepace-${arc.id}`,
      },
    });
  });

  return streams;
}

function extractInfoHash(magnet = '') {
  const match = magnet.match(/xt=urn:btih:([a-zA-Z0-9]+)/i);
  return match ? match[1].toLowerCase() : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// CATALOG  →  /catalog/series/onepace_catalog.json
// ─────────────────────────────────────────────────────────────────────────────

async function catalogHandler({ type, id, extra = {} }) {
  if (type !== 'series') return { metas: [] };

  const arcs = await fetchArcs();
  const search = (extra.search || '').toLowerCase();

  const metas = arcs
    .filter((arc) => {
      if (!search) return true;
      return (arc.invariant_title || arc.title || '').toLowerCase().includes(search);
    })
    .map((arc) => ({
      id: arcToId(arc),
      type: 'series',
      name: `One Pace: ${arc.invariant_title || arc.title}`,
      poster: arcPoster(arc),
      background: BG,
      logo: POSTER,
      description: `One Pace fan-edit — ${arc.invariant_title || arc.title} arc. Filler-free.`,
      genres: ['Anime', 'Action', 'Adventure'],
      imdbRating: '9.0',
    }));

  return { metas };
}

// ─────────────────────────────────────────────────────────────────────────────
// META  →  /meta/series/<id>.json
// ─────────────────────────────────────────────────────────────────────────────

async function metaHandler({ type, id }) {
  if (type !== 'series') return { meta: null };

  const arcs = await fetchArcs();

  // Match arc by ID
  const arc = arcs.find((a) => arcToId(a) === id);
  if (!arc) return { meta: null };

  const videos = (arc.episodes || []).map((ep, idx) => ({
    id: episodeToId(arc, ep),
    title: ep.invariant_title || ep.title || `Episode ${idx + 1}`,
    season: 1,
    episode: idx + 1,
    released: ep.released_date ? new Date(ep.released_date).toISOString() : undefined,
    thumbnail: ep.images?.[0]?.src
      ? `https://onepace.net${ep.images[0].src}`
      : undefined,
    overview: `${arc.invariant_title || arc.title} — part ${ep.part || idx + 1}`,
  }));

  const meta = {
    id,
    type: 'series',
    name: `One Pace: ${arc.invariant_title || arc.title}`,
    poster: arcPoster(arc),
    background: BG,
    logo: POSTER,
    description: `One Pace filler-free fan-edit of the ${arc.invariant_title || arc.title} arc.`,
    genres: ['Anime', 'Action', 'Adventure'],
    videos,
  };

  return { meta };
}

// ─────────────────────────────────────────────────────────────────────────────
// STREAM  →  /stream/series/<id>.json
// ─────────────────────────────────────────────────────────────────────────────

async function streamHandler({ type, id }) {
  if (type !== 'series') return { streams: [] };

  // id format: onepace_ep_<arcId>_<epId>  (both parts are numeric GraphQL IDs)
  // Using \d+ instead of .+ prevents ambiguous greedy matching on IDs like "12_347"
  const match = id.match(/^onepace_ep_(\d+)_(\d+)$/);
  if (!match) return { streams: [] };

  const [, arcId, epId] = match;

  const arcs = await fetchArcs();
  const arc = arcs.find((a) => String(a.id) === String(arcId));
  if (!arc) return { streams: [] };

  const ep = (arc.episodes || []).find((e) => String(e.id) === String(epId));
  if (!ep) return { streams: [] };

  // ── Gap 3: Build infoHash → [epId, ...] map across every episode in this arc.
  // If the same hash appears on N episodes, those episodes are packed into one
  // torrent file. The episode's index in that list becomes its fileIdx.
  const infoHashPositions = {};
  (arc.episodes || []).forEach((e) => {
    (e.torrents || []).forEach((t) => {
      const hash = t.infohash
        ? t.infohash.toLowerCase()
        : extractInfoHash(t.magnet);
      if (!hash) return;
      if (!infoHashPositions[hash]) infoHashPositions[hash] = [];
      infoHashPositions[hash].push(String(e.id));
    });
  });

  const streams = episodeToStreamObjects(arc, ep, infoHashPositions);

  console.log(
    `[Stream] ${arc.invariant_title || arc.title} / ` +
    `${ep.invariant_title || ep.title} → ${streams.length} stream(s)`
  );

  return { streams };
}

module.exports = { catalogHandler, metaHandler, streamHandler };
