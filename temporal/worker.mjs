import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { loadClientConnectConfig } from '@temporalio/envconfig';
import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities.mjs';
import { TASK_QUEUE } from './shared.mjs';

// The activities call the real server services, so load the server's env file
// and connect to the same MongoDB the API uses.
const serverDir = new URL('../healthgrid360_server/', import.meta.url);
loadEnv({ path: fileURLToPath(new URL('.env', serverDir)), quiet: true });
const { connectDatabase } = await import(
  new URL('src/app/config/db.ts', serverDir).href
);
await connectDatabase();

const { connectionOptions, namespace } = loadClientConnectConfig();
const connection = await NativeConnection.connect(connectionOptions);

const worker = await Worker.create({
  connection,
  namespace,
  taskQueue: TASK_QUEUE,
  workflowsPath: fileURLToPath(new URL('./workflows.mjs', import.meta.url)),
  activities,
});

console.info(`Temporal worker listening on task queue "${TASK_QUEUE}".`);
try {
  await worker.run();
} finally {
  await connection.close();
}