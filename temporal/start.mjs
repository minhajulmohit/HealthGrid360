import { Client, Connection } from '@temporalio/client';
import { loadClientConnectConfig } from '@temporalio/envconfig';
import { TASK_QUEUE, WORKFLOW_TYPE } from './shared.mjs';

const [slotId, patientId, doctorId, date, ...noteParts] = process.argv.slice(2);

if (!slotId || !patientId) {
  console.error(
    'Usage: npm run temporal:start -- <slotId> <patientId> [doctorId] [date] [patientNotes]',
  );
  process.exit(1);
}

const appointment = { slotId };
if (doctorId) appointment.doctorId = doctorId;
if (date) appointment.date = date;
const patientNotes = noteParts.join(' ').trim();
if (patientNotes) appointment.patientNotes = patientNotes;

const { connectionOptions, namespace } = loadClientConnectConfig();
const connection = await Connection.connect(connectionOptions);
const client = new Client({ connection, namespace });

try {
  const workflowId = `appointment-checkout-${slotId}-${Date.now()}`;
  const result = await client.workflow.execute(WORKFLOW_TYPE, {
    taskQueue: TASK_QUEUE,
    workflowId,
    args: [{ patientId, appointment }],
  });
  console.log(`Workflow ${workflowId} completed.`);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await connection.close();
}