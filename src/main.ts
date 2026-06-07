import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // ✅ Allow Android / web clients
  app.enableCors({ origin: '*', methods: ['GET', 'POST'] });

  // ✅ Validate all query params
  app.useGlobalPipes(new ValidationPipe({ transform: true }));

  // ✅ Global prefix — all routes: /api/v1/...
  app.setGlobalPrefix('api/v1');

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  logger.log(`🚀 Server running on http://localhost:${port}/api/v1`);
}
bootstrap();
