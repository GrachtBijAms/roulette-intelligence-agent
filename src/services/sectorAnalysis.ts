import { EUROPEAN_WHEEL_ORDER, WHEEL_SECTORS } from './wheelSectors.js';

export interface SectorAnalysis {
  id: string;
  name: string;
  alternateNames: string[];
  numbers: number[];
  pocketCount: number;
  hits: number;
  observedRate: number;
  theoreticalRate: number;
  differenceFromBaseline: number;
}

export interface WheelSectorAnalysis {
  spinCount: number;
  latestNumber: number | null;
  neighbourRadius: number;
  physicalNeighbours: number[];
  sectors: SectorAnalysis[];
}

export function analyseWheelSectors(spins: number[], neighbourRadius = 2): WheelSectorAnalysis {
  if (!Number.isInteger(neighbourRadius) || neighbourRadius < 0 || neighbourRadius > 18) {
    throw new Error('Neighbour radius must be an integer from 0 to 18.');
  }
  for (const number of spins) {
    if (!Number.isInteger(number) || number < 0 || number > 36) {
      throw new Error('Spin history must contain integers from 0 to 36.');
    }
  }

  const latestNumber = spins.at(-1) ?? null;
  const wheelIndex = latestNumber === null ? -1 : EUROPEAN_WHEEL_ORDER.indexOf(latestNumber);
  const physicalNeighbours = wheelIndex < 0 ? [] : Array.from({ length: neighbourRadius * 2 + 1 }, (_, offset) => {
    const index = (wheelIndex - neighbourRadius + offset + EUROPEAN_WHEEL_ORDER.length) % EUROPEAN_WHEEL_ORDER.length;
    return EUROPEAN_WHEEL_ORDER[index]!;
  });

  const sectors = WHEEL_SECTORS.map((sector) => {
    const hits = spins.filter((number) => sector.numbers.includes(number)).length;
    const theoreticalRate = sector.numbers.length / 37;
    const observedRate = spins.length ? hits / spins.length : 0;
    return {
      ...sector,
      pocketCount: sector.numbers.length,
      hits,
      observedRate,
      theoreticalRate,
      differenceFromBaseline: observedRate - theoreticalRate,
    };
  });

  return { spinCount: spins.length, latestNumber, neighbourRadius, physicalNeighbours, sectors };
}
