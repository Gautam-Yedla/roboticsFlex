import { buildApp } from './app';
import { defaultConfig } from './config';

const app = await buildApp(defaultConfig);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ host: defaultConfig.host, port: defaultConfig.port });
