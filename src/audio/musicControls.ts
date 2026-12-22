import { soundArt } from '../ui/hud/icons/shortcutArt';

const MUSIC_KEY = 'aoe2.audio.music';

export function audioStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  // Accessing the storage object itself can throw in a private window.
  return {
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  };
}

function readVolume(): number {
  try {
    const saved = audioStorage().getItem(MUSIC_KEY);
    if (saved && /^(?:100|[1-9]?\d)$/.test(saved)) return Number(saved);
  } catch {
    // Keep a session-only mix.
  }
  return 60;
}

export function bindMusicControls(root: HTMLElement, toggle: () => void) {
  const sound = root.querySelector<HTMLButtonElement>('[data-hud="menu-sound"]');
  const slider = root.querySelector<HTMLInputElement>('[data-hud="menu-music"]');
  const readout = root.querySelector<HTMLElement>('[data-hud="music-level"]');
  let volume = readVolume();

  function refresh(): void {
    if (readout) readout.textContent = volume ? `${volume}%` : 'Off';
    if (slider) {
      slider.value = String(volume);
      slider.setAttribute('aria-valuetext', volume ? `${volume}%` : 'Off');
      slider.style.setProperty('--music-level', `${volume}%`);
    }
  }
  function adjust(): void {
    if (!slider) return;
    volume = slider.valueAsNumber;
    refresh();
    try {
      audioStorage().setItem(MUSIC_KEY, String(volume));
    } catch {
      // Keep the chosen mix when the browser cannot store preferences.
    }
  }
  // Range navigation keys belong to the focused slider. Home also has
  // an in-game meaning, and camera movement listens for the arrow keys.
  function navigate(event: KeyboardEvent): void {
    if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
  }
  refresh();
  sound?.addEventListener('click', toggle);
  slider?.addEventListener('input', adjust);
  slider?.addEventListener('keydown', navigate);
  return {
    volume: () => volume,
    updateSound(muted: boolean): void {
      if (!sound) return;
      sound.setAttribute('aria-pressed', String(!muted));
      const glyph = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"
        fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${soundArt(muted)}
      </svg>`;
      sound.innerHTML = glyph + (muted ? 'Sound off' : 'Sound on');
    },
    dispose(): void {
      sound?.removeEventListener('click', toggle);
      slider?.removeEventListener('input', adjust);
      slider?.removeEventListener('keydown', navigate);
    },
  };
}
