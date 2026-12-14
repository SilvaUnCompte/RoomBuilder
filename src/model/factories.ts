import type { Furniture, Opening, OpeningType, Project, Room, WallSide } from './types';
import { SCHEMA_VERSION } from './types';

export const createId = (): string => crypto.randomUUID();

export function createProject(): Project {
  return { schemaVersion: SCHEMA_VERSION, wallThickness: 10, rooms: [], furniture: [] };
}

export function createRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: createId(),
    name: 'New room',
    x: 0,
    y: 0,
    width: 400,
    length: 300,
    height: 250,
    openings: [],
    ...overrides,
  };
}

const OPENING_DEFAULTS: Record<OpeningType, Partial<Opening>> = {
  door: { width: 83, height: 204, hinge: 'left', swing: 'in' },
  window: { width: 100, height: 125, sillHeight: 90 },
  opening: { width: 90, height: 220 },
  outlet: { width: 8, height: 8, sillHeight: 30 },
};

export function createOpening(type: OpeningType, wall: WallSide, offset: number): Opening {
  return { id: createId(), type, wall, offset, width: 0, height: 0, ...OPENING_DEFAULTS[type] };
}

export function createFurniture(overrides: Partial<Furniture> = {}): Furniture {
  return {
    id: createId(),
    name: 'New piece',
    x: 0,
    y: 0,
    width: 100,
    length: 50,
    height: 80,
    rotation: 0,
    color: '#b08968',
    ...overrides,
  };
}
