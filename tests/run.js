// Runs the unit tests in JavaScriptCore (`make test`) or Node (`node tests/run.js`).
import { run } from './harness.js';
import './unit/bigint.test.js';
import './unit/calculator.test.js';
import './unit/format.test.js';
import './unit/app.test.js';
import './unit/blocks.test.js';
import './unit/sw.test.js';
import './unit/click.test.js';

const g = /** @type {any} */ (globalThis);
const log = typeof g.print === 'function' ? g.print : console.log;

const { failed } = await run(log);
if (failed) {
  if (g.process) g.process.exitCode = 1;
  else throw new Error(`${failed} test(s) failed`);
}
