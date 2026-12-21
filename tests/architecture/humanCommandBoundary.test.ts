import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import type { HumanCommandType } from '../../src/game/simulation/bridge/humanCommandCodec';

const src = join(__dirname, '..', '..', 'src');

// Inventory literal access, including extracting a method before calling it.
// Dynamic property names and intentionally obscured aliases are outside this
// check. Behavior and actual save/load are covered in humanOrderFacades.
function census(file: string, source: string) {
  const submissions: string[] = [];
  const admissions: string[] = [];
  const gestures: string[] = [];
  const methods = new Set(['submit', 'submitWithResult', 'transaction']);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);

  function member(name: string, node: ts.Node) {
    if (!methods.has(name)) return;
    // The recording mirror uses IndexedDB transactions.
    if (name === 'transaction' && file.startsWith('game/recording/IndexedDB')
      && ts.isPropertyAccessExpression(node) && node.expression.getText(tree) === 'db') return;
    submissions.push(file + ' ' + name);
  }

  function visit(node: ts.Node): void {
    if (ts.isPropertyAccessExpression(node)) member(node.name.text, node);
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
      member(node.argumentExpression.text, node);
    }
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = node.propertyName ?? node.name;
      if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) member(name.text, node);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === 'admitHumanCommand') {
        const type = node.arguments[1];
        admissions.push(type && ts.isStringLiteralLike(type) ? type.text : 'unclassified in ' + file);
      }
      if (node.expression.text === 'gesture' && ts.isPropertyAssignment(node.parent)) {
        gestures.push(node.parent.name.getText(tree));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return { submissions, admissions, gestures };
}

describe('human order boundary', () => {
  it('detects direct, computed and aliased engine methods without counting comments', () => {
    const sample = [
      '// world.submitWithResult(type, data)',
      'world.submit(type, data);',
      'const submit = bridge.world["submitWithResult"];',
      'const { submitWithResult: send } = world;',
      'bridge.world?.transaction();',
    ].join('\n');
    expect(census('x', sample).submissions).toEqual([
      'x submit', 'x submitWithResult', 'x submitWithResult', 'x transaction',
    ]);
  });

  it('all gesture methods and admitted payloads have a home, only tick and replay drains submit', () => {
    const present = { submissions: [] as string[], admissions: [] as string[], gestures: [] as string[] };
    for (const relative of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      const file = relative.replaceAll('\\', '/');
      if (!/\.tsx?$/.test(file)) continue;
      const source = readFileSync(join(src, file), 'utf8');
      if (!/\b(submit|submitWithResult|transaction|admitHumanCommand|gesture)\b/.test(source)) continue;
      const found = census(file, source);
      present.submissions.push(...found.submissions);
      present.admissions.push(...found.admissions);
      present.gestures.push(...found.gestures);
    }
    expect(present.submissions.sort()).toEqual([
      'game/replay/ReplayController.ts submitWithResult',
      'game/simulation/bridge/humanCommandBoundary.ts submitWithResult',
      'game/simulation/dispatcher.ts submitWithResult',
    ]);
    const api = readFileSync(join(src, 'game/simulation/simulationBridgeTypes.ts'), 'utf8');
    const names = /^(?:issue|queue|setSelection|deleteSelected|confirmBuildingPlacement|sendTribute)/;
    const methods = [...api.matchAll(/^\s{2}(\w+)\(/gm)].map((match) => match[1]!).filter((name) => names.test(name));
    expect(methods.length).toBeGreaterThan(0);
    expect(present.gestures.sort()).toEqual(methods.sort());

    // Compile-time exhaustiveness for the full set of persistable human
    // payloads, even routes that share the same public gesture.
    const types = {
      // Queued and plain walks now use the same admission in unitCommandOps.
      'unit.move': 1, 'entity.delete': 2, 'unit.attackGround': 1, 'unit.attack': 1, 'unit.gather': 1, 'unit.dropOff': 1, 'unit.seekShelter': 1, 'unit.stop': 1,
      'unit.stance': 1, 'unit.formation': 1, 'unit.attackMove': 1, 'unit.patrol': 1, 'unit.context': 1,
      'unit.contextAtEntity': 1, 'sheep.move': 1, 'monk.contextAtEntity': 1, 'monk.dropRelic': 1,
      'queue.train': 1, 'queue.research': 1, 'market.action': 1, 'tribute.send': 1,
      'building.placeConfirm': 1, 'building.setRallyPoint': 2, 'building.action': 1,
    } satisfies Record<HumanCommandType, number>;
    const expected = Object.entries(types).flatMap(([type, count]) => Array<string>(count).fill(type));
    expect(present.admissions.sort()).toEqual(expected.sort());
  });
});
