// Local Temporal dev server with the Web UI. For development only:
// workflow history lives in memory and is lost when the process stops.
import { TestWorkflowEnvironment } from '@temporalio/testing';

const env = await TestWorkflowEnvironment.createLocal({
  server: {
    executable: { type: 'cached-download', version: 'v1.10.1' },
    startupTimeout: '1 minute',
    port: 7233,
    ui: true,
  },
});

console.log('Temporal server is running on localhost:7233.');
console.log('Temporal Web UI: http://localhost:8233');

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await env.teardown();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

setInterval(() => {}, 60000);