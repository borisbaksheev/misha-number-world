// Runs all unit tests plus the UI tests in a real browser (tests/index.html).
import { run } from './harness.js';
import './unit/bigint.test.js';
import './unit/calculator.test.js';
import './unit/format.test.js';
import './unit/app.test.js';
import './unit/blocks.test.js';
import './unit/sw.test.js';
import './unit/click.test.js';
import './dom/ui.test.js';
import './dom/click.test.js';

const out = document.getElementById('results');
const lines = [];
const result = await run((line) => {
  lines.push(line);
  out.textContent = lines.join('\n');
});
out.classList.add(result.failed ? 'fail' : 'pass');
window.__testResults = { ...result, lines };
