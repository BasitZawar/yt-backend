# YouTube Downloader API (yt-dlp + NestJS)

## Quick Start

```bash
# 1. Upload to server
scp -r ./yt-backend ubuntu@YOUR_EC2_IP:~/yt-backend
ssh ubuntu@YOUR_EC2_IP
cd ~/yt-backend

# 2. Deploy (installs everything automatically)
bash deploy.sh

# 3. Test
curl http://localhost:3000/api/v1/video/health
```

---

## API Endpoints

### 1. Health Check
```
GET /api/v1/video/health
```
```json
{
  "status": "ok",
  "ytdlp": "2024.12.13",
  "ffmpeg": "ffmpeg version 6.0"
}
```

---

### 2. Get Video Info + Format URLs
```
GET /api/v1/video/info?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ
```
```json
{
  "title": "Rick Astley - Never Gonna Give You Up",
  "thumbnail": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
  "duration": 213,
  "durationFormatted": "3:33",
  "uploader": "Rick Astley",
  "platform": "youtube",
  "viewCount": 1400000000,
  "likeCount": 16000000,
  "description": "...",
  "formats": [
    {
      "formatId": "137",
      "label": "1080p",
      "ext": "mp4",
      "filesize": 89234567,
      "filesizeFormatted": "85.1 MB",
      "hasVideo": true,
      "hasAudio": false,
      "url": "https://rr3---sn-xyz.googlevideo.com/...",
      "type": "video"
    },
    {
      "formatId": "22",
      "label": "720p",
      "ext": "mp4",
      "filesize": 45234567,
      "filesizeFormatted": "43.1 MB",
      "hasVideo": true,
      "hasAudio": true,
      "url": "https://rr3---sn-xyz.googlevideo.com/...",
      "type": "video"
    },
    {
      "formatId": "140",
      "label": "Audio only",
      "ext": "m4a",
      "filesize": 3456789,
      "filesizeFormatted": "3.3 MB",
      "hasVideo": false,
      "hasAudio": true,
      "url": "https://rr3---sn-xyz.googlevideo.com/...",
      "type": "audio"
    }
  ]
}
```
**Client flow:** Show quality picker → user picks format → client downloads from `formats[n].url` directly (no server bandwidth used)

---

### 3. Stream Video (server proxies bytes)
```
GET /api/v1/video/stream?url=...&format=22&filename=myvideo
```
Use this when CDN URLs expire before the client can use them.
The server streams the video bytes directly to the HTTP response.

```bash
# Download with curl
curl -o video.mp4 "http://YOUR_IP:3000/api/v1/video/stream?url=https://youtube.com/watch?v=xxx&format=22"
```

---

### 4. Search YouTube
```
GET /api/v1/video/search?q=never+gonna+give+you+up
```
```json
{
  "title": "Search: never gonna give you up",
  "count": 5,
  "entries": [
    {
      "id": "dQw4w9WgXcQ",
      "title": "Rick Astley - Never Gonna Give You Up",
      "thumbnail": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
      "duration": 213,
      "durationFormatted": "3:33",
      "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    }
  ]
}
```

---

### 5. Playlist
```
GET /api/v1/video/playlist?url=https://www.youtube.com/playlist?list=PLxxx
```
Returns all video entries in the playlist.

---

## Keep yt-dlp Updated (important!)

YouTube changes its API frequently. Add a weekly auto-update:

```bash
# On your server
crontab -e

# Add this line (updates every Sunday at 3am):
0 3 * * 0 /usr/local/bin/yt-dlp --update >> /var/log/ytdlp-update.log 2>&1
```

## Useful PM2 Commands

```bash
pm2 status                    # check if running
pm2 logs yt-downloader-api   # view live logs
pm2 restart yt-downloader-api # restart
pm2 stop yt-downloader-api    # stop
```
