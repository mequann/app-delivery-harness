import { test } from 'node:test';
import assert from 'node:assert/strict';
import { salvageCutOffWrite } from '../src/builders/coder.js';

test('a write cut off at the output limit keeps its complete lines', () => {
  const full = JSON.stringify({ action: 'write_file', path: 'app/server.js', content: 'const a = "x\\ty";\nconst b = 2;\nconst c = 3;\n' });
  const cut = full.slice(0, full.indexOf('const c') + 4); // cut mid-line
  assert.deepEqual(salvageCutOffWrite('```json\n' + cut), { action: 'write_file', path: 'app/server.js', content: 'const a = "x\\ty";\nconst b = 2;\n' });
  // cut right after a backslash or inside a \u escape: still parses
  assert.equal(salvageCutOffWrite('{"action":"write_file","path":"app/x.js","content":"line1\\nline2\\')?.content, 'line1\n');
  assert.equal(salvageCutOffWrite('{"action":"append_file","path":"app/x.js","content":"line1\\nab\\u00')?.content, 'line1\n');
  assert.equal(salvageCutOffWrite('{"action":"read_file","path":"app/x.js"'), null);
  assert.equal(salvageCutOffWrite('{"action":"write_file","path":"app/x.js","content":"no newline yet'), null);
});
