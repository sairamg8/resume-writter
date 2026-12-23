// How well a Job Map role fits a résumé: the languages and skills the role's tags name (jobMapData's rowTags) that the
// résumé's own text names too. It all happens in the browser; no résumé text leaves it. Pure functions, relative
// imports only: Node's test runner loads this file as it is (tests/unit/job-map-match.unit.mjs).
import { rowTags } from './jobMapData.js';
import { extractTagsFromText } from './jobMapTags.js';
import { richTextToPlain } from './richText.js';
import { storedText } from './storedText.js';

/** A list of skills however it is written, "Python; Go; Rust" or "Go (advanced)", with commas: short names ("Go", "R") are read as skills in a list only. */
const listed = (v) => storedText(v).replace(/[;()•·]/g, ', ');

/** What an entry of each section says about its owner's skills. An employer's or a school's name says nothing of them. */
const ENTRY_TEXT = {
  experience: (it) => [it.role, it.description, it.bullets],
  projects: (it) => [it.name, listed(it.technologies), it.description, it.bullets],
  skills: (it) => [it.category, listed(it.skills)],
  // Alone "English" is no tag, as any posting may name it. Listed here, at whatever level, it is a language of the person.
  languages: (it) => [`${storedText(it.language).replace(/\benglish\b/i, '$& speaker')} ${storedText(it.proficiency)}`],
};

/** `it` (the personal info, an entry) without the fields its eyes hide: they do not print, so they do not count. */
function shown(it) {
  const hidden = Array.isArray(it?.hiddenFields) ? it.hiddenFields : [];
  return hidden.length ? Object.fromEntries(Object.entries(it).filter(([key]) => !hidden.includes(key))) : it;
}

/**
 * The languages and skills, as a role's tags name them, that `resume` names: its headline, summary, work, projects,
 * skills and languages, as far as they print (a hidden section, entry or field is left out).
 */
export function resumeTags(resume) {
  const personal = shown(resume?.personal);
  const texts = [personal?.title, personal?.summary];
  for (const section of Array.isArray(resume?.sections) ? resume.sections : []) {
    const read = ENTRY_TEXT[section?.type];
    if (!read || section.visible === false || !Array.isArray(section.items)) continue;
    for (const item of section.items) if (item && typeof item === 'object' && item.visible !== false) texts.push(...read(shown(item)));
  }
  // Each piece ends in a comma, so the last skill of a list is still read as one of a list ("Docker, Go").
  const text = texts.map((t) => richTextToPlain(storedText(t)).trim()).filter(Boolean).map((t) => `${t.replace(/\s*\n\s*/g, ', ')}, `).join('');
  const { skills, langs } = extractTagsFromText({ title: text });
  return new Set([...langs, ...skills]);
}

/**
 * How much of what a role asks for (`tags`, rowTags of its row) the résumé names (`mine`, resumeTags): `hits` of
 * `total`, their `labels`, and the `score` the list is ordered by. The 2 in it puts a role that matches in five
 * tags of six above one that matches in its only tag: the more a role says, the more its match means.
 */
export function matchRole(tags, mine) {
  const wanted = [...tags.langs, ...tags.skills];
  const labels = wanted.filter((t) => mine.has(t));
  return { hits: labels.length, total: wanted.length, score: labels.length / (wanted.length + 2), labels };
}

/** Each row's match with the résumé, by row. */
export const matchRows = (rows, mine) => new Map(rows.map((r) => [r, matchRole(rowTags(r), mine)]));

/** `rows`, the best match first and the ones with none last; equals stay in their order. */
export const bestMatchFirst = (rows, matches) => [...rows].sort((a, b) => matches.get(b).score - matches.get(a).score);
