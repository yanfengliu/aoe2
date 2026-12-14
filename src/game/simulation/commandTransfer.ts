import type { PendingCommandsQueue } from './dispatcher';
import type { GameWorld } from './bridge/pureHelpers';

// Command, execution and diff observers can call the bridge synchronously.
// Never let a nested step touch the accumulator, or an input or save split a
// batch of handlers. Only the recorder may serialize after the output tail.
const active = new WeakMap<object, PendingCommandsQueue | null>();
const steps = new WeakMap<object, 'executing' | 'output-ready'>();

function assertNoTransfer(world: object): void {
  if (active.has(world)) throw new Error('Finish the current command transfer first.');
}

export function assertStableCommands(world: object): void {
  assertNoTransfer(world);
  if (steps.has(world)) throw new Error('Finish the current live step first.');
}

export function assertSnapshotReady(world: GameWorld): void {
  assertNoTransfer(world);
  if (steps.get(world) === 'executing') throw new Error('Finish the current live step first.');
}

export function guardLiveStep<T>(world: GameWorld, step: (deltaMs: number) => T) {
  return (deltaMs: number): T => {
    assertStableCommands(world);
    steps.set(world, 'executing');
    try {
      return step(deltaMs);
    } finally {
      steps.delete(world);
    }
  };
}

export function beginLiveTick(world: GameWorld): void {
  if (steps.has(world)) steps.set(world, 'executing');
}

export function finishTickOutput(world: GameWorld): void {
  if (steps.has(world)) steps.set(world, 'output-ready');
}

export function withCommandTransfer<T>(
  world: GameWorld, gesture: PendingCommandsQueue | null, transfer: () => T,
): T {
  if (gesture) assertStableCommands(world);
  else assertNoTransfer(world); // The internal drain is part of a live step.
  active.set(world, gesture);
  try {
    return transfer();
  } finally {
    active.delete(world);
  }
}

export function currentHumanGesture(world: GameWorld): PendingCommandsQueue {
  const queue = active.get(world);
  if (!queue) throw new Error('Human commands require a live input gesture.');
  return queue;
}
