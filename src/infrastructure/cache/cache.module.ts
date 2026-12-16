import { Module } from '@nestjs/common';
import { CACHE_PORT } from '../../shared/cache/cache.port';
import { RedisModule } from '../redis/redis.module';
import { RedisCacheService } from './cache.service';

@Module({
  imports: [RedisModule],
  providers: [{ provide: CACHE_PORT, useClass: RedisCacheService }],
  exports: [CACHE_PORT],
})
export class CacheModule {}
