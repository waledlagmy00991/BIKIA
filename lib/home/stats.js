/*
   Homepage impact figures.
   These are DEMO values so the section can be designed and tested: BIKIA has no real transaction data yet. While
   `isDemo` is true the page shows a visible "Demo figures" tag next to the numbers. To go live: replace `value`s with real
   numbers (fetch them in app/page.jsx or here) and set `isDemo` to false. Nothing else needs to change.
   `unit: 'tonnes'` renders the translated tonne abbreviation after the number.
*/
export const STATS_ARE_DEMO = true;

export const STATS = [
  { id: 's1', icon: 'recycle', value: 12500, unit: 'tonnes' },
  { id: 's2', icon: 'handshake', value: 3200 },
  { id: 's3', icon: 'building', value: 480 },
  { id: 's4', icon: 'leaf', value: 9800, unit: 'tonnes' },
];
