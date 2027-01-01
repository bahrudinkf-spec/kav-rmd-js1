import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules exists and covers every collection in firebase-blueprint.json', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);

  const expectedMatches = ['match /users/{userId}', 'match /kavlings/{kavlingId}', 'match /payments/{paymentId}'];
  for (const m of expectedMatches) {
    assert.ok(rules.includes(m), `Missing rules block: ${m}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 3);
});

test('Dirty Dozen security invariants are enforced in firestore.rules', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // 1-3: Verified email, ownership isolation, no unverified admin spoof
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /request\.auth\.uid == userId/);

  // 4-5: Strict schema keys hasAll + hasOnly preventing shadow fields
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);

  // 6: Path variable ID hardening
  assert.match(rules, /id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // 7: Master Gate parent existence check for payments -> kavlings
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/kavlings\/\$\(incoming\(\)\.kavlingId\)\)/);

  // 8-9: Positive payment amount and YYYY-MM-DD regex
  assert.match(rules, /data\.amount > 0/);
  assert.match(rules, /data\.date\.matches\('\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'\)/);

  // 10-11: Immutability of ownerId/createdAt & server timestamp request.time
  assert.match(rules, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);

  // 12: Secure list queries checking resource.data / existing().ownerId
  assert.match(rules, /existing\(\)\.ownerId == request\.auth\.uid/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});
