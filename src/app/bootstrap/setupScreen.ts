// The match setup screen (spec §4.6): what a player sees on a bare visit,
// before any simulation exists. It writes the choices into the URL the app
// already reads — seed (map), players, civ, teams, difficulty — and reloads,
// so the params stay the single source of configuration and a settings link
// stays shareable. Any visit WITH params skips it entirely, which also keeps
// every harness and test boot exactly as it was.

import { CIVILIZATION_NAMES } from '../../game/simulation/civilizationNames';
import { MAX_STANDARD_PLAYERS_LADDER, MIN_STANDARD_PLAYERS } from '../../game/simulation/mapGeneration/constants';
import { PLAYABLE_MAPS } from '../../game/simulation/mapGeneration/playableMaps';
import {
  DEFAULT_GAME_SPEED,
  RESOURCE_PRESETS,
  GAME_SPEED_LADDER,
  GAME_SPEEDS,
  UNSET_GAME_SPEED,
  type GameSpeed,
} from '../../game/simulation/matchOptions';

export interface SetupChoices {
  seed: string;
  players: number;
  civilization: string;
  teams: 'ffa' | 'two-sides';
  difficulty: 'easy' | 'standard' | 'hard';
  resources: 'standard' | 'medium' | 'high';
  victory: 'standard' | 'conquest-only';
  speed: GameSpeed;
  popCap: number;
}

/** §4.5's row: DE's four speeds slowest first, starting on DE's Normal. */
const SPEED_OPTIONS = GAME_SPEED_LADDER.map((id) => ({
  value: id,
  label: `${GAME_SPEEDS[id].label} (${GAME_SPEEDS[id].multiplier.toFixed(1)}x)`,
}));

/** True when this visit carries any configuration at all — those boot straight
 *  into the match, so the screen shows only on a bare URL. */
export function shouldShowSetupScreen(url: string): boolean {
  return [...new URL(url).searchParams.keys()].length === 0;
}

/** The query string a set of choices boots with. */
export function setupQueryString(choices: SetupChoices): string {
  const params = new URLSearchParams();
  params.set('seed', choices.seed);
  if (choices.players !== 2) params.set('players', String(choices.players));
  params.set('civ', choices.civilization);
  if (choices.teams === 'two-sides') {
    // Half and half, the human on side 1: 1,1,2,2… for the seated count.
    const sides = Array.from({ length: choices.players }, (_unused, index) => (
      index < Math.ceil(choices.players / 2) ? 1 : 2
    ));
    params.set('teams', sides.join(','));
  }
  if (choices.difficulty !== 'standard') params.set('difficulty', choices.difficulty);
  if (choices.resources !== 'standard') params.set('resources', choices.resources);
  if (choices.victory !== 'standard') params.set('victory', choices.victory);
  if (choices.speed !== UNSET_GAME_SPEED) params.set('speed', choices.speed);
  if (choices.popCap !== 200) params.set('popcap', String(choices.popCap));
  return params.toString();
}

const MAPS = PLAYABLE_MAPS;

function options(entries: ReadonlyArray<{ value: string; label: string }>, selected: string): string {
  return entries
    .map(({ value, label }) => `<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`)
    .join('');
}

const MAP_NOTES: Readonly<Record<string, string>> = {
  'aoe2-prototype': 'Scout the woodlines and hills to find room for your first expansion.',
  arabia: 'Open ground favors early raids. Keep your villagers close to cover.',
  arena: 'Start behind walls. Build up your economy before you contest the center.',
  'black-forest': 'Dense woods funnel armies into narrow passes. Secure the crossings early.',
  coastal: 'Fish along the southern coast or advance overland through the interior.',
  fortress: 'A castle stands inside your walls. Watch the gate facing the center.',
  'gold-rush': 'Race for the rich gold deposits in the middle of the map.',
  islands: 'Open sea divides the land. Build a dock and ferry your army across.',
  nomad: 'Start with three villagers and no town center. Gather wood to found a settlement.',
};

const crest = `
  <svg viewBox="0 0 64 76" fill="none" class="setup-crest" aria-hidden="true">
    <path fill="#133e56" stroke="currentColor" stroke-width="2"
      d="M32 2Q47 9 61 9V40Q60 60 32 74Q4 60 3 40V9Q17 9 32 2Z"/>
    <path fill="#29546a" d="M32 7Q43 12 56 13V40Q54 56 32 69"/>
    <path stroke="currentColor" opacity=".75" d="M32 7Q43 12 56 13V40Q54 56 32 69Q10 56 8 40V13Q21 12 32 7Z"/>
    <path fill="currentColor" fill-rule="evenodd" d="M15 24h4v4h3v-4h4v9h-2v5h4V26h-2l6-8 6 8h-2v12h4v-5h-2v-9h4v4h3v-4h4v9h-2v17H36v-5a4 4 0 0 0-8 0v5H17V33h-2Zm5 14h2v5h-2Zm22 0h2v5h-2ZM31 29h2v5h-2Z"/>
    <path fill="currentColor" d="M31 20v-8l11 3-9 2v4Zm1 34 3 4-3 4-3-4Z"/>
  </svg>`;

function arrow(label: string, step: number): string {
  return `<button type="button" class="setup-arrow" data-step="${step}" aria-label="${label}">
    <svg viewBox="0 0 18 28" aria-hidden="true"><path d="M4 3l11 11L4 25"/></svg>
  </button>`;
}

function mapPanel(): string {
  return `
    <section class="setup-map" aria-label="Map preview">
      <img data-setup-scene alt="" fetchpriority="high">
      <div class="setup-map-caption">
        <div class="setup-map-heading">
          <h2 aria-live="polite" data-map-name></h2>
          <div class="setup-map-picker">
            ${arrow('Previous map', -1)}
            <span data-map-index></span>
            ${arrow('Next map', 1)}
          </div>
        </div>
        <p data-map-note></p>
      </div>
    </section>`;
}

function controls(): string {
  const slots = MAX_STANDARD_PLAYERS_LADDER - MIN_STANDARD_PLAYERS + 1;
  const players = Array.from({ length: slots }, (_, index) => {
    const count = index + MIN_STANDARD_PLAYERS;
    return { value: String(count), label: `${count} (you + ${count - 1} AI)` };
  });
  return `
    <header class="setup-heading">
      ${crest}
      <div>
        <div class="setup-mode">Single player</div>
        <h1 class="setup-title">Skirmish</h1>
      </div>
    </header>
    <div class="setup-fields">
      <label class="setup-row setup-wide">Map
        <select data-setup="map">${options(MAPS.map(({ seed, label }) => ({ value: seed, label })), 'aoe2-prototype')}</select>
      </label>
      <label class="setup-row">Your civilization
        <select data-setup="civ">${options(CIVILIZATION_NAMES.map((name) => ({ value: name, label: name })), 'Britons')}</select>
      </label>
      <label class="setup-row">Players
        <select data-setup="players">${options(players, '2')}</select>
      </label>
      <label class="setup-row">Teams
        <select data-setup="teams">
          <option value="ffa" selected>Free for all</option>
          <option value="two-sides">Two sides</option>
        </select>
      </label>
      <label class="setup-row">AI difficulty
        <select data-setup="difficulty">
          <option value="easy">Easy</option>
          <option value="standard" selected>Standard</option>
          <option value="hard">Hard</option>
        </select>
      </label>
      <label class="setup-row">Starting resources
        <select data-setup="resources" aria-describedby="starting-stocks">
          <option value="standard" selected>Standard</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
      </label>
      <label class="setup-row">Population cap
        <select data-setup="popcap">${options([75, 100, 150, 200, 250].map(n => ({ value: String(n), label: String(n) })), '200')}</select>
      </label>
      <label class="setup-row">Victory
        <select data-setup="victory" aria-describedby="win-conditions">
          <option value="standard" selected>Standard</option>
          <option value="conquest-only">Conquest only</option>
        </select>
      </label>
      <label class="setup-row">Game speed
        <select data-setup="speed">${options(SPEED_OPTIONS, DEFAULT_GAME_SPEED)}</select>
      </label>
    </div>
    <div class="setup-summary" aria-live="polite">
      <p id="starting-stocks"></p>
      <p id="win-conditions"></p>
    </div>
    <button class="setup-start" data-setup="start" type="button">Start Match
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12h19m-8-8 8 8-8 8"/></svg>
    </button>
    <a class="setup-credits" href="./world-art.txt" target="_blank" rel="noopener">Art credits</a>`;
}

/** Start navigates, which reloads with the match configuration in the URL. */
export function mountSetupScreen(root: HTMLElement): void {
  const screen = document.createElement('main');
  screen.className = 'setup-screen';
  screen.dataset.hud = 'setup-screen';
  screen.innerHTML = `${mapPanel()}<section class="setup-panel"><div class="setup-options">${controls()}</div></section>`;
  root.appendChild(screen);

  const select = (key: string) => screen.querySelector<HTMLSelectElement>(`[data-setup="${key}"]`)!;
  const read = (key: string): string => select(key).value;
  const map = select('map');
  const updateMap = () => {
    const { seed, label } = MAPS[map.selectedIndex]!;
    const image = screen.querySelector<HTMLImageElement>('[data-setup-scene]')!;
    image.src = `./scenes/${seed}.webp`;
    image.alt = `${label} landscape`;
    screen.querySelector('[data-map-name]')!.textContent = label;
    screen.querySelector('[data-map-note]')!.textContent = MAP_NOTES[seed]!;
    screen.querySelector('[data-map-index]')!.textContent = `${map.selectedIndex + 1} / ${MAPS.length}`;
  };
  const updateSummary = () => {
    const stock = RESOURCE_PRESETS[read('resources') as SetupChoices['resources']];
    screen.querySelector('#starting-stocks')!.textContent =
      `${stock.food} food · ${stock.wood} wood · ${stock.gold} gold · ${stock.stone} stone`;
    screen.querySelector('#win-conditions')!.textContent = read('victory') === 'standard'
      ? 'Win by conquest, a wonder, or relics.'
      : 'Win by conquest alone.';
  };
  // Chromium on macOS opens its pop-up on an arrow where other desktops
  // step the selection. Keep one-key stepping and the native picker (Space).
  screen.addEventListener('keydown', event => {
    const field = event.target;
    if (!(field instanceof HTMLSelectElement) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const index = field.selectedIndex + (event.key === 'ArrowUp' ? -1 : 1);
    if (index < 0 || index >= field.length) return;
    field.selectedIndex = index;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
  map.addEventListener('change', updateMap);
  for (const button of screen.querySelectorAll<HTMLButtonElement>('[data-step]')) {
    button.addEventListener('click', () => {
      map.selectedIndex = (map.selectedIndex + Number(button.dataset.step) + MAPS.length) % MAPS.length;
      updateMap();
    });
  }
  select('resources').addEventListener('change', updateSummary);
  select('victory').addEventListener('change', updateSummary);
  updateMap();
  updateSummary();
  screen.querySelector<HTMLButtonElement>('[data-setup="start"]')!.addEventListener('click', () => {
    const query = setupQueryString({
      seed: read('map'),
      players: Number(read('players')),
      civilization: read('civ'),
      teams: read('teams') as SetupChoices['teams'],
      difficulty: read('difficulty') as SetupChoices['difficulty'],
      resources: read('resources') as SetupChoices['resources'],
      victory: read('victory') as SetupChoices['victory'],
      speed: read('speed') as SetupChoices['speed'],
      popCap: Number(read('popcap')),
    });
    window.location.assign(`${window.location.pathname}?${query}`);
  });
}
