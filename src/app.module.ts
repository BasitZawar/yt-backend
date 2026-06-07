import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { VideoModule } from './video/video.module';

@Module({
  imports: [
    // Rate limit: 30 requests per minute per IP
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 30 }]),
    VideoModule,
  ],
})
export class AppModule {}
