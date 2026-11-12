import type { ConceptView } from '@ais/world';
import type { BodyView, FrameInfo } from './render/world';

export type { BodyView, ConceptView };

export interface SpawnPublic {
  x: number;
  y: number;
  biome: string;
  temperature: number;
  height: number;
  waterKind: string | null;
  waterDistance: number;
  mountainDistance: number;
  score: number;
}

export interface PublicWorld {
  id: string;
  name: string;
  seed: number;
  tick: number;
  speed: number;
  paused: boolean;
  spawn: SpawnPublic;
}

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
}

export interface Session {
  user: SessionUser;
  world: PublicWorld;
  mustChangePassword: boolean;
  totpEnabled: boolean;
}

export interface ChronicleEvent {
  id: number;
  tick: number;
  kind: string;
  severity: number;
  data: Record<string, unknown>;
}

export interface WorldState {
  world: PublicWorld;
  bodies: BodyView[];
  /** Everything the world has worked out, folded out of the bodies that hold it. */
  codex: ConceptView[];
  events: number;
  digest: string;
}

export type { FrameInfo };
