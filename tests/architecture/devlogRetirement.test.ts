import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('the docs root contains no retired log or capture tree', () => {
  expect(readdirSync(join(root, 'docs')).filter(name => /^devlog$/i.test(name))).toEqual([]);
});

test('local instructions do not put the log back into the workflow', () => {
  for (const file of ['AGENTS.md', 'docs/architecture/ARCHITECTURE.md', 'design/roadmap.md']) {
    const local = readFileSync(join(root, file), 'utf8')
      .replace(/<!-- FLEET-CANON:BEGIN[^>]*-->[\s\S]*?<!-- FLEET-CANON:END -->/, '');
    expect(local.match(/\bdevlogs?\b/gi) ?? [], file).toEqual([]);
  }
});

// R24 retired the log. Check literal paths (including join arguments) in
// tooling, without rewriting past review inputs or historical Git fixtures.
test('scripts and documentation checks cannot depend on the retired directory', () => {
  const failures: string[] = [];
  for (const folder of ['scripts', 'tests/architecture']) {
    const files = readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
      .filter(file => /\.[cm]?[jt]s$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(join(root, folder, file), 'utf8');
      if (/[/\\'"`]devlog[/\\'"`]/i.test(source)) failures.push(join(folder, file));
    }
  }
  expect(failures).toEqual([]);
});
