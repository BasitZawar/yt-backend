#!/bin/bash
# ─────────────────────────────────────────────────────
# deploy.sh  —  Run this on your EC2 / VPS server
# Usage: bash deploy.sh
# ─────────────────────────────────────────────────────

set -e   # stop on any error

echo ""
echo "════════════════════════════════════════"
echo "  YT Downloader API — Deployment Script"
echo "════════════════════════════════════════"
echo ""

# ── Step 1: System update ────────────────────────────
echo "▶ Updating system..."
sudo apt update -y && sudo apt upgrade -y

# ── Step 2: Install Node.js 20 ───────────────────────
echo "▶ Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt-get install -y nodejs
echo "  Node: $(node --version)"
echo "  NPM:  $(npm --version)"

# ── Step 3: Install yt-dlp ───────────────────────────
echo "▶ Installing yt-dlp..."
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
  -o /usr/local/bin/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp
echo "  yt-dlp: $(yt-dlp --version)"

# ── Step 4: Install ffmpeg ───────────────────────────
echo "▶ Installing ffmpeg..."
sudo apt install ffmpeg -y
echo "  ffmpeg: $(ffmpeg -version 2>&1 | head -1)"

# ── Step 5: Install PM2 ──────────────────────────────
echo "▶ Installing PM2..."
sudo npm install -g pm2

# ── Step 6: Install app dependencies ─────────────────
echo "▶ Installing Node dependencies..."
npm install

# ── Step 7: Build TypeScript ─────────────────────────
echo "▶ Building..."
npm run build

# ── Step 8: Start with PM2 ───────────────────────────
echo "▶ Starting app with PM2..."
pm2 delete yt-downloader-api 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save

# Auto-start on server reboot
pm2 startup | tail -1 | bash 2>/dev/null || true

echo ""
echo "════════════════════════════════════════"
echo "  ✅ Deployment complete!"
echo ""
echo "  Test:"
echo "  curl http://localhost:3000/api/v1/video/health"
echo ""
echo "  All endpoints:"
echo "  GET /api/v1/video/health"
echo "  GET /api/v1/video/info?url=..."
echo "  GET /api/v1/video/stream?url=...&format=22"
echo "  GET /api/v1/video/search?q=..."
echo "  GET /api/v1/video/playlist?url=..."
echo "════════════════════════════════════════"
