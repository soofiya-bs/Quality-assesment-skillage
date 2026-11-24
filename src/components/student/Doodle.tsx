const DRAWINGS = {
  spark: { box: '0 0 60 60', d: 'M12 4c1 7 3 9 9 10-6 2-8 4-10 11-1-7-3-9-9-10 6-2 8-4 10-11ZM46 10c1 6 3 8 8 9-6 2-7 4-9 10-1-6-3-8-8-9 6-2 7-4 9-10ZM31 34c1 7 3 9 9 10-6 2-8 4-10 11-1-7-3-9-9-10 6-2 8-4 10-11Z' },
  climb: { box: '0 0 300 60', d: 'M4 54c30 2 44-10 52-24 7-13 1-24-8-21-10 4-8 24 6 32 34 18 70-16 112-16 34 0 50 22 98-4M250 12l18 8-11 17' },
  bubble: { box: '0 0 100 76', d: 'M74 56c14-6 22-15 21-27C93 12 72 3 48 4 23 5 4 17 5 34c1 18 24 28 52 25l22 13-5-16ZM15 52c8 5 18 7 28 7' },
};

/** Hand-drawn decoration in the style of the Skillage homepage. */
export function Doodle({ name }: { name: keyof typeof DRAWINGS }) {
  return <svg className={`doodle d-${name}`} viewBox={DRAWINGS[name].box} aria-hidden="true"><path d={DRAWINGS[name].d} /></svg>;
}
