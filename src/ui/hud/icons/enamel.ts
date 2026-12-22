// Original relief artwork for the small command tiles. Open paths pick out the
// sun-facing edges. Closed facets hold up at 17 px without a filter or sprite.
export type Enamel =
  | 'ink' | 'solid' | 'portrait-dark' | 'slate' | 'stone' | 'text'
  | 'shine' | 'gold' | 'gilt' | 'accent' | 'brass' | 'wood' | 'timber'
  | 'wine' | 'berry' | 'health-low' | 'green' | 'leaf' | 'food' | 'enamel' | 'teal';

const pigment = (c: Enamel) => `var(--hud-${c})`;

export function face(d: string, fill: Enamel, rim?: Enamel, width = 1): string {
  const edge = rim ? `stroke="${pigment(rim)}" stroke-width="${width}"` : 'stroke="none"';
  return `<path d="${d}" fill="${pigment(fill)}" ${edge}/>`;
}

export function line(d: string, colour: Enamel, width = 1): string {
  return `<path d="${d}" fill="none" stroke="${pigment(colour)}" stroke-width="${width}"/>`;
}

export function bead(x: number, y: number, r: number, fill: Enamel, rim?: Enamel, width = 1): string {
  const edge = rim ? `stroke="${pigment(rim)}" stroke-width="${width}"` : 'stroke="none"';
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${pigment(fill)}" ${edge}/>`;
}

export function pose(transform: string, picture: string): string {
  return `<g transform="${transform}">${picture}</g>`;
}

// Curved guard and wound grip. The spine between the two bevels is left entire.
export const broadsword =
  face('M6 14 17.6 2.9 23 1 21.4 7 10 18Z', 'slate', 'ink', 1.5) +
  face('M6 14 17.6 2.9 23 1 8.3 16.1Z', 'stone') +
  face('M6 14 17.6 2.9 23 1 18.7 4 7 15Z', 'text') +
  line('M10 17.3 20.9 6.8', 'teal', .85) +
  face('M1.7 19.8 7 14.5 9.7 17.3 4.4 22.6Z', 'wine', 'ink', 1.25) +
  line('m4 18.4 2.6 1m-1-2.8 2.7 1', 'wood', .82) +
  face('M2.1 13.3 3 10.4Q10.3 13.7 13.6 21L10.9 22 10 19 4.8 13.9Z', 'gilt', 'ink', 1.25) +
  face('M2.3 12.2 3 10.6Q10.2 13.7 13.5 20.9L12 20.5Q8.9 14.6 2.3 12.2', 'gold') +
  line('M3.6 11.1 6.4 12.9', 'shine', .85) +
  bead(8.2, 15.7, 1.45, 'berry', 'gold', .7) +
  bead(7.9, 15.4, .47, 'shine') +
  bead(3.4, 20.8, 2.2, 'gilt', 'ink', 1.15) +
  bead(3.05, 20.35, 1.62, 'gold') +
  bead(2.7, 19.9, .76, 'shine');

export const kite =
  face('M12 1 22 4.7V11Q22 18 12 23 2 18 2 11V4.7Z', 'gilt', 'ink', 1.5) +
  face('M12 1 22 4.7 19.6 6.2 12 3.7 4.4 6.2 2 4.7Z', 'shine') +
  face('M2 4.7 4.4 6.2 4.4 11Q4.5 16.3 12 21L12 23Q2 18 2 11Z', 'gold') +
  face('M12 3.4 19.9 6V11Q19.6 16 12 20.6 4.4 16 4.1 11V6Z', 'portrait-dark', 'timber', .65) +
  face('M12 3.6V20.4Q4.5 16 4.3 11V6.2Z', 'enamel') +
  face('M4.3 6.2 12 3.6 12 5 6 7 5.4 12 4.3 11Z', 'teal') +
  face('M5 11 12 6.5 19 11 18.4 13.9 12 10 5.7 13.9Z', 'accent') +
  face('M5 11 12 6.5 12 10 5.7 13.9Z', 'shine') +
  face('m12 12 2 2-2 3.4-2-3.4Z', 'gold') +
  line('M20.8 6.5V10q-.2 3.1-2.3 5.6', 'accent', .85);
