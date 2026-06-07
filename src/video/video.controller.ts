import {
  Controller,
  Get,
  Query,
  Res,
  BadRequestException,
  UseGuards,
  Logger,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Response } from 'express';
import { VideoService } from './video.service';

@Controller('video')
@UseGuards(ThrottlerGuard)
export class VideoController {
  private readonly logger = new Logger(VideoController.name);

  constructor(private readonly videoService: VideoService) {}

  // ───────────────────────────────────────────────────────
  // GET /api/v1/video/info?url=https://youtube.com/watch?v=xxx
  //
  // Returns: video title, thumbnail, duration, uploader,
  //          and array of all downloadable formats with CDN URLs.
  //
  // Android app calls this first, shows quality picker to user,
  // then downloads directly from the CDN URL in the chosen format.
  // ───────────────────────────────────────────────────────
  @Get('info')
  async getInfo(@Query('url') url: string) {
    if (!url) throw new BadRequestException('url param is required');
    return this.videoService.extractInfo(url);
  }

  // ───────────────────────────────────────────────────────
  // GET /api/v1/video/stream?url=...&format=22
  //
  // Server streams the video bytes directly to the client.
  // Use this as a fallback when CDN URLs expire too quickly.
  //
  // format: yt-dlp format ID (from /info response → formats[].formatId)
  //         or use "bestvideo+bestaudio/best" for automatic best quality
  // ───────────────────────────────────────────────────────
  @Get('stream')
  async stream(
    @Query('url') url: string,
    @Query('format') format: string = 'bestvideo+bestaudio/best',
    @Query('filename') filename: string = 'video',
    @Res() res: Response,
  ) {
    if (!url) throw new BadRequestException('url param is required');

    // Set headers so browser/Android treats it as a download
    const safeFilename = filename.replace(/[^a-zA-Z0-9.\-_\s]/g, '').slice(0, 100);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.mp4"`);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Transfer-Encoding', 'chunked');

    const ytProcess = this.videoService.spawnDownloadStream(url, format);

    // Pipe yt-dlp stdout → HTTP response
    ytProcess.stdout.pipe(res);

    ytProcess.stderr.on('data', (data) => {
      this.logger.debug(`yt-dlp stderr: ${data}`);
    });

    ytProcess.on('error', (err) => {
      this.logger.error(`Stream process error: ${err.message}`);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Stream failed' });
      }
    });

    ytProcess.on('close', (code) => {
      this.logger.log(`Stream ended with code ${code}`);
      if (!res.writableEnded) res.end();
    });

    // Kill yt-dlp if client disconnects
    res.on('close', () => {
      ytProcess.kill();
      this.logger.log('Client disconnected — killed yt-dlp process');
    });
  }

  // ───────────────────────────────────────────────────────
  // GET /api/v1/video/playlist?url=https://youtube.com/playlist?list=xxx
  //
  // Returns list of all videos in a YouTube playlist.
  // ───────────────────────────────────────────────────────
  @Get('playlist')
  async getPlaylist(@Query('url') url: string) {
    if (!url) throw new BadRequestException('url param is required');
    return this.videoService.extractPlaylist(url);
  }

  // ───────────────────────────────────────────────────────
  // GET /api/v1/video/search?q=rickroll
  //
  // Searches YouTube and returns top 5 results.
  // ───────────────────────────────────────────────────────
  @Get('search')
  async search(@Query('q') query: string) {
    if (!query) throw new BadRequestException('q param is required');
    return this.videoService.search(query);
  }

  // ───────────────────────────────────────────────────────
  // GET /api/v1/video/health
  //
  // Checks if yt-dlp and ffmpeg are installed and working.
  // ───────────────────────────────────────────────────────
  @Get('health')
  async health() {
    return this.videoService.health();
  }
}
