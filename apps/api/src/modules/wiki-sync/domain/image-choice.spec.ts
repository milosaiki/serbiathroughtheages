import { chooseImage } from './image-choice.js';
import type { ImageCandidate } from './wiki-page.js';

function candidate(
  file: string,
  startYear: number | null = null,
  endYear: number | null = null,
  preferred = false,
): ImageCandidate {
  return { file, startYear, endYear, preferred };
}

// Yugoslavia (Q36704) P94, in statement order.
const YUGOSLAVIA = [
  candidate('Emblem of Yugoslavia (1943–1963).svg', 1943, 1963),
  candidate('Emblem of Yugoslavia (1963–1992).svg', 1963, 1992),
  candidate('Coat of arms of the Kingdom of Yugoslavia.svg', 1918, 1941),
];

describe('chooseImage', () => {
  it('is null without candidates', () => {
    expect(chooseImage([], { from: 1346, to: 1371 })).toBeNull();
    expect(chooseImage([], null)).toBeNull();
  });

  it('takes the first value when the record has no year span', () => {
    expect(chooseImage(YUGOSLAVIA, null)?.file).toBe(
      'Emblem of Yugoslavia (1943–1963).svg',
    );
  });

  it('takes the value whose period overlaps the span most', () => {
    expect(chooseImage(YUGOSLAVIA, { from: 1918, to: 1941 })?.file).toBe(
      'Coat of arms of the Kingdom of Yugoslavia.svg',
    );
    // 1945–1992: 19 years with the first emblem, 30 with the second.
    expect(chooseImage(YUGOSLAVIA, { from: 1945, to: 1992 })?.file).toBe(
      'Emblem of Yugoslavia (1963–1992).svg',
    );
  });

  it('keeps statement order on ties', () => {
    const tied = [
      candidate('A.svg', 1300, 1350),
      candidate('B.svg', 1350, 1400),
    ];
    expect(chooseImage(tied, { from: 1340, to: 1360 })?.file).toBe('A.svg');
  });

  it('treats a missing start or end qualifier as open-ended', () => {
    const open = [
      candidate('Old.svg', null, 1350),
      candidate('New.svg', 1351, null),
    ];
    expect(chooseImage(open, { from: 1360, to: 1371 })?.file).toBe('New.svg');
    expect(chooseImage(open, { from: 1200, to: 1300 })?.file).toBe('Old.svg');
  });

  it('prefers an undated value over one dated entirely outside the span', () => {
    const values = [
      candidate('Later.svg', 1882, 1918),
      candidate('Undated.svg'),
    ];
    expect(chooseImage(values, { from: 1346, to: 1371 })?.file).toBe(
      'Undated.svg',
    );
  });

  it('falls back to the first value when nothing is dated', () => {
    const undated = [candidate('First.svg'), candidate('Second.svg')];
    expect(chooseImage(undated, { from: 1346, to: 1371 })?.file).toBe(
      'First.svg',
    );
  });

  it('lets only preferred-rank values compete when any is preferred', () => {
    const values = [
      candidate('Fits.svg', 1346, 1371),
      candidate('Preferred.svg', 1900, 1950, true),
    ];
    expect(chooseImage(values, { from: 1346, to: 1371 })?.file).toBe(
      'Preferred.svg',
    );
    const twoPreferred = [
      candidate('Normal.svg', 1346, 1371),
      candidate('P1.svg', 1800, 1850, true),
      candidate('P2.svg', 1340, 1380, true),
    ];
    expect(chooseImage(twoPreferred, { from: 1346, to: 1371 })?.file).toBe(
      'P2.svg',
    );
  });
});
