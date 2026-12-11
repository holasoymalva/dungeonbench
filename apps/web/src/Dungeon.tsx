import { useEffect, useRef, useState } from 'react';
import type { Frame } from './replays.js';
import type { DungeonScene } from './art/dungeon.js';
import type Phaser from 'phaser';
export function Dungeon(props: {
  frame: Frame;
  fog: boolean;
  model: string | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const scene = useRef<DungeonScene | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    latest.current = props;
    scene.current?.setFrame(props);
  }, [props.frame, props.fog, props.model]);
  useEffect(() => {
    let closed = false;
    let game: Phaser.Game | undefined;
    Promise.all([import('phaser'), import('./art/dungeon.js')])
      .then(([{ default: P }, { DungeonScene }]) => {
        if (closed || !host.current) return;
        scene.current = new DungeonScene(latest.current, () => {
          if (!closed) setReady(true);
        });
        game = new P.Game({
          type: P.CANVAS,
          parent: host.current,
          width: 460,
          height: 234,
          transparent: true,
          pixelArt: true,
          input: false,
          antialias: false,
          banner: false,
          audio: { noAudio: true },
          fps: { target: 24, forceSetTimeOut: true },
          scene: scene.current,
          scale: { mode: P.Scale.FIT, autoCenter: P.Scale.CENTER_BOTH },
        });
      })
      .catch(() => {
        if (!closed) setError(true);
      });
    return () => {
      closed = true;
      scene.current = null;
      game?.destroy(true);
    };
  }, []);
  return (
    <div
      className="dungeonCanvas"
      ref={host}
      role="img"
      aria-label={
        'Dungeon map. Knight at ' +
        props.frame.state.player.x +
        ', ' +
        props.frame.state.player.y +
        '. ' +
        (props.fog ? 'Agent vision' : 'Spectator view')
      }
    >
      {!ready && !error && (
        <span className="mapError" role="status">
          Drawing dungeon…
        </span>
      )}
      {error && (
        <span className="mapError">
          Map unavailable. Actions are available in the event stream.
        </span>
      )}
    </div>
  );
}
