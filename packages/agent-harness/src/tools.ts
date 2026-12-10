import type { ToolSet } from 'ai';
import { z } from 'zod';
import type { AgentAction } from '@dungeonbench/dungeon-engine';

const direction = z.enum(['north', 'south', 'east', 'west']);
const empty = z.strictObject({});
const directed = z.strictObject({ direction });
const inspection = z.strictObject({ direction: direction.optional() });

export const dungeonTools = {
  look_around: {
    description: 'View the current tile and its cardinal neighbors.',
    inputSchema: empty,
  },
  move: {
    description: 'Move one tile in a cardinal direction.',
    inputSchema: directed,
  },
  inspect: {
    description: 'Check the current or an adjacent tile for an active trap.',
    inputSchema: inspection,
  },
  pick_up: {
    description: 'Collect a key on the current tile.',
    inputSchema: empty,
  },
  open_door: {
    description: 'Spend a carried key to open an adjacent door.',
    inputSchema: directed,
  },
  check_inventory: {
    description: 'Check how many keys you carry.',
    inputSchema: empty,
  },
} satisfies ToolSet;

export type ToolName = keyof typeof dungeonTools;

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(dungeonTools, name);
}

export function parseTool(name: string, input: unknown): AgentAction | null {
  if (!isToolName(name)) return null;
  switch (name) {
    case 'move':
    case 'open_door': {
      const result = directed.safeParse(input);
      return result.success
        ? { type: name, direction: result.data.direction }
        : null;
    }
    case 'inspect': {
      const result = inspection.safeParse(input);
      if (!result.success) return null;
      return result.data.direction === undefined
        ? { type: name }
        : { type: name, direction: result.data.direction };
    }
    default:
      return empty.safeParse(input).success ? { type: name } : null;
  }
}
