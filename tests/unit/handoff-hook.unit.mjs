// The Stop hook .claude/hooks/handoff-fresh.sh on a machine without jq: the owner's has none.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const HOOK = path.resolve('.claude/hooks/handoff-fresh.sh');
const which = (name) => execFileSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' }).trim();

it('reminds about an old handoff once, then lets the turn end', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handoff-hook-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(bin);
  fs.mkdirSync(repo);
  for (const name of ['cat', 'git', 'grep']) fs.symlinkSync(which(name), path.join(bin, name));

  const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args]);
  const commit = (file) => {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), 'x');
    git('add', file);
    git('commit', '-qm', file);
  };
  git('init', '-q');
  commit('docs/tracking/HANDOFF.md');
  commit('src/a.js');

  const stop = (active) => spawnSync(which('bash'), [HOOK], {
    input: JSON.stringify({ stop_hook_active: active }), encoding: 'utf8', env: { PATH: bin, HOME: dir, CLAUDE_PROJECT_DIR: repo },
  });
  const first = stop(false);
  assert.equal(first.status, 2);
  assert.match(first.stderr, /1 code commit\(s\) behind/);
  assert.equal(stop(true).status, 0);
});
