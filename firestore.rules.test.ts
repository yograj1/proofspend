import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

describe('Firestore Security Rules — Eight Pillars & Dirty Dozen Verification', () => {
  it('includes rules_version 2 and default-deny catch-all first', () => {
    assert.match(rulesSource, /^rules_version\s*=\s*'2';/);
    const catchAllIdx = rulesSource.indexOf('match /{document=**}');
    const usersIdx = rulesSource.indexOf('match /users/{uid}');
    assert.ok(catchAllIdx > 0 && catchAllIdx < usersIdx, 'Default-deny catch-all must precede collection rules');
    assert.ok(rulesSource.includes('allow read, write: if false;'));
  });

  it('enforces email_verified == true and UID ownership across every collection', () => {
    assert.ok(rulesSource.includes('request.auth.token.email_verified == true'));
    assert.ok(rulesSource.includes('request.auth.uid == uid'));
    assert.ok(rulesSource.includes('data.email == request.auth.token.email'));
    // Must never contain permissive rules
    assert.doesNotMatch(rulesSource, /allow\s+read,\s*write:\s*if\s+true/);
    assert.doesNotMatch(rulesSource, /allow\s+list:\s*if\s+isSignedIn\(\)\s*;/);
  });

  it('enforces Master Gate parent profile existence on all subcollections', () => {
    assert.ok(rulesSource.includes('exists(/databases/$(database)/documents/users/$(uid))'));
    assert.ok(rulesSource.includes('match /settings/{settingId}'));
    assert.ok(rulesSource.includes('match /receipts/{receiptId}'));
    assert.ok(rulesSource.includes('match /reports/{reportId}'));
  });

  it('blocks shadow fields, immutable field tampering, and client-forged timestamps', () => {
    assert.ok(rulesSource.includes('data.keys().hasAll('));
    assert.ok(rulesSource.includes('data.keys().hasOnly('));
    assert.ok(rulesSource.includes('incoming().diff(existing()).affectedKeys().hasOnly('));
    assert.ok(rulesSource.includes('incoming().createdAt == request.time'));
    assert.ok(rulesSource.includes('incoming().updatedAt == request.time'));
    assert.ok(rulesSource.includes('incoming().createdAt == existing().createdAt'));
    assert.ok(rulesSource.includes('incoming().ownerId == existing().ownerId'));
  });

  it('locks finalized reports against updates (terminal state locking)', () => {
    const reportsSection = rulesSource.slice(rulesSource.indexOf('match /reports/{reportId}'));
    assert.ok(reportsSection.includes('allow update: if false;'));
  });

  it('covers every Firestore collection declared in firebase-blueprint.json', () => {
    const paths = Object.keys(blueprint.firestore || {});
    assert.deepEqual(paths.sort(), [
      '/users/{uid}',
      '/users/{uid}/receipts/{receiptId}',
      '/users/{uid}/reports/{reportId}',
      '/users/{uid}/settings/{settingId}',
    ]);
  });

  it('enforces query-side owner filtering on all allow list rules and denies users listing', () => {
    assert.ok(rulesSource.includes('allow list: if false;'));
    const listRules = rulesSource.match(/allow list:[^\n]+/g) || [];
    assert.equal(listRules.length, 4);
    for (const rule of listRules) {
      if (rule.includes('if false')) continue;
      assert.ok(
        rule.includes('resource.data.ownerId == request.auth.uid'),
        `Every allow list rule must enforce resource.data.ownerId == request.auth.uid: ${rule}`
      );
    }
  });
});
