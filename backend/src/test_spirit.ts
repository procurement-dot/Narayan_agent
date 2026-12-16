import assert from 'node:assert/strict';
import express from 'express';
import { z } from 'zod';
import { spiritRouter } from './features/spirit/spirit.routes.js';

async function run() {
  const app = express();
  app.use(express.json());
  app.use('/api/spirit', spiritRouter);
  const server = app.listen(0);

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const address = server.address();
    assert(address && typeof address !== 'string');
    const baseUrl = `http://127.0.0.1:${address.port}/api/spirit`;

    const reflectionResponse = await fetch(`${baseUrl}/reflect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        thought: 'How can I respond more thoughtfully?',
        category: 'spiritual',
        traditionId: 'krishnamurti',
      }),
    });
    assert.equal(reflectionResponse.status, 200);
    const reflection = z
      .object({ traditionId: z.string(), insight: z.string() })
      .parse(await reflectionResponse.json());
    assert.equal(reflection.traditionId, 'krishnamurti');
    assert.equal(typeof reflection.insight, 'string');

    const invalidResponse = await fetch(`${baseUrl}/reflect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ thought: '', category: 'spiritual', traditionId: 'krishnamurti' }),
    });
    assert.equal(invalidResponse.status, 400);
    console.log('Spirit route checks passed.');
  } finally {
    const closed = new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    server.closeAllConnections();
    await closed;
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
