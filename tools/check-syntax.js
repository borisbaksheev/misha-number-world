// Syntax-checks scripts with JavaScriptCore (Safari's engine) without running
// them. sw.js is a classic script; everything else is an ES module.
// Usage: jsc -m tools/check-syntax.js -- file1.js file2.js …
const files = globalThis.arguments || [];
let bad = 0;
for (const file of files) {
  try {
    const source = readFile(file);
    if (/(^|\/)sw\.js$/.test(file)) checkSyntax(file); // takes a path
    else checkModuleSyntax(source);
  } catch (e) {
    bad++;
    print(`${file}: ${e}`);
  }
}
if (bad) throw new Error(`${bad} file(s) failed the syntax check`);
print(`Syntax OK (${files.length} files)`);
