export const EUROPEAN_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23,
  10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

export interface WheelSectorDefinition {
  id: string;
  name: string;
  alternateNames: string[];
  numbers: number[];
}

export const WHEEL_SECTORS: WheelSectorDefinition[] = [
  {
    id: 'voisins-du-zero',
    name: 'Neighbours of Zero',
    alternateNames: ['Voisins du Zéro'],
    numbers: [0, 2, 3, 4, 7, 12, 15, 18, 19, 21, 22, 25, 26, 28, 29, 32, 35],
  },
  {
    id: 'tiers-du-cylindre',
    name: 'Thirds of the Wheel',
    alternateNames: ['Tiers du Cylindre', 'Petite Série', 'Small Series', '5/8 Series'],
    numbers: [5, 8, 10, 11, 13, 16, 23, 24, 27, 30, 33, 36],
  },
  {
    id: 'orphelins',
    name: 'Orphans',
    alternateNames: ['Orphelins'],
    numbers: [1, 6, 9, 14, 17, 20, 31, 34],
  },
  {
    id: 'jeu-zero',
    name: 'Zero Game',
    alternateNames: ['Jeu Zéro'],
    numbers: [0, 3, 12, 15, 26, 32, 35],
  },
];
