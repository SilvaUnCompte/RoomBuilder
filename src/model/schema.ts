import { z } from 'zod';
import type { Project } from './types';

const positive = z.number().positive();

const openingSchema = z.object({
  id: z.string(),
  type: z.enum(['door', 'window', 'opening', 'outlet']),
  wall: z.enum(['N', 'E', 'S', 'W']),
  offset: z.number().nonnegative(),
  width: positive,
  height: positive,
  sillHeight: z.number().nonnegative().optional(),
  hinge: z.enum(['left', 'right']).optional(),
  swing: z.enum(['in', 'out']).optional(),
  double: z.boolean().optional(),
});

const roomSchema = z.object({
  id: z.string(),
  name: z.string(),
  x: z.number(),
  y: z.number(),
  width: positive,
  length: positive,
  height: positive,
  openings: z.array(openingSchema),
  outdoor: z.boolean().optional(),
});

const furnitureSchema = z.object({
  id: z.string(),
  name: z.string(),
  x: z.number(),
  y: z.number(),
  width: positive,
  length: positive,
  height: positive,
  rotation: z.number().min(0).lt(360),
  color: z.string(),
  modelId: z.string().optional(),
});

export const projectSchema = z.object({
  schemaVersion: z.number().int(),
  wallThickness: positive,
  rooms: z.array(roomSchema),
  furniture: z.array(furnitureSchema),
}) satisfies z.ZodType<Project>;

export function parseProject(data: unknown): Project {
  return projectSchema.parse(data);
}
