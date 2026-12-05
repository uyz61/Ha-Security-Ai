import test from 'node:test';
import assert from 'node:assert/strict';
import { parseApiPayload } from './safeFetch';

test('parseApiPayload parses valid JSON payloads', () => {
  const result = parseApiPayload<{ ok: boolean }>('{"ok":true}', 200, 'application/json');
  assert.equal(result.ok, true);
});

test('parseApiPayload throws clear Turkish diagnostic instead of SyntaxError when HTML doctype is returned', () => {
  assert.throws(
    () => parseApiPayload('<!doctype html><html><body>loading</body></html>', 200, 'text/html'),
    /HTML yanıtı döndürdü/
  );
});

test('parseApiPayload handles empty response body cleanly', () => {
  const empty = parseApiPayload<Record<string, unknown>>('   ', 204, '');
  assert.deepEqual(empty, {});
});
