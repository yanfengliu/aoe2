// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { RESEARCH_COSTS } from '../../src/game/simulation/researchTables';
import type { ResearchableTechnologyType } from '../../src/game/simulation/types';
import { renderResearchButtons, renderMarketButtons } from '../../src/ui/hud/selectionPanel';

function pictures(html: string) {
  const panel = document.createElement('section');
  panel.innerHTML = html;
  return [...panel.querySelectorAll('button')].map(button => {
    const picture = button.querySelector('svg')!;
    expect(picture).toBeTruthy();
    expect(picture.querySelector('text')).toBeNull();
    return button.querySelector('[data-portrait]')?.getAttribute('data-portrait') ?? picture.innerHTML;
  });
}

describe('pictures carry command identity', () => {
  it('distinguishes every technology, including each higher tier', () => {
    const techs = Object.keys(RESEARCH_COSTS) as ResearchableTechnologyType[];
    const images = pictures(renderResearchButtons(techs, []));
    expect(new Set(images).size).toEqual(techs.length);
  });
  it('distinguishes buying from selling the same commodity', () => {
    const options = ['buy-food','sell-food','buy-wood','sell-wood','buy-stone','sell-stone'] as const;
    expect(new Set(pictures(renderMarketButtons([...options]))).size).toBe(6);
  });
});
