import { describe, it, expect } from 'vitest';
import { actionText, demos, loadReplay } from './replays.js';
import easy from './demos/easy.json' with { type: 'json' };
describe('visual replay projection', () => {
  it('verifies each bundled artifact and keeps script provenance and missing usage', () => {
    expect(demos.map((d) => [d.result.status, d.result.steps])).toEqual([
      ['won', 24],
      ['won', 12],
      ['failed', 6],
    ]);
    for (const run of demos) {
      expect(run.frames.length).toBe(run.result.steps + 1);
      expect(run.tokens).toBeNull();
      expect(run.source).toBe('Scripted demo');
      expect(run.traceId).toBeNull();
    }
  });
  it('keeps observed cells, items and trap knowledge scoped to the selected frame', () => {
    const frames = demos[1]!.frames;
    expect(frames[0]!.memory.has('3,1')).toBe(false);
    expect(frames[3]!.memory.get('3,1')).toMatchObject({ key: true });
    expect(frames[3]!.memory.get('3,1')).not.toHaveProperty('trap');
    expect(frames[4]!.memory.get('3,1')).toMatchObject({
      key: true,
      trap: false,
    });
    expect(frames[7]!.memory.get('3,1')).toMatchObject({
      key: false,
      trap: false,
    });
    expect(frames[8]!.memory.get('4,1')?.tile).toBe('door');
    expect(frames[9]!.memory.get('4,1')?.tile).toBe('floor');
    expect(frames[0]!.memory.size).toBe(5);
  });
  it('reads historical artifacts, counts measured zero and rejects corrupted streams', () => {
    const { configuration, ...legacy } = easy;
    expect(configuration.actionBudget).toBe(16);
    const replay = loadReplay({
      ...legacy,
      engineVersion: '0.1.0',
      usage: { totalTokens: 0 },
    });
    expect(replay.tokens).toBe(0);
    expect(replay.frames[6]?.kind).toBe('error');
    expect(actionText(replay.frames[6]!.action)).toBe('open_door(east)');
    expect(() =>
      loadReplay({ ...easy, gameEvents: easy.gameEvents.slice(1) }),
    ).toThrow('does not match');
    expect(() => loadReplay({ ...easy, engineVersion: '9.0.0' })).toThrow(
      'requires engine',
    );
  });
  it('opens a run stopped before any action', () => {
    const run = loadReplay({
      ...easy,
      gameEvents: [],
      terminationReason: 'provider_error',
      result: { status: 'stopped', health: 3, steps: 0 },
    });
    expect(run.frames).toHaveLength(1);
    expect(run.termination).toBe('provider_error');
  });
});
