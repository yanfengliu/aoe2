// Keep the CLI callable in-process so the tests use the same loader and
// exit status without recompiling the game's TypeScript tree per case.
import console from 'node:console';
import { SessionReplayer } from 'civ-engine';
import { readBundleFile } from '../src/game/playtest/bundleIo.ts';
import { createReplayJsonReader } from '../src/game/recording/replayJsonReader.ts';
import { replaySelfCheckEvidenceFromResult } from '../src/game/playtest/selfImprovementLoop.ts';
import { createReplayAdvance } from '../src/game/replay/createReplayAdvance.ts';
import { normalizeReplayEnd } from '../src/game/replay/normalizeReplayEnd.ts';
import { parseScoreLimit, recordedTimer, replayClockFactory } from '../src/game/replay/replayScoreTimer.ts';
import { indexCommands } from '../src/game/replay/replayControllerHelpers.ts';
import { isEnemyOwner } from '../src/game/simulation/alliances.ts';
import { playerTeamsCodec } from '../src/game/simulation/bridge/bridgeStateSerialize.ts';
import { isDeCivilianUnit } from '../src/game/simulation/deCivilianUnits.ts';
import { getReplayWorldContext } from '../src/game/simulation/replay/replayWorldContext.ts';
import { createReplayWorldOnly } from '../src/game/simulation/replay/createReplayWorldOnly.ts';
import { makeReplayBridge } from '../src/game/simulation/replay/makeReplayBridge.ts';

const defaultTicks = [0, 250, 500, 700, 900, 1200, 1800, 2500, 3500, 5000, 7000, 9000];
const pad = (s, n) => String(s).padStart(n);
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const interval = ({ fromTick, toTick }) => `(${fromTick},${toTick}]`;

export function runReplayInspect(args, output = console) {
  const trace = args.includes('--trace');
  const verify = trace || args.includes('--verify');
  const lengthIndex = args.indexOf('--game-length');
  const gameLength = lengthIndex < 0 ? undefined : parseScoreLimit(args[lengthIndex + 1] ?? '');
  if (lengthIndex !== args.lastIndexOf('--game-length') || (lengthIndex >= 0 && gameLength === undefined)) {
    output.error('Use --game-length once with the original positive integer tick limit.');
    return 2;
  }
  const argv = args.filter((arg, i) => arg !== '--verify' && arg !== '--trace'
    && (lengthIndex < 0 || (i !== lengthIndex && i !== lengthIndex + 1)));
  const bundlePath = argv.find((a) => !a.startsWith('--'));
  const ti = argv.indexOf('--ticks');
  const di = argv.indexOf('--detail');
  const detailTick = di >= 0 ? Number(argv[di + 1]) : undefined;
  const ownerArg = di >= 0 ? argv[di + 2] : undefined;
  const detailOwner = ownerArg === undefined || ownerArg.startsWith('--') ? 2 : Number(ownerArg);
  if (!bundlePath || (ti >= 0 && !argv[ti + 1])
      || (di >= 0 && (!Number.isSafeInteger(detailTick) || detailTick < 0
        || !Number.isSafeInteger(detailOwner) || detailOwner < 1))) {
    output.error('usage: replay-inspect <bundle.json> [--ticks a,b,c] [--detail tick [owner]] [--game-length ticks] [--verify] [--trace]');
    return 2;
  }

  let replayer;
  let detailWorld;
  let status = 0;
  try {
    // Full-length recordings can exceed V8's single-string limit.
    const bundle = readBundleFile(bundlePath, label => createReplayJsonReader(label, trace ? 'trace' : 'writable'));
    const source = normalizeReplayEnd(bundle);
    const timer = recordedTimer(source);
    if (gameLength !== undefined && !timer) {
      output.error('Cannot use --game-length without a recorded score timer.');
      return 2;
    }
    if (timer && timer.defaultTicks === undefined && gameLength === undefined) {
      throw new Error('Timed playtest. Supply the original --game-length in ticks from the harness.');
    }
    if (source.metadata.endTick !== bundle.metadata.endTick) {
      output.log('[replay-inspect] repaired bundle endTick ' + bundle.metadata.endTick + ' -> ' + source.metadata.endTick
        + ' (legacy metadata normalization, writer attribution unknown)\n');
    }
    const byTick = verify ? indexCommands(source.commands) : undefined;
    const makeWorld = replayClockFactory(source, createReplayWorldOnly, gameLength);
    replayer = SessionReplayer.fromBundle(source, {
      worldFactory: makeWorld,
      advance: createReplayAdvance(source, byTick),
      // Replay substitutes the command drain and AI systems, as in ReplayController.
      skipRegistrationCheck: true,
    });
    if (di >= 0) {
      try {
        detailWorld = replayer.openAt(detailTick);
      } catch (error) {
        output.error(`Detail at tick ${detailTick} failed | ${error instanceof Error ? error.message : String(error)}`);
        return 1;
      }
    }
    if (verify) {
      const issue = recordingAudit(source);
      const result = replayer.selfCheck({ checkSubmissions: true, checkTickDiffs: trace });
      status = verifyReplay(result, source, bundlePath, output, issue, trace);
      // A disputed command stream cannot support an authoritative seek.
      if (issue || result.submissionDivergences?.length) return status;
    }
  } catch (error) {
    if (verify) {
      output.error(`[replay-inspect] selfCheck ERROR for ${bundlePath}`);
      output.error('Coverage unavailable');
    }
    if (error?.code === 'invalid_submission_tick') {
      output.error(`First issue at tick ${error.details?.tick ?? '(invalid)'} | submission outside the recorded interval`);
    } else {
      output.error(`First issue | ${error instanceof Error ? error.message : String(error)}`);
    }
    return 1;
  }

  // Verification alone needs no extra seeks. Explicit samples remain
  // available for diagnosing a divergence without changing its exit status.
  if (!verify || ti >= 0) {
    const ticks = ti >= 0 ? argv[ti + 1].split(',').map(Number) : defaultTicks;
    printSamples(replayer, bundlePath, ticks, output);
  }
  if (detailWorld) printDetail(detailWorld, detailTick, detailOwner, output);
  return status;
}

// The engine compares submission results within each replay segment.
// Keep the game's cross-segment sequence and execution link checks.
function recordingAudit(source) {
  const { startTick: start, endTick, persistedEndTick, incomplete } = source.metadata;
  const end = incomplete ? persistedEndTick : endTick;
  const inRange = (tick) => Number.isSafeInteger(tick) && start < tick && tick <= end;
  let first;
  const note = (tick, detail) => {
    if (!Number.isSafeInteger(tick)) tick = start;
    if (!first || tick < first.tick) first = { tick, detail };
  };
  if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(end) || end < start) {
    throw new Error('Invalid replay tick bounds.');
  }
  if (source.initialSnapshot.tick !== start) note(start, 'initial checkpoint tick disagrees with the start tick');
  const seen = new Set([start]);
  for (const { tick, snapshot } of source.snapshots) {
    if (incomplete && tick > end) continue;
    if (seen.has(tick)) note(tick, 'duplicate checkpoint');
    else if (!inRange(tick)) note(tick, 'checkpoint outside the recording');
    else if (snapshot.tick !== tick) note(tick, 'checkpoint tick disagrees with the snapshot');
    seen.add(tick);
  }
  seen.clear();
  for (const { tick, events } of source.ticks) {
    if (incomplete && tick > end) continue;
    if (!inRange(tick)) note(tick, 'tick entry outside the recording');
    else if (seen.has(tick)) note(tick, 'duplicate tick entry');
    else if (!Array.isArray(events)) note(tick, 'tick entry lacks an events array');
    seen.add(tick);
  }
  checkCommandLinks(source, start, end, note);

  return first;
}

function checkCommandLinks(source, start, end, note) {
  const { incomplete } = source.metadata;
  const submissions = new Map();
  for (const command of source.commands) {
    const { submissionTick: tick, sequence, type, data, result } = command;
    if (incomplete && tick >= end) continue;
    // A submission at t can only affect t + 1. A parked terminal gesture
    // stays in its checkpoint and has no submission row.
    if (!Number.isSafeInteger(tick) || tick < start || tick >= end) {
      note(tick, `submission outside [${start},${end})`);
    } else if (!Number.isSafeInteger(sequence) || sequence < 0 || submissions.has(sequence)) {
      note(tick, `invalid or duplicate submission sequence ${sequence}`);
    } else if (!type || data === undefined) {
      note(tick, `missing payload for submission ${sequence}`);
    } else {
      submissions.set(sequence, command);
      if (!result || result.sequence !== sequence || result.tick !== tick || result.commandType !== type) {
        note(tick, `result identity disagrees with submission ${sequence}`);
      } else if (typeof result.accepted !== 'boolean' || typeof result.code !== 'string' || !result.code
          || result.accepted !== (result.code === 'accepted')) {
        note(tick, `invalid acceptance result for submission ${sequence}`);
      }
    }
  }

  const linked = new Set();
  const lastByTick = new Map();
  for (const { tick, submissionSequence: sequence, commandType } of source.executions) {
    if (incomplete && tick > end) continue;
    const command = submissions.get(sequence);
    if (!Number.isSafeInteger(tick) || tick <= start || tick > end) {
      note(tick, `execution outside (${start},${end}]`);
    } else if (!command || !command.result?.accepted) {
      note(tick, `execution lacks an accepted submission ${sequence}`);
    } else if (tick !== command.submissionTick + 1 || commandType !== command.type) {
      note(tick, `execution identity disagrees with submission ${sequence}`);
    } else if (linked.has(sequence) || sequence <= (lastByTick.get(tick) ?? -1)) {
      note(tick, `duplicate or out-of-order execution for submission ${sequence}`);
    } else {
      linked.add(sequence);
      lastByTick.set(tick, sequence);
    }
  }
  // A recorder may connect mid-match. After that first ID, the engine
  // increments once for every submitted command, even a rejection.
  // Prechecks consume no IDs. A hole leaves a submission unaccounted for.
  const ordered = [...submissions.values()].sort((a, b) => a.sequence - b.sequence);
  let latestTick = start;
  let nextSequence;
  for (const { sequence, submissionTick, result } of ordered) {
    if (submissionTick < latestTick) note(submissionTick, `submission sequence ${sequence} runs backwards in time`);
    if (nextSequence !== undefined && sequence !== nextSequence) {
      note(submissionTick, `missing submission sequence ${nextSequence} before ${sequence}`);
    }
    nextSequence = sequence + 1;
    latestTick = Math.max(latestTick, submissionTick);
    if (result?.accepted && !linked.has(sequence)) {
      note(submissionTick + 1, `missing execution for accepted submission ${sequence}`);
    }
  }
}

function verifyReplay(result, source, path, output, issue, trace) {
  const { metadata } = source;
  const submissions = result.submissionDivergences ?? [];
  const changes = result.tickDiffDivergences ?? [];
  const evidence = replaySelfCheckEvidenceFromResult(result);
  const { coverage } = result;
  const { checkedSegments, skippedSegments, stateDivergences, eventDivergences, executionDivergences } = evidence;
  // Engine agreement and the scope of comparison are independent. Even a
  // checked prefix with zero skips may leave a tail beyond the last snapshot.
  const complete = !issue && coverage?.complete === true && !metadata.incomplete
    && coverage.enabledChecks.state && coverage.enabledChecks.events && coverage.enabledChecks.executions
    && coverage.enabledChecks.submissions && Array.isArray(result.submissionDivergences)
    && (!trace || (coverage.enabledChecks.tickDiffs && Array.isArray(result.tickDiffDivergences)));
  const pass = evidence.ok && complete;
  const verdict = issue ? 'ERROR' : pass ? 'PASS' : result.ok ? 'UNVERIFIED' : 'DIVERGED';
  output.log(`[replay-inspect] selfCheck ${verdict} for ${path}`);
  output.log(`Segments checked=${checkedSegments} skipped=${skippedSegments}`);
  output.log(`Divergences state=${stateDivergences} events=${eventDivergences} executions=${executionDivergences} `
    + `submissions=${submissions.length} tickDiffs=${trace ? changes.length : 'off'}`);
  if (coverage) {
    const compared = coverage.checkedRanges.reduce((sum, range) => sum + range.toTick - range.fromTick, 0);
    const total = coverage.horizon.toTick - coverage.horizon.fromTick;
    if (coverage.enabledChecks.submissions) {
      // Commands at t are consumed by (t,t+1]. Exclude unstepped,
      // skipped and truncated portions even if payloads are present.
      let accepted = 0, rejected = 0;
      for (const { submissionTick: tick, result: decision } of source.commands) {
        if (!coverage.checkedRanges.some(r => tick >= r.fromTick && tick < r.toTick)) continue;
        if (decision?.accepted === true) accepted++;
        if (decision?.accepted === false) rejected++;
      }
      output.log(`Submissions checked=${accepted + rejected} accepted=${accepted} rejected=${rejected}`);
    }
    output.log(`Coverage complete=${complete ? 'yes' : 'no'} horizon=${interval(coverage.horizon)} `
      + `transitions=${compared}/${total} checkpoints=${coverage.stateComparisonTicks.length} `
      + `gaps=${coverage.uncoveredRanges.length}${metadata.incomplete ? ' source=incomplete' : ''}`);
  } else {
    output.log('Coverage unavailable');
  }
  if (!pass) output.log(`First issue ${firstIssue(result, metadata, issue)}`);
  if (trace && changes.length) {
    for (const item of changes.slice(0, 5)) output.log(`Trace at tick ${item.tick} | ${describeChange(item)}`);
    if (changes.length > 5) output.log(`${changes.length - 5} more differing ticks`);
  }
  return pass ? 0 : 1;
}

function describeChange({ firstDifferingPath, only, expectedEntityId, actualEntityId }) {
  const entities = [];
  if (expectedEntityId !== undefined) entities.push('recorded entity #' + expectedEntityId);
  if (actualEntityId !== undefined) entities.push('replayed entity #' + actualEntityId);
  const context = only ? only + ' only' : entities.join(', ');
  return 'tick diff ' + firstDifferingPath + (context ? ' (' + context + ')' : '');
}

function describeSubmission({ sequence, expected, actual }) {
  // No payloads, free-form messages or runtime-local sequence numbers.
  const label = side => [side.commandType, side.code].map(v => typeof v === 'string' ? v : '(invalid)').join('/');
  const field = ['commandType', 'accepted', 'code', 'message', 'validatorIndex', 'schemaVersion']
    .find(name => expected[name] !== actual[name]) ?? 'details';
  return `submission ${sequence} result differs (recorded ${label(expected)}, replayed ${label(actual)}, ${field})`;
}

function firstIssue(result, metadata, issue) {
  let first = issue;
  const consider = (tick, detail) => {
    if (!first || tick < first.tick) first = { tick, detail };
  };
  for (const item of result.submissionDivergences ?? []) consider(item.tick, describeSubmission(item));
  for (const item of result.tickDiffDivergences ?? []) consider(item.tick, describeChange(item));
  // State is compared only at checkpoint endpoints. Event and execution
  // differences can precede a bad checkpoint in the same segment.
  for (const item of result.stateDivergences) {
    consider(item.toTick, `state differs in ${interval(item)} ${item.firstDifferingPath ?? ''}`.trim());
  }
  for (const [name, issues] of [['events', result.eventDivergences], ['executions', result.executionDivergences]]) {
    for (const item of issues) {
      consider(item.tick, `${name} differ (recorded ${item.expected.length}, replayed ${item.actual.length})`);
    }
  }
  for (const gap of result.coverage?.uncoveredRanges ?? result.skippedSegments) {
    consider(gap.fromTick + 1, `unchecked ${interval(gap)} ${gap.reason}`);
  }
  if (first) return `at tick ${first.tick} | ${first.detail}`;
  if (metadata.incomplete) return `| incomplete recording ends at persisted tick ${metadata.persistedEndTick}`;
  return `| ${result.coverage?.notRunReason ?? 'complete verification evidence unavailable'}`;
}

function readEconomy(world) {
  const bridge = makeReplayBridge(world, { fogOwner: 1 });
  try {
    return {
      ...bridge.getEconomyState(),
      teams: getReplayWorldContext(world).accessor.get(playerTeamsCodec),
    };
  } finally {
    bridge.disposeReplayRenderAdapter();
  }
}

function printSamples(replayer, bundlePath, ticks, output) {
  output.log(`Replay inspection: ${bundlePath}`);
  output.log('The own column identifies the player in the recorded match.\n');
  output.log('tick  | own | age     | vills (wood) | military | bldgs |  wood | food | gold | stone | enemyMilNearBase');
  output.log('------|-----|---------|--------------|----------|-------|-------|------|------|-------|-----------------');

  for (const tick of ticks) {
    let eco;
    try {
      const world = replayer.openAt(tick);
      eco = readEconomy(world);
    } catch (err) {
      output.log(`${pad(tick, 5)} | openAt failed: ${err?.message ?? err}`);
      continue;
    }
    // Ages are seeded for every player, including eliminated seats. The
    // military count follows the bonus table, which excludes transports.
    const owners = Object.keys(eco.ages).map(Number).sort((a, b) => a - b);
    const troops = eco.units.filter((u) => !isDeCivilianUnit(u.unitType) && u.unitType !== 'transport-ship');
    for (const o of owners) {
      const vills = eco.villagers.filter((v) => v.owner === o);
      const onWood = vills.filter((v) => v.desiredResource === 'wood' || v.carriedResource === 'wood').length;
      const military = troops.filter((u) => u.owner === o);
      const bldgs = eco.buildings.filter((b) => b.owner === o);
      const r = eco.playerResources[o] ?? { wood: 0, food: 0, gold: 0, stone: 0 };
      const age = eco.ages?.[o] ?? '?';
      // Enemy military within 6 cells of this owner's first Town Center.
      const tc = bldgs.find((b) => b.buildingType === 'town-center') ?? bldgs[0];
      const enemyNear = tc
        ? troops.filter((u) => u.owner > 0 && isEnemyOwner(eco.teams, o, u.owner) && dist(u, tc) <= 6).length
        : 0;
      output.log(
        `${pad(tick, 5)} | ${pad(o, 3)} | ${pad(age, 7)} | ${pad(vills.length, 4)} (${pad(onWood, 4)}) | ${pad(military.length, 8)} | ${pad(bldgs.length, 5)} | ${pad(r.wood, 5)} | ${pad(r.food, 4)} | ${pad(r.gold, 4)} | ${pad(r.stone, 5)} | ${pad(enemyNear, 15)}`,
      );
    }
    output.log('------|-----|---------|--------------|----------|-------|-------|------|------|-------|-----------------');
  }
}

// Villager task/carry histogram and nearby wood resources for one owner.
function printDetail(world, detailTick, detailOwner, output) {
  const eco = readEconomy(world);
  const vills = eco.villagers.filter((v) => v.owner === detailOwner);
  output.log(`\n=== DETAIL: owner ${detailOwner} at tick ${detailTick} (${vills.length} villagers) ===`);
  const byTask = {};
  const byDesired = {};
  let carriedWood = 0;
  for (const v of vills) {
    byTask[v.task] = (byTask[v.task] ?? 0) + 1;
    byDesired[v.desiredResource] = (byDesired[v.desiredResource] ?? 0) + 1;
    if (v.carriedResource === 'wood') carriedWood += v.carriedAmount;
  }
  output.log('villager task histogram:', JSON.stringify(byTask));
  output.log('villager desiredResource histogram:', JSON.stringify(byDesired));
  output.log('total wood carried by villagers (not yet deposited):', carriedWood);
  const tc = eco.buildings.find((b) => b.owner === detailOwner && b.buildingType === 'town-center');
  const lumberCamps = eco.buildings.filter((b) => b.owner === detailOwner && b.buildingType === 'lumber-camp');
  output.log(`drop-off: TC at ${tc ? `(${tc.x},${tc.y})` : 'NONE'}; lumber-camps: ${lumberCamps.map((c) => `(${c.x},${c.y})`).join(', ') || 'NONE'}`);
  const trees = eco.resources.filter((r) => r.resourceType === 'tree' || r.resourceType === 'wood');
  const nearTrees = tc ? trees.filter((t) => dist(t, tc) <= 14).sort((a, b) => dist(a, tc) - dist(b, tc)) : trees;
  output.log(`wood resources within 14 cells of TC: ${nearTrees.length} (of ${trees.length} total)`);
  output.log('nearest 12 trees [amount/max @ (x,y) dist]:');
  for (const t of nearTrees.slice(0, 12)) {
    output.log(`  ${t.amount}/${t.maxAmount} @ (${t.x},${t.y}) d=${tc ? dist(t, tc) : '?'}`);
  }
  // Gatherer-level diagnosis: are the stuck (to-resource) woodcutters all
  // targeting the SAME tree (spread bug), or spread across trees but
  // blocked (pathing/occupancy gridlock)?
  const byTarget = {};
  const samples = [];
  for (const id of world.query('gatherer', 'position', 'unit')) {
    const u = world.getComponent(id, 'unit');
    if (!u || u.owner !== detailOwner || u.unitType !== 'villager') continue;
    const g = world.getComponent(id, 'gatherer');
    const p = world.getComponent(id, 'position');
    if (!g || g.task !== 'to-resource') continue;
    const t = g.targetResourceId ?? 'none';
    byTarget[t] = (byTarget[t] ?? 0) + 1;
    if (samples.length < 10) {
      const tp = g.targetResourceId != null ? world.getComponent(g.targetResourceId, 'position') : null;
      samples.push(`u${id}@(${p.x},${p.y})→res${t}${tp ? `@(${tp.x},${tp.y})` : ''}`);
    }
  }
  const distinctTargets = Object.keys(byTarget).length;
  output.log(`\nto-resource woodcutters: ${Object.values(byTarget).reduce((a, b) => a + b, 0)} across ${distinctTargets} distinct target resource(s)`);
  output.log('targetResourceId histogram:', JSON.stringify(byTarget));
  output.log('samples [unit@pos→target@pos]:', samples.join('  '));
}
