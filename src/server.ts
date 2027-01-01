import { createApp } from './app.js';
import { createDatabase } from './database/database.js';

const port = Number(process.env.PORT ?? 3000);
const db = createDatabase();
const app = createApp(db);

const server = app.listen(port, () => {
  console.log(`Roulette Intelligence Agent API listening on http://localhost:${port}`);
  console.log('European roulette enabled. Valid spin values: 0-36.');
});

function shutdown(signal: string) {
  console.log(`\n${signal} received. Shutting down...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
