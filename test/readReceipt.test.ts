import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import type { Features } from '../src/shared/model';
import app from '../src/worker/index';

type SentBody = { messages: [{ content: [{ type: string }] }] };

const withKey = { ...env, ANTHROPIC_API_KEY: 'test-key' };
const answer = { amount: '1,245.90', date: '2026-12-20', vendor: ' Roof Co ', description: 'Roof repair' };

afterEach(() => vi.unstubAllGlobals());

function stubAnswer(body: unknown, stopReason = 'end_turn') {
  const content = [{ type: 'text', text: JSON.stringify(body) }];
  const reply = { id: 'm1', type: 'message', role: 'assistant', content, stop_reason: stopReason, usage: {} };
  const send = vi.fn(async (_url: unknown, _init?: RequestInit) => Response.json(reply));
  vi.stubGlobal('fetch', send);
  return send;
}

let readCount = 0;
function read(contentType = 'image/jpeg', settings: typeof env = withKey) {
  // Distinct bytes per call so the server-side read cache never leaks between tests.
  const bytes = new Uint8Array([1, 2, 3, ++readCount]);
  const init = { method: 'POST', body: bytes, headers: { 'Content-Type': contentType } };
  return app.request('http://localhost/api/receipts/read', init, settings);
}

async function features(settings: typeof env) {
  return (await app.request('http://localhost/api/features', {}, settings)).json<Features>();
}

function sentFile(send: ReturnType<typeof stubAnswer>) {
  const body = JSON.parse(send.mock.calls[0]?.[1]?.body as string) as SentBody;
  return body.messages[0].content[0];
}

it('is off and sends nothing when there is no key', async () => {
  const send = stubAnswer(answer);
  expect(await features(env)).toEqual({ readReceipts: false });
  expect((await read('image/jpeg', env)).status).toBe(404);
  expect(send).not.toHaveBeenCalled();
});

it('returns cleaned details from a photo', async () => {
  const send = stubAnswer(answer);
  expect(await features(withKey)).toEqual({ readReceipts: true });
  const response = await read();
  expect(await response.json()).toEqual({
    amountCents: 124590,
    entryDate: '2026-12-20',
    vendor: 'Roof Co',
    description: 'Roof repair',
  });
  expect(sentFile(send)).toEqual({
    type: 'image',
    source: { type: 'base64', media_type: 'image/jpeg', data: 'AQIDAg==' },
  });
});

it('sends a PDF as a document', async () => {
  const send = stubAnswer(answer);
  expect((await read('application/pdf')).status).toBe(200);
  expect(sentFile(send).type).toBe('document');
});

it('leaves out an amount or date it cannot trust', async () => {
  stubAnswer({ ...answer, amount: 'about 40', date: '2026-02-31' });
  expect(await (await read()).json()).toMatchObject({ amountCents: null, entryDate: null });
});

it('refuses file types it cannot read without sending them', async () => {
  const send = stubAnswer(answer);
  expect((await read('image/heic')).status).toBe(400);
  expect((await read('text/html')).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
});

it('reports a failed read when the answer is unfinished or the key is wrong', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  stubAnswer(answer, 'max_tokens');
  expect((await read()).status).toBe(502);
  vi.stubGlobal('fetch', async () => Response.json({ error: { message: 'bad key' } }, { status: 401 }));
  expect((await read()).status).toBe(502);
});
