import { Color } from 'three';

/** Share of white mixed into furniture colors in the architect style. */
const ARCHITECT_FADE = 0.82;
const WHITE = new Color('#ffffff');

/** Blue = looked at (hover, focus, dimensions). Red = selected. */
export const COLORS = {
  hover: '#2f80ed',
  selected: '#e5484d',
} as const;

/** How much of the highlight color is mixed into the base color. */
export const HIGHLIGHT_MIX = 0.6;

export type PlanStyle = 'color' | 'architect';

export interface Palette {
  background: string;
  showGrid: boolean;
  wall: string;
  ceiling: string;
  floor: string;
  outdoorFloor: string;
  /** Hatching drawn over outdoor floors. */
  outdoorHatch?: string;
  window: string;
  windowOpacity: number;
  /** Outline drawn around windows (architect plans show them as thin frames). */
  windowEdge?: string;
  doorLeaf: string;
  outlet: string;
  furniture(color: string): string;
  furnitureEdge: string;
}

export const PALETTES: Record<PlanStyle, Palette> = {
  color: {
    background: '#e7e9ee',
    showGrid: true,
    wall: '#4a4d57',
    ceiling: '#fbfaf7',
    floor: '#f1ece4',
    outdoorFloor: '#dcefd4',
    window: '#7cc7e8',
    windowOpacity: 0.7,
    doorLeaf: '#6b5b4b',
    outlet: '#e0a526',
    furniture: (color) => color,
    furnitureEdge: '#2b2b30',
  },
  architect: {
    background: '#ffffff',
    showGrid: false,
    wall: '#1c1c1c',
    ceiling: '#ffffff',
    floor: '#ffffff',
    outdoorFloor: '#ffffff',
    outdoorHatch: '#b5b5b5',
    window: '#ffffff',
    windowOpacity: 1,
    windowEdge: '#1c1c1c',
    doorLeaf: '#1c1c1c',
    outlet: '#1c1c1c',
    furniture: (color) => `#${new Color(color).lerp(WHITE, ARCHITECT_FADE).getHexString()}`,
    furnitureEdge: '#1c1c1c',
  },
};

/** Seen from inside, the dark walls of the plan would be oppressive: they are painted light instead. */
export const INDOOR_PALETTES: Record<PlanStyle, Palette> = {
  color: { ...PALETTES.color, showGrid: false, wall: '#f3efe8', floor: '#c8a882' },
  architect: { ...PALETTES.architect, wall: '#ffffff' },
};
