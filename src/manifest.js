// manifest.js
// The manifest is built dynamically so idPrefixes always matches available arcs.

// (onepace-api is not needed in the manifest — all IDs are declared as static prefixes)

// Static known prefixes for AIOStreams routing (updated from One Pace v2 arc list)
// These ensure AIOStreams routes requests HERE before arcs are loaded from the API.
const STATIC_ID_PREFIXES = [
  'onepace_',   // covers all our IDs: onepace_arc_*, onepace_ep_*
  'op_',        // covers the main series ID
];

const BASE_MANIFEST = {
  id: 'community.onepace.aiostreams',
  version: '2.0.0',
  name: 'One Pace (AIOStreams Edition)',
  description:
    'One Pace fan-edit of One Piece – filler-free. ' +
    'Fully compatible with AIOStreams + Real-Debrid/AllDebrid. ' +
    'Provides Catalog, Meta, and Stream resources.',
  logo: 'https://onepace.net/images/one-pace-logo.webp',
  background: 'https://onepace.net/images/one-pace-background.webp',

  // ─── CRITICAL FOR AIOSTREAMS ────────────────────────────────────────────────
  idPrefixes: STATIC_ID_PREFIXES,

  resources: [
    'catalog',
    {
      name: 'meta',
      types: ['series'],
      idPrefixes: STATIC_ID_PREFIXES,
    },
    {
      name: 'stream',
      types: ['series'],
      idPrefixes: STATIC_ID_PREFIXES,
    },
  ],

  types: ['series'],

  catalogs: [
    {
      id: 'onepace_catalog',
      type: 'series',
      name: 'One Pace',
      extra: [{ name: 'search', isRequired: false }],
    },
  ],

  behaviorHints: {
    adult: false,
    p2p: true,
    configurable: false,
  },
};

module.exports = BASE_MANIFEST;
