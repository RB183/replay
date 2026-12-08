import Redis, { type RedisOptions } from 'ioredis';

const redisHost = process.env.REDIS_HOST || 'localhost';
const redisPort = Number(process.env.REDIS_PORT || 6379);
const redisUrl = process.env.REDIS_URL;

export const redisOptions: RedisOptions = {
  host: redisHost,
  port: redisPort,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
};

export const redis = redisUrl
  ? new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    })
  : new Redis(redisOptions);

redis.on('error', (err) => {
  console.error('[Redis] Connection error:', err.message);
});

export function createRedisConnection(): Redis {
  return redisUrl
    ? new Redis(redisUrl, {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      })
    : new Redis(redisOptions);
}
