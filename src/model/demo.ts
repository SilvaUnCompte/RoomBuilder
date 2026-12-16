import { createFurniture, createOpening, createProject, createRoom } from './factories';
import type { Opening, Project } from './types';

const opening = (
  type: Opening['type'],
  wall: Opening['wall'],
  offset: number,
  extra: Partial<Opening> = {},
) => ({
  ...createOpening(type, wall, offset),
  ...extra,
});

/** Sample apartment shown on first launch. */
export function createDemoProject(): Project {
  const project = createProject();
  project.rooms = [
    createRoom({
      name: 'Living room',
      width: 500,
      length: 400,
      openings: [
        opening('window', 'N', 80, { width: 140 }),
        opening('window', 'N', 300, { width: 140 }),
        opening('door', 'S', 380, { hinge: 'right' }),
        opening('opening', 'W', 120, { width: 120 }),
        opening('door', 'E', 230, { hinge: 'left' }),
      ],
    }),
    createRoom({
      name: 'Bedroom',
      x: 510,
      width: 350,
      length: 300,
      openings: [opening('window', 'N', 110, { width: 120 }), opening('door', 'S', 40)],
    }),
  ];
  project.furniture = [
    createFurniture({ name: 'Sofa', x: 250, y: 330, width: 220, length: 90, height: 85, color: '#6b7a8f' }),
    createFurniture({
      name: 'Coffee table',
      x: 250,
      y: 220,
      width: 110,
      length: 60,
      height: 40,
      color: '#c8a27a',
    }),
    createFurniture({
      name: 'TV stand',
      x: 250,
      y: 25,
      width: 160,
      length: 45,
      height: 50,
      color: '#8d6e63',
    }),
    createFurniture({
      name: 'Bed 160',
      x: 685,
      y: 190,
      width: 160,
      length: 200,
      height: 50,
      color: '#a3b18a',
    }),
    createFurniture({
      name: 'Wardrobe',
      x: 828,
      y: 120,
      width: 60,
      length: 120,
      height: 200,
      color: '#bc9a7a',
    }),
  ];
  return project;
}
