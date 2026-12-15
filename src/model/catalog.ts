import type { Furniture } from './types';

export type FurniturePreset = Pick<Furniture, 'name' | 'width' | 'length' | 'height' | 'color'>;

const BED = '#a3b18a';
const SOFA = '#6b7a8f';
const WOOD = '#c8a27a';
const DARK_WOOD = '#8d6e63';
const APPLIANCE = '#d9dce1';

/** Common furniture sizes (cm). */
export const FURNITURE_CATALOG: FurniturePreset[] = [
  { name: 'Single bed 90', width: 90, length: 190, height: 50, color: BED },
  { name: 'Double bed 140', width: 140, length: 190, height: 50, color: BED },
  { name: 'Queen bed 160', width: 160, length: 200, height: 50, color: BED },
  { name: '2-seater sofa', width: 160, length: 90, height: 85, color: SOFA },
  { name: '3-seater sofa', width: 220, length: 90, height: 85, color: SOFA },
  { name: 'Armchair', width: 80, length: 80, height: 85, color: SOFA },
  { name: 'Coffee table', width: 110, length: 60, height: 40, color: WOOD },
  { name: 'Dining table (4)', width: 140, length: 80, height: 75, color: WOOD },
  { name: 'Chair', width: 45, length: 50, height: 90, color: WOOD },
  { name: 'Desk', width: 120, length: 60, height: 75, color: WOOD },
  { name: 'Wardrobe', width: 100, length: 60, height: 200, color: DARK_WOOD },
  { name: 'Chest of drawers', width: 80, length: 45, height: 85, color: DARK_WOOD },
  { name: 'Bookcase', width: 80, length: 30, height: 180, color: DARK_WOOD },
  { name: 'TV stand', width: 160, length: 45, height: 50, color: DARK_WOOD },
  { name: 'Fridge', width: 60, length: 65, height: 180, color: APPLIANCE },
  { name: 'Washing machine', width: 60, length: 60, height: 85, color: APPLIANCE },
  { name: 'Dishwasher', width: 60, length: 60, height: 85, color: APPLIANCE },
  { name: 'Worktop', width: 180, length: 60, height: 90, color: APPLIANCE },
];
