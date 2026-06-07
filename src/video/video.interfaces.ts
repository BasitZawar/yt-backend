// ── What we send back to the client ──────────────────────────────
export interface VideoInfoResponse {
  title: string;
  thumbnail: string;
  duration: number;        // seconds
  durationFormatted: string; // "3:45"
  uploader: string;
  platform: string;        // "youtube", "instagram" …
  viewCount: number;
  likeCount: number;
  description: string;
  formats: VideoFormat[];  // all available qualities
}

export interface VideoFormat {
  formatId: string;        // yt-dlp internal id e.g. "22"
  label: string;           // "1080p", "720p HD", "Audio only"
  ext: string;             // "mp4", "webm", "m4a"
  filesize: number;        // bytes  (0 = unknown)
  filesizeFormatted: string; // "45.2 MB"
  hasVideo: boolean;
  hasAudio: boolean;
  url: string;             // ← direct CDN URL, client downloads from here
  type: 'video' | 'audio';
}

// ── Playlist ──────────────────────────────────────────────────────
export interface PlaylistResponse {
  title: string;
  uploader: string;
  count: number;
  entries: PlaylistEntry[];
}

export interface PlaylistEntry {
  id: string;
  title: string;
  thumbnail: string;
  duration: number;
  durationFormatted: string;
  url: string;
}
