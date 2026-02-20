# 🏴‍☠️ One Pace Stremio Addon — AIOStreams + Debrid Edition

A self-hosted Stremio addon that serves the One Pace fan-edit (filler-free One Piece) with full AIOStreams, Real-Debrid / AllDebrid, and MediaFlow Proxy compatibility.

---

## Deploy to Dokploy (Self-Hosted)

This is the recommended path. The project includes a `Dockerfile` — Dokploy uses it directly.

### Step 1 — Push to a Git repo

Dokploy pulls from Git. Push this folder to any Git host (GitHub, Gitea, etc.):

```bash
cd onepace-addon
git init
git add .
git commit -m "init"
git remote add origin https://github.com/yourname/onepace-addon.git
git push -u origin main
```

### Step 2 — Create the Dokploy Application

1. Open your Dokploy dashboard → **Create Application**
2. **Name:** `onepace-addon` (or anything)
3. **Provider:** Git → connect your repo
4. **Branch:** `main`
5. **Build Type:** `Dockerfile` ← important, not Nixpacks
6. Click **Save**

### Step 3 — Set Environment Variables

In the Dokploy app → **Environment** tab, add:

| Key | Value |
|---|---|
| `PORT` | `7000` |
| `PUBLIC_URL` | `https://onepace.yourdomain.com` |

> Replace `onepace.yourdomain.com` with the actual domain/subdomain you'll point at this service.

### Step 4 — Configure the Domain

1. Dokploy app → **Domains** tab → **Add Domain**
2. Enter your subdomain: `onepace.yourdomain.com`
3. **Port:** `7000`
4. Enable **HTTPS** (Let's Encrypt)
5. Point your DNS A record to your server IP

### Step 5 — Deploy

Click **Deploy** in Dokploy. Watch the build logs — it runs `npm ci --omit=dev` then starts `node src/server.js`.

Verify it's up:
```bash
curl https://onepace.yourdomain.com/manifest.json
```
You should see the JSON manifest with `"idPrefixes":["onepace_","op_"]`.

---

## Configure AIOStreams

In your AIOStreams addon list, add the One Pace addon **before** your Debrid wrapper:

```json
{
  "url": "https://onepace.yourdomain.com/manifest.json",
  "timeout": 30000
}
```

**Key settings:**
- `timeout: 30000` — the One Pace GraphQL API can be slow on the first request (1-hour cache warms after that).
- AIOStreams will see **two streams per torrent**: `🔴 RD/AD` (infoHash → Debrid → MediaFlow) and `🧲 P2P` (magnet fallback). Use AIOStreams quality filters to prefer the RD one.

---

## How It Works

```
Stremio → AIOStreams

  /catalog  →  Lists all One Pace arcs
  /meta     →  Episode list for an arc
  /stream   →  Returns per-episode streams:
                  🔴 infoHash  → Real-Debrid unrestrict → MediaFlow Proxy → plays
                  🧲 magnet    → direct P2P fallback
```

---

## Local Development

```bash
npm install
npm run dev   # nodemon, auto-restarts on changes
# → http://localhost:7000/manifest.json
```

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `manifest.json` unreachable | Check Dokploy domain + DNS + port 7000 is exposed |
| No streams in AIOStreams | Confirm `idPrefixes` includes `onepace_` in the manifest response |
| RD stream fails / hangs | One Pace torrent not cached by RD yet — the P2P fallback will still work |
| Wrong episode plays (pack torrent) | fileIdx is auto-detected; if wrong, report the arc name so it can be debugged |
| Cold-start timeout | Increase AIOStreams addon timeout beyond 30000ms for first request |

---

## Project Structure

```
onepace-addon/
├── src/
│   ├── server.js        ← Express HTTP server & routing
│   ├── manifest.js      ← Stremio manifest (idPrefixes, resources, types)
│   ├── addon.js         ← Catalog / Meta / Stream handlers
│   └── onepace-api.js   ← One Pace GraphQL API client with 1-hour cache
├── Dockerfile
└── package.json
```
