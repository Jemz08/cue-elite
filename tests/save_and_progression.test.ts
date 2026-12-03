import assert from 'node:assert/strict';
import test from 'node:test';
import { getCueDef, getCueGameplayMultipliers, getCueStatsAtLevel } from '../src/catalog/CuesCatalog';
import {
  claimDailyReward,
  unlockCue,
  unlockTable,
  upgradeCue,
} from '../src/progression/ProgressionSystem';
import {
  createTournament,
  recordTournamentPlayerResult,
} from '../src/progression/TournamentManager';
import { createDefaultSaveData, SaveManager, type StorageAdapter } from '../src/save/SaveManager';

class MockStorage implements StorageAdapter {
  store = new Map<string, string>();
  getItem(k: string): string | null {
    return this.store.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.store.set(k, v);
  }
  removeItem(k: string): void {
    this.store.delete(k);
  }
}

test('SaveManager round-trips data and recovers from truncated primary save via backup', () => {
  const storage = new MockStorage();
  const mgr = new SaveManager(storage);

  const first = createDefaultSaveData();
  first.coins = 777;
  first.level = 3;
  assert.equal(mgr.save(first), true);

  const second = { ...first, coins: 1234 };
  assert.equal(mgr.save(second), true); // first is now in backup slot

  const normalLoad = mgr.load();
  assert.equal(normalLoad.recoveredFromBackup, false);
  assert.equal(normalLoad.data.coins, 1234);

  // Corrupt primary save to simulate crash mid-write
  storage.setItem('cue_elite_save_v1', '{"version":1,"coins":');
  const recovered = mgr.load();
  assert.equal(recovered.recoveredFromBackup, true);
  assert.equal(recovered.data.coins, 777);
});

test('cue progression unlocks, upgrades cleanly, and preserves fair competitive bounds', () => {
  let save = createDefaultSaveData();
  save.level = 5;
  save.coins = 3000;

  const unlockRes = unlockCue(save, 'frostbite');
  assert.equal(unlockRes.ok, true);
  save = unlockRes.updatedSave!;
  assert.ok(save.unlockedCues.includes('frostbite'));

  const upgRes = upgradeCue(save, 'frostbite');
  assert.equal(upgRes.ok, true);
  save = upgRes.updatedSave!;
  assert.equal(save.cueLevels.frostbite, 2);

  // Check fair competitive balance between starter and mythic cue
  const starterMult = getCueGameplayMultipliers(getCueStatsAtLevel(getCueDef('golden_monarch'), 1));
  const mythicMult = getCueGameplayMultipliers(getCueStatsAtLevel(getCueDef('diamond_phantom'), 5));
  assert.ok(
    mythicMult.powerScale / starterMult.powerScale < 1.15,
    'premium cue power edge must remain competitively fair'
  );
});

test('table unlock, daily reward duplicate guard, and 3-round tournament victory work end-to-end', () => {
  let save = createDefaultSaveData();
  save.level = 4;
  save.coins = 2000;

  const tableRes = unlockTable(save, 'neon_pulse');
  assert.equal(tableRes.ok, true);
  save = tableRes.updatedSave!;
  assert.ok(save.unlockedTables.includes('neon_pulse'));
  assert.equal(save.tableCustomization.tableId, 'neon_pulse');

  const today = new Date('2026-12-01T12:00:00Z');
  const claim1 = claimDailyReward(save, today);
  assert.ok(claim1 !== null);
  save = claim1!.updated;
  assert.equal(claimDailyReward(save, today), null, 'must prevent double daily claim same day');

  let bracket = createTournament('Tester');
  bracket = recordTournamentPlayerResult(bracket, true);
  assert.equal(bracket.currentRound, 1);
  bracket = recordTournamentPlayerResult(bracket, true);
  assert.equal(bracket.currentRound, 2);
  bracket = recordTournamentPlayerResult(bracket, true);
  assert.equal(bracket.champion, true);
});

test('SaveManager persists and sanitizes controls.aimWheelPosition', () => {
  const storage = new MockStorage();
  const manager = new SaveManager(storage);
  const fresh = manager.load().data;
  assert.equal(fresh.controls.aimWheelPosition, 'bottom');

  manager.save({ ...fresh, controls: { ...fresh.controls, aimWheelPosition: 'right' } });
  assert.equal(new SaveManager(storage).load().data.controls.aimWheelPosition, 'right');

  const raw = JSON.parse(storage.getItem([...storage.store.keys()][0])!);
  raw.controls.aimWheelPosition = 'sideways';
  storage.setItem([...storage.store.keys()][0], JSON.stringify(raw));
  assert.equal(new SaveManager(storage).load().data.controls.aimWheelPosition, 'bottom');
});
