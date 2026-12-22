// One command to bring the Job Map up to date: node refresh.mjs [--discover] [--dry] [--force]
//   (default)    re-read every known company's board and the job APIs -> db.json -> jobmap-data.json -> Firestore (about 20 min)
//   --discover   first look for new companies and boards        (find-companies.mjs, about 1 h; rewrites discovered.json,
//                unresolved.json, jobs-agg.json, which stay in git so the next refresh keeps what it found)
//   --dry        build everything, upload nothing (the shrink guard still runs when a service account is set)
// The careers-site crawl (crawl-careers.mjs, needs a browser) is not part of this; run it by hand when wanted.
import { spawnSync } from 'node:child_process';

const flags = process.argv.slice(2);
const run = (script, extra = [], { fatal = true } = {}) => {
  console.log(`\n== ${script}`);
  const r = spawnSync(process.execPath, [new URL(`./${script}`, import.meta.url).pathname, ...extra], { stdio: 'inherit' });
  if (r.status !== 0) {
    if (!fatal) {
      console.error(`::warning::${script} failed (${r.status}); continuing with existing company list`);
      return false;
    }
    console.error(`${script} failed (${r.status})`);
    process.exit(r.status || 1);
  }
  return true;
};
let discoverFailed = false;
if (flags.includes('--discover')) discoverFailed = !run('find-companies.mjs', [], { fatal: false });
run('build-db.mjs');
run('build-data.mjs');
run('upload.mjs', [...flags.filter((f) => f === '--dry' || f === '--force'), '--skip-ats=workday']);
if (discoverFailed) {
  console.error('::warning::Job board refresh succeeded, though monthly discovery failed.');
  process.exit(1);
}
