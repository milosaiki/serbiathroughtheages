import type { Atlas } from '@srb/contracts';

export const REIGN_ID = '7f8a1c9e-3b2d-4e5f-8a9b-0c1d2e3f4a5b';

/** A tiny but fully cross-referenced dataset: every reference rule has at least one live edge. */
export function sampleAtlas(): Atlas {
  return {
    eras: [
      {
        id: 'raska',
        sort: 0,
        short: 'Raška',
        name: 'Grand Principality of Raška',
        yearsLabel: '1166–1217',
        startYear: 1166,
        endYear: 1217,
        capital: 'ras',
        peopleLabel: 'Rulers',
        summary: 'Nemanja unites the Serbian lands.',
        border: [
          [20, 43],
          [21, 43],
          [21, 44],
        ],
        kosovo: null,
        neighbors: [{ label: 'Byzantium', lon: 22, lat: 41 }],
        events: [{ year: '1166', text: 'Nemanja takes power' }],
      },
    ],
    people: [
      {
        id: 'nemanja',
        name: 'Stefan Nemanja',
        nameCyr: 'Стефан Немања',
        title: 'Grand Prince',
        reignLabel: '1166–1196',
        reignRanges: [[1166, 1196]],
        life: 'c. 1113–1199',
        dynasty: 'nemanjic',
        bio: 'Founder of the dynasty.',
        facts: ['Became a monk'],
        relations: [{ label: 'Sons', values: ['sava'] }],
      },
      {
        id: 'sava',
        name: 'Saint Sava',
        nameCyr: 'Свети Сава',
        title: 'Archbishop',
        reignLabel: '1219–1233',
        reignRanges: [],
        life: '1174–1236',
        dynasty: 'nemanjic',
        bio: 'First archbishop.',
        facts: [],
        relations: [],
      },
    ],
    battles: [
      {
        id: 'pantino',
        eraId: 'raska',
        year: 1168,
        dateLabel: '1168',
        name: 'Battle of Pantino',
        place: 'Pantino',
        lon: 20.9,
        lat: 42.9,
        participants: ['nemanja'],
        notUnderRule: false,
        tone: 'win',
        result: 'Victory',
        serbianSide: 'Nemanja',
        opponent: 'Tihomir',
        summary: 'Nemanja defeats his brothers.',
        background: null,
        course: null,
        aftermath: null,
        facts: [],
      },
    ],
    reigns: [
      {
        id: REIGN_ID,
        sort: 0,
        eraId: 'raska',
        rulerId: 'nemanja',
        startYear: 1166,
        endYear: 1196,
        label: null,
        note: null,
        title: null,
        text: null,
        figures: ['sava'],
        tone: 'medieval',
      },
    ],
    dynasties: [
      {
        id: 'nemanjic',
        sort: 0,
        label: 'Nemanjić',
        span: '1166–1371',
        name: 'House of Nemanjić',
        note: 'Main line',
        generations: [
          [{ from: '', people: ['nemanja'] }],
          [{ from: 'nemanja', people: ['sava'] }],
        ],
      },
    ],
    cities: [
      { id: 'belgrade', name: 'Belgrade', lon: 20.46, lat: 44.82 },
      { id: 'ras', name: 'Ras', lon: 20.43, lat: 43.12 },
    ],
    places: [
      {
        id: 'studenica',
        name: 'Studenica',
        kind: 'monastery',
        lon: 20.53,
        lat: 43.49,
        fromYear: 1190,
        toYear: 2026,
        description: 'Nemanja’s foundation.',
      },
    ],
    images: [],
  };
}
