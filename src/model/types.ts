/** All lengths are in centimeters. Plan coordinates: x to the right, y downwards (towards the viewer). */

export type WallSide = 'N' | 'E' | 'S' | 'W';
/** 'outlet' is an electrical outlet: a wall item that does not cut the wall. */
export type OpeningType = 'door' | 'window' | 'opening' | 'outlet';

export interface Opening {
  id: string;
  type: OpeningType;
  wall: WallSide;
  /** Distance from the wall start (smallest x for N/S, smallest y for E/W) to the opening start. */
  offset: number;
  width: number;
  height: number;
  /** Window sill or outlet height from the floor. */
  sillHeight?: number;
  /** Door only, seen from inside the room facing the wall. */
  hinge?: 'left' | 'right';
  /** Door only. */
  swing?: 'in' | 'out';
  /** Door only: two leaves of half the width, hinged at both ends. */
  double?: boolean;
}

export interface Room {
  id: string;
  name: string;
  /** Inner floor top-left corner. */
  x: number;
  y: number;
  width: number;
  length: number;
  height: number;
  openings: Opening[];
  /** Balcony, terrace, garden... Drawn with a distinct floor. */
  outdoor?: boolean;
}

export interface Furniture {
  id: string;
  name: string;
  /** Center of the footprint. */
  x: number;
  y: number;
  width: number;
  length: number;
  height: number;
  /** Clockwise, in degrees [0, 360). */
  rotation: number;
  color: string;
  /** 3D model (.glb) stored in IndexedDB, stretched to the piece size. */
  modelId?: string;
}

export interface Project {
  schemaVersion: number;
  wallThickness: number;
  rooms: Room[];
  furniture: Furniture[];
}

export const SCHEMA_VERSION = 1;
