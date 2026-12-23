import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/utils/firebase';
import { MAX_COMPANY_CHUNKS, chunkCount, chunkIds } from '@/utils/jobMapData';

// Loaded on demand, never with the start-up code (the account menu and the Job Map page import it
// when they need it). The documents live in `jobmap/*`; firestore.rules lets an account read and write
// them only when the owner made it an access document (`jobmap_access/<email>`, in the console).
//
// One upload is one build: its documents are `<build>_US-0`, `<build>_companies-0` … and `meta` names the build. A role
// row points at its company by position, so the rows and the companies must come from one build: written over in place,
// they put other employers' names on the roles of a page that was open while the weekly upload ran.

// Firestore takes no nested arrays, so a chunk is one JSON string in a field (under the 1 MiB document limit).
const COMPANY_CHUNK = 1500;

/** The id a document is stored under; data uploaded before builds had names has no prefix. Same rule in tools/job-map/docs.mjs. */
const docId = (build, id) => (build ? `${build}_${id}` : id);

/** A new build is named by its time: "20261222T031700Z". Same rule as buildId in tools/job-map/docs.mjs. */
const buildName = (now) => now.toISOString().replace(/[-:]|\.\d+/g, '');

/** What a load throws when a document of its build is gone (newer data replaced it): the page then loads the meta again. */
export const STALE = 'jobmap/stale';
const stale = () => Object.assign(new Error('This Job Map data was replaced by a newer upload.'), { code: STALE });

/**
 * The answer for a read of `jobmap/meta` that threw: false when the rules refused it (permission-denied: the
 * account has no access document, a clean "no access"), else 'failed' (offline, unavailable, a timeout:
 * the read did not say, so an allowed account must not be treated as refused).
 */
export function accessFromError(e) {
  return e?.code === 'permission-denied' ? false : 'failed';
}

/**
 * The calls over a Firestore: `fs` the SDK's functions (doc, getDoc, setDoc), `cloud` its database (null: a build with
 * no cloud), `now` the clock. The tests run this very code on tests/pdf/fake-firestore.mjs.
 */
export function jobMapIoOver(fs, cloud, now = () => new Date()) {
  const ref = (id) => fs.doc(cloud, 'jobmap', id);

  /** The rows of chunk documents `ids`, in order. One that is missing is not an empty one: the build has been replaced. */
  async function rowsOf(build, ids) {
    const parts = await Promise.all(ids.map((id) => fs.getDoc(ref(docId(build, id)))));
    if (parts.some((p) => !p.exists())) throw stale();
    return parts.flatMap((p) => JSON.parse(p.data().json));
  }

  return {
    /**
     * True when this account may use the Job Map: the server answers the `jobmap/meta` read instead of refusing it.
     * False when it is refused (or there is no cloud); 'failed' when the read itself failed and nothing is known.
     */
    async hasJobMapAccess() {
      if (!cloud) return false;
      try { await fs.getDoc(ref('meta')); return true; } catch (e) { return accessFromError(e); }
    },

    /** {crawled, counts, companies, build} or null when no data was loaded yet; `build` is what loadCountry needs. */
    async loadMeta() {
      const s = await fs.getDoc(ref('meta'));
      if (!s.exists()) return null;
      const { crawled, counts, companyChunks, build = '' } = s.data();
      const ids = Array.from({ length: chunkCount(companyChunks, MAX_COMPANY_CHUNKS) }, (_, i) => `companies-${i}`);
      return { crawled, counts, companies: await rowsOf(build, ids), build };
    },

    /** All roles of one country in `build` (loadMeta's): its chunk documents in order. */
    loadCountry(country, count, build = '') {
      return rowsOf(build, chunkIds(country, count));
    },

    /**
     * Writes a built data file (tools/job-map/build-data.mjs) as a build of its own: the chunks one by one, then the
     * meta that names them, so what the stored meta names is whole until the last write. The replaced build is left to
     * the weekly upload to remove (upload.mjs).
     */
    async saveData({ meta, chunks }, onProgress = () => {}) {
      const build = buildName(now());
      const companyChunks = Math.ceil(meta.companies.length / COMPANY_CHUNK);
      const docs = [
        ...Object.entries(chunks),
        ...Array.from({ length: companyChunks }, (_, i) => [`companies-${i}`, meta.companies.slice(i * COMPANY_CHUNK, (i + 1) * COMPANY_CHUNK)]),
      ];
      let done = 0;
      for (const [id, rows] of docs) {
        await fs.setDoc(ref(docId(build, id)), { json: JSON.stringify(rows) });
        done += 1;
        onProgress(done, docs.length);
      }
      // `feeds` is for the weekly upload (docs.mjs shrinkProblems); a file built before it was counted has none.
      await fs.setDoc(ref('meta'), { crawled: meta.crawled, counts: meta.counts, ...(meta.feeds ? { feeds: meta.feeds } : {}), companyChunks, build });
    },
  };
}

/** The real calls. */
export const { hasJobMapAccess, loadMeta, loadCountry, saveData } = jobMapIoOver({ doc, getDoc, setDoc }, db);
