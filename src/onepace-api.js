const fetch = require('node-fetch');

const GRAPHQL_URL = 'https://onepace.net/api/graphql';

// Cache to avoid hammering the One Pace API
let cache = {
  arcs: null,
  episodes: {},
  lastFetched: null,
};
const CACHE_TTL = 3600 * 1000; // 1 hour

const ARCS_QUERY = `
  query GetArcs {
    arcs {
      id
      invariant_title
      title
      part
      episodes {
        id
        invariant_title
        title
        part
        resolution
        released_date
        images {
          src
        }
        torrents {
          magnet
          infohash
          seeders
          resolution
        }
      }
    }
  }
`;

async function fetchArcs() {
  const now = Date.now();
  if (cache.arcs && cache.lastFetched && (now - cache.lastFetched) < CACHE_TTL) {
    return cache.arcs;
  }

  try {
    // node-fetch v2 ignores the `timeout` option — use AbortController instead
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-Language': 'en',
      },
      body: JSON.stringify({ query: ARCS_QUERY }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));

    const arcs = json.data.arcs || [];
    cache.arcs = arcs;
    cache.lastFetched = now;
    return arcs;
  } catch (err) {
    console.error('[OnePace API] Failed to fetch arcs:', err.message);
    return cache.arcs || [];
  }
}

// Arc Stremio ID
function arcToId(arc) {
  return `onepace_arc_${arc.id}`;
}

// Episode Stremio ID
function episodeToId(arc, ep) {
  return `onepace_ep_${arc.id}_${ep.id}`;
}

module.exports = {
  fetchArcs,
  arcToId,
  episodeToId,
  CACHE_TTL,
};
