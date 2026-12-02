import type { ActiveScreen, BallId, MatchState, ShotOutcome, Vec3 } from './types';

export interface GameEventMap {
  'physics:cueStrike': {
    power: number;
    position: Vec3;
    cueEffect: string;
    angle?: number;
  };
  'physics:ballHit': { ballA: BallId; ballB: BallId; speed: number; position: Vec3 };
  'physics:railHit': { ballId: BallId; speed: number; position: Vec3 };
  'physics:pocketed': { ballId: BallId; pocketIndex: number; position: Vec3; speed: number };
  'physics:settled': Record<string, never>;
  'match:stateChanged': { state: MatchState };
  'match:callout': { title: string; subtitle?: string; tone: 'neutral' | 'positive' | 'foul' };
  'match:shotEvaluated': { outcome: ShotOutcome };
  'ui:click': { intensity?: 'light' | 'confirm' };
  'audio:chalk': { intensity?: number };
  'audio:cueEquip': { cueEffect: string; rarity: string };
  'audio:cuePreview': { cueEffect: string; rarity: string; power?: number };
  'audio:foul': { reason: string };
  'audio:rackLoad': Record<string, never>;
  'audio:dailyReward': Record<string, never>;
  'audio:itemBuy': { category?: 'cue' | 'table' | 'option' | 'upgrade' };
  'audio:screenChanged': { screen: ActiveScreen };
  'camera:trauma': { amount: number };
}

type Listener<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEventMap, Set<Listener<unknown>>>();

  on<K extends keyof GameEventMap>(event: K, fn: Listener<GameEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<unknown>);
    return () => {
      set?.delete(fn as Listener<unknown>);
    };
  }

  emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
