import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadTracker, reconcileRows, requireSaved } from '../../shared/recordSync.js';

test('same-ID updates and zero-record snapshots replace existing data', () => {
  const original = [{ id: '1', status: 'Sourced', documents: {} }];
  const updated = [{ id: '1', status: 'Verified', documents: {} }];
  assert.equal(reconcileRows(original, updated), updated);
  const empty = [];
  assert.equal(reconcileRows(original, empty), empty);
  assert.equal(reconcileRows(original, structuredClone(original)), original);
  assert.throws(() => reconcileRows(original, null), /Invalid/);
});

test('older fetch cannot supersede a newer fetch or confirmed mutation', () => {
  const tracker = createReadTracker();
  const first = tracker.begin();
  const second = tracker.begin();
  assert.equal(tracker.isCurrent(first), false);
  assert.equal(tracker.isCurrent(second), true);
  tracker.invalidate();
  assert.equal(tracker.isCurrent(second), false);
});

test('failed database results are surfaced before updating local state', () => {
  assert.throws(() => requireSaved({ success: false, error: 'Write failed' }, 'Fallback'), /Write failed/);
  assert.throws(() => requireSaved(null, 'Fallback'), /Fallback/);
  const success = { success: true, data: { id: '1' } };
  assert.equal(requireSaved(success), success);
});
