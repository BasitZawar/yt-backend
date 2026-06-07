import {
  Injectable,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import {
  VideoInfoResponse,
  VideoFormat,
  PlaylistResponse,
} from './video.interfaces';

const execAsync = promisify(exec);

@Injectable()
export class VideoService {
  private readonly logger = new Logger(VideoService.name);

  // ═══════════════════════════════════════════════════════
  // 1. EXTRACT VIDEO INFO + ALL FORMAT URLs
  //    Client calls this first, then picks a format to download
  // ═══════════════════════════════════════════════════════
  async extractInfo(rawUrl: string): Promise<VideoInfoResponse> {
    this.validateUrl(rawUrl);
    this.logger.log(`Extracting info: ${rawUrl}`);

    try {
      const { stdout } = await execAsync(
        // --dump-json         → print metadata as JSON, no download
        // --no-playlist       → single video only
        // --no-warnings       → cleaner output
        `yt-dlp --dump-json --no-playlist --no-warnings "${rawUrl}"`,
        { timeout: 40_000 },
      );

      const raw = JSON.parse(stdout);
      return this.buildInfoResponse(raw);

    } catch (err) {
      this.logger.error(`extractInfo failed: ${err.message}`);
      throw new BadRequestException(this.friendlyError(err.message));
    }
  }

  // ═══════════════════════════════════════════════════════
  // 2. STREAM VIDEO to response (server proxies the bytes)
  //    Use this if you want your server to proxy the download
  //    instead of giving the CDN URL to the client directly.
  //    Useful when CDN URLs expire before the client can use them.
  // ═══════════════════════════════════════════════════════
  spawnDownloadStream(rawUrl: string, formatId: string) {
    this.validateUrl(rawUrl);
    this.logger.log(`Streaming: ${rawUrl} [format=${formatId}]`);

    // yt-dlp writes the video bytes to stdout — we pipe that to HTTP response
    return spawn('yt-dlp', [
      '--no-playlist',
      '-f', formatId,          // e.g. "22" or "bestvideo+bestaudio/best"
      '-o', '-',               // output to stdout
      '--no-warnings',
      rawUrl,
    ]);
  }

  // ═══════════════════════════════════════════════════════
  // 3. PLAYLIST — extract all entries (titles + urls)
  // ═══════════════════════════════════════════════════════
  async extractPlaylist(rawUrl: string): Promise<PlaylistResponse> {
    this.validateUrl(rawUrl);
    this.logger.log(`Extracting playlist: ${rawUrl}`);

    try {
      // --flat-playlist → fast, only metadata, no format URLs per video
      const { stdout } = await execAsync(
        `yt-dlp --dump-json --flat-playlist --no-warnings "${rawUrl}"`,
        { timeout: 60_000 },
      );

      // Each line is a separate JSON object
      const entries = stdout
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const e = JSON.parse(line);
          const dur = e.duration ?? 0;
          return {
            id: e.id ?? '',
            title: e.title ?? 'Unknown',
            thumbnail: e.thumbnail ?? e.thumbnails?.[0]?.url ?? '',
            duration: dur,
            durationFormatted: this.formatDuration(dur),
            url: e.url ?? e.webpage_url ?? '',
          };
        });

      return {
        title: entries[0]?.title ?? 'Playlist',
        uploader: 'Unknown',
        count: entries.length,
        entries,
      };

    } catch (err) {
      this.logger.error(`extractPlaylist failed: ${err.message}`);
      throw new BadRequestException(this.friendlyError(err.message));
    }
  }

  // ═══════════════════════════════════════════════════════
  // 4. SEARCH YouTube (returns top 5 results)
  // ═══════════════════════════════════════════════════════
  async search(query: string): Promise<PlaylistResponse> {
    if (!query || query.trim().length < 2) {
      throw new BadRequestException('Search query too short');
    }
    this.logger.log(`Searching: ${query}`);

    try {
      // ytsearch5: → top 5 results from YouTube
      const { stdout } = await execAsync(
        `yt-dlp --dump-json --flat-playlist --no-warnings "ytsearch5:${query}"`,
        { timeout: 30_000 },
      );

      const entries = stdout
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const e = JSON.parse(line);
          const dur = e.duration ?? 0;
          return {
            id: e.id ?? '',
            title: e.title ?? 'Unknown',
            thumbnail: e.thumbnail ?? `https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`,
            duration: dur,
            durationFormatted: this.formatDuration(dur),
            url: `https://www.youtube.com/watch?v=${e.id}`,
          };
        });

      return {
        title: `Search: ${query}`,
        uploader: '',
        count: entries.length,
        entries,
      };

    } catch (err) {
      this.logger.error(`search failed: ${err.message}`);
      throw new BadRequestException('Search failed. Try again.');
    }
  }

  // ═══════════════════════════════════════════════════════
  // 5. HEALTH CHECK
  // ═══════════════════════════════════════════════════════
  async health() {
    try {
      const { stdout: version } = await execAsync('yt-dlp --version');
      const { stdout: ffmpeg } = await execAsync('ffmpeg -version').catch(() => ({ stdout: 'not found' }));
      return {
        status: 'ok',
        ytdlp: version.trim(),
        ffmpeg: ffmpeg.split('\n')[0].trim(),
      };
    } catch {
      throw new ServiceUnavailableException('yt-dlp is not installed on the server');
    }
  }

  // ═══════════════════════════════════════════════════════
  // PRIVATE HELPERS
  // ═══════════════════════════════════════════════════════

  private buildInfoResponse(raw: any): VideoInfoResponse {
    const formats = this.parseFormats(raw);

    return {
      title: raw.title ?? 'Unknown',
      thumbnail: raw.thumbnail ?? raw.thumbnails?.[0]?.url ?? '',
      duration: raw.duration ?? 0,
      durationFormatted: this.formatDuration(raw.duration ?? 0),
      uploader: raw.uploader ?? raw.channel ?? 'Unknown',
      platform: raw.extractor ?? 'unknown',
      viewCount: raw.view_count ?? 0,
      likeCount: raw.like_count ?? 0,
      description: (raw.description ?? '').slice(0, 500), // trim long descriptions
      formats,
    };
  }

  private parseFormats(raw: any): VideoFormat[] {
    const rawFormats: any[] = raw.formats ?? [];
    const result: VideoFormat[] = [];

    for (const f of rawFormats) {
      const hasVideo = f.vcodec && f.vcodec !== 'none';
      const hasAudio = f.acodec && f.acodec !== 'none';
      const ext = f.ext ?? 'mp4';
      const height = f.height ?? 0;
      const filesize = f.filesize ?? f.filesize_approx ?? 0;

      // Skip formats without a usable URL
      if (!f.url) continue;

      // Build human-readable label
      let label: string;
      if (hasVideo && hasAudio) {
        label = height ? `${height}p` : 'Best';
      } else if (hasVideo && !hasAudio) {
        label = height ? `${height}p (video only)` : 'Video only';
      } else if (!hasVideo && hasAudio) {
        label = 'Audio only';
      } else {
        continue; // skip useless formats
      }

      result.push({
        formatId: f.format_id,
        label,
        ext,
        filesize,
        filesizeFormatted: filesize ? this.formatSize(filesize) : 'Unknown size',
        hasVideo,
        hasAudio,
        url: f.url,    // ← direct CDN URL
        type: hasVideo ? 'video' : 'audio',
      });
    }

    // Sort: highest resolution first, audio at bottom
    return result
      .sort((a, b) => {
        if (a.type === 'audio' && b.type !== 'audio') return 1;
        if (b.type === 'audio' && a.type !== 'audio') return -1;
        return parseInt(b.label) - parseInt(a.label);
      })
      // Remove duplicate labels (keep first = best)
      .filter((f, i, arr) => arr.findIndex(x => x.label === f.label) === i);
  }

  // Block shell injection — never pass raw user input to shell
  private validateUrl(url: string): void {
    if (!url?.trim()) throw new BadRequestException('URL is required');

    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error();
      }
    } catch {
      throw new BadRequestException('Invalid URL format');
    }

    const blocked = [';', '&&', '||', '`', '$', '|', '>', '<', '\n', '\r', '"'];
    for (const ch of blocked) {
      if (url.includes(ch)) throw new BadRequestException('Invalid URL');
    }
  }

  private friendlyError(msg: string): string {
    if (msg.includes('Video unavailable')) return 'Video is unavailable or deleted';
    if (msg.includes('Private video'))     return 'This video is private';
    if (msg.includes('Sign in'))           return 'This video requires sign-in';
    if (msg.includes('Unsupported URL'))   return 'This platform is not supported';
    if (msg.includes('timed out'))         return 'Request timed out — try again';
    if (msg.includes('HTTP Error 429'))    return 'YouTube rate limited the server — try again in a minute';
    if (msg.includes('ERROR'))             return msg.split('ERROR:').pop()?.trim() ?? 'Extraction failed';
    return 'Could not extract video. Check the URL and try again.';
  }

  private formatDuration(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`;
  }

  private formatSize(bytes: number): string {
    const gb = bytes / 1024 ** 3;
    const mb = bytes / 1024 ** 2;
    const kb = bytes / 1024;
    if (gb >= 1) return `${gb.toFixed(2)} GB`;
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    if (kb >= 1) return `${kb.toFixed(0)} KB`;
    return `${bytes} B`;
  }
}
