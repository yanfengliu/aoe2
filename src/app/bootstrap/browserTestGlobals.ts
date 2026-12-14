type Name = '__AOE2_TEST__' | 'render_game_to_text' | 'advanceTime';
type Globals = Required<Pick<Window, Name>>;

// HMR can replace this module before the prior application shuts down.
// Keep only live owners, so removing a middle owner immediately releases
// that instance's closures, bridge and renderer.
const ownership = Symbol.for('aoe2.browser-test-global-owners');
interface Owners {
  key: Name;
  original: PropertyDescriptor | undefined;
  live: object[];
}
interface Registration { owners?: Owners }

function ownersOf(value: unknown): Owners | undefined {
  if (!value || (typeof value !== 'function' && typeof value !== 'object')) return;
  const registration = Object.getOwnPropertyDescriptor(value, ownership)?.value as Registration | undefined;
  return registration?.owners;
}

function canInstall(target: Window, key: Name): boolean {
  // Accessors and read-only data properties belong to the client. Avoid
  // even reading a getter, including one inherited from a host prototype.
  for (let host: object | null = target; host; host = Object.getPrototypeOf(host) as object | null) {
    const property = Object.getOwnPropertyDescriptor(host, key);
    if (property) return property.writable === true && (host === target || Object.isExtensible(target));
  }
  return Object.isExtensible(target);
}

export function installBrowserTestGlobals(target: Window, globals: Globals): () => void {
  const cleanups: Array<() => void> = [];
  function dispose() {
    for (const release of cleanups.splice(0).reverse()) {
      // A host can lock or replace any one global after boot. Always
      // release the others, including during failed startup.
      try { release(); } catch { /* host rejected restoration */ }
    }
  }

  function install(key: Name): boolean {
    if (!canInstall(target, key)) return false;
    const value = globals[key];
    const prior = Object.getOwnPropertyDescriptor(target, key);
    const earlier = ownersOf(prior?.value);
    const owners: Owners = earlier?.key === key && earlier.live.at(-1) === prior?.value
      ? earlier : { key, original: prior, live: [] };
    const registration: Registration = { owners };
    Object.defineProperty(value, ownership, { value: registration });
    Object.freeze(value);
    owners.live.push(value);
    cleanups.push(() => {
      delete registration.owners;
      owners.live.splice(owners.live.indexOf(value), 1);
      if (Object.getOwnPropertyDescriptor(target, key)?.value !== value) return;
      const previous = owners.live.at(-1);
      if (previous) Reflect.defineProperty(target, key, { value: previous });
      else if (owners.original) Reflect.defineProperty(target, key, owners.original);
      else Reflect.deleteProperty(target, key);
    });
    // Register cleanup before publication, even for a proxy that writes
    // the property and then throws. Preserve any existing data flags.
    Object.defineProperty(target, key, prior
      ? { value } : { value, writable: true, enumerable: true, configurable: true });
    return true;
  }

  try {
    if (install('__AOE2_TEST__')) {
      install('render_game_to_text');
      install('advanceTime');
    }
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
