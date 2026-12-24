// Import from a PDF, a Word file (.docx), Markdown or plain text (R2-148): the file's text as lines,
// read by importText.js into a new résumé. JSON stays with the importers it always had (the
// Dashboard's and the editor's); importDocument.js loads this on demand, and pdf.js only for a PDF.
import { headingType, linkText, markdownLines, readDateRange, resumeFromText } from './importText.js';
import { MAX_IMPORT_BYTES, TOO_BIG } from './importDocument.js';

const NO_TEXT = 'No text could be read from that file. A scanned PDF holds pictures of its pages, not text: export it again as text, or import a Word, text or JSON file.';
const SCANNED = 'That PDF looks like a scanned image: its pages have no text layer to read. Export the résumé again as a text PDF from the program it was written in, save it as a Word file, or run the scan through OCR (text recognition) first, and import that.';

// The size cap is shared with the JSON import, which reads its file whole as text (importDocument.js).
export { MAX_IMPORT_BYTES };
const DAMAGED = 'That Word file is damaged and cannot be read. Save it again as .docx (or PDF) and import that.';
/** The most pages of a PDF the import reads: far past any résumé, short of a file made to stall the page. */
export const MAX_PDF_PAGES = 200;
const TOO_MANY_PAGES = `That PDF has more than ${MAX_PDF_PAGES} pages, far more than a résumé. Import the résumé itself as a PDF, Word, text or JSON file.`;
const LOCKED ='That PDF is password-protected. Save a copy without a password (or as a Word file) and import that.';

// ── Word (.docx) ─────────────────────────────────────────────────────────────

const decode = (bytes) => new TextDecoder().decode(bytes);

/**
 * The most a part of a Word file may inflate to: a résumé's text is a few hundred kilobytes. A file of 20 MB
 * (MAX_IMPORT_BYTES) made to deflate a thousandfold would fill the tab's memory before a word was read.
 */
export const MAX_INFLATED_BYTES = 32 * 1024 * 1024;
const BOMB = 'That Word file holds far more text than a résumé can, so it was not opened. Import the résumé as a PDF, text or JSON file instead.';

/** Deflated bytes inflated with the browser's own DecompressionStream: no library to download. */
async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open Word files. Update it, or import the résumé as PDF, text or JSON.');
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let total = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    total += part.value.length;
    if (total > MAX_INFLATED_BYTES) {
      reader.cancel().catch(() => {});
      throw Object.assign(new Error(BOMB), { bomb: true });
    }
    parts.push(part.value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

/** One file of a zip archive (a .docx is one), found through its central directory; null if absent. */
export async function unzipEntry(bytes, name) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('That is not a Word (.docx) file. An older .doc must be saved as .docx (or PDF) first.');
  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  for (let n = 0; n < count && p + 46 <= bytes.length; n += 1) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const skip = nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    if (decode(bytes.subarray(p + 46, p + 46 + nameLen)) === name) {
      if (local + 30 > bytes.length) throw new Error(DAMAGED);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      if (start + size > bytes.length) throw new Error(DAMAGED);
      const data = bytes.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data).catch((e) => { throw e?.bomb ? e : new Error(DAMAGED); });
      throw new Error('That Word file is compressed in a way this import cannot read.');
    }
    p += 46 + skip;
  }
  return null;
}

const xmlText = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&');

// The elements whose patterns below read forward to the element's own end tag.
const BLOCK_ELEMENTS = new Set(['w:p', 'w:pPr', 'w:tbl', 'w:tr', 'w:tc']);

/**
 * `xml` as well-formed as the patterns below need: every "<" ends in a ">" before the next "<" (a stray one is the
 * text "&lt;"), and each paragraph, table, row, cell and paragraph-properties element has its end tag (the
 * missing ones are written where the enclosing element ends). A .docx from Word is that already, and comes back as
 * it is. Those patterns read to a ">" or an end tag from each start tag: a file with 20 000 start tags that
 * never close took seconds (time squared), and one with 400 000 of them minutes (typing-freeze 7a).
 */
function wellFormedXml(xml) {
  const n = xml.length;
  const lastGt = xml.lastIndexOf('>');
  const ends = { comment: xml.lastIndexOf('-->'), cdata: xml.lastIndexOf(']]>'), instruction: xml.lastIndexOf('?>') };
  const stack = []; // the open BLOCK_ELEMENTS, innermost last
  const openAt = new Map(); // name → their indexes in `stack`
  let out = '';
  let from = 0;
  let changed = false;
  const name = /\/?([^\s/>]+)/y;
  let gtAt = -2; // the first ">" at or after the last place asked from, which only moves forward
  const nextGt = (from) => {
    if (gtAt < from) gtAt = xml.indexOf('>', from);
    return gtAt;
  };
  const closeAbove = (index, at) => { // write the end tags of the elements above `index`, before `at`
    if (stack.length <= index) return;
    changed = true;
    out += xml.slice(from, at);
    from = at;
    while (stack.length > index) { const open = stack.pop(); openAt.get(open).pop(); out += `</${open}>`; }
  };
  for (let at = xml.indexOf('<'); at !== -1; at = xml.indexOf('<', at + 1)) {
    let end = -1; // the index after this token; -1: a "<" that starts none
    let tag = false;
    if (xml.startsWith('<!--', at)) { if (ends.comment >= at + 4) end = xml.indexOf('-->', at + 4) + 3; }
    else if (xml.startsWith('<![CDATA[', at)) { if (ends.cdata >= at + 9) end = xml.indexOf(']]>', at + 9) + 3; }
    else if (xml.startsWith('<?', at)) { if (ends.instruction >= at + 2) end = xml.indexOf('?>', at + 2) + 2; }
    else if (lastGt > at) {
      const gt = nextGt(at + 1);
      const lt = xml.indexOf('<', at + 1);
      if (lt === -1 || lt > gt) { end = gt + 1; tag = true; }
    }
    if (end === -1) { // a stray "<": text
      changed = true;
      out += `${xml.slice(from, at)}&lt;`;
      from = at + 1;
      continue;
    }
    if (tag) {
      name.lastIndex = at + 1;
      const found = name.exec(xml);
      const tagName = found && found[1];
      if (tagName && BLOCK_ELEMENTS.has(tagName)) {
        const closing = xml[at + 1] === '/';
        const open = openAt.get(tagName);
        if (closing) {
          if (open && open.length) closeAbove(open[open.length - 1] + 1, at), stack.pop(), open.pop();
        } else if (xml[end - 2] !== '/') {
          stack.push(tagName);
          if (open) open.push(stack.length - 1); else openAt.set(tagName, [stack.length - 1]);
        }
      }
    }
    at = end - 1;
  }
  if (stack.length) closeAbove(0, n);
  return changed ? out + xml.slice(from) : xml;
}

/**
 * `xml` without its <mc:Fallback> copies (docxXmlLines): each from its start to its own end — a copy
 * may hold another AlternateContent, with a Fallback of its own — and a self-closing one alone.
 */
function withoutFallbacks(xml) {
  let out = '';
  let depth = 0;
  let from = 0;
  for (const m of xml.matchAll(/<mc:Fallback\b[^>]*?(\/?)>|<\/mc:Fallback>/g)) {
    if (m[0].startsWith('</')) {
      if (depth && --depth === 0) from = m.index + m[0].length;
    } else if (!m[1]) {
      if (depth++ === 0) out += xml.slice(from, m.index);
    } else if (!depth) {
      out += xml.slice(from, m.index);
      from = m.index + m[0].length;
    }
  }
  return depth ? out : out + xml.slice(from);
}

/** Word's built-in list styles, List Bullet and List Number and the 2…5 of each, a level deeper apiece (R4-SW-I-02). */
const LIST_STYLE = /^List\s?(?:Bullet|Number)\s?(\d)?$/i;
const HEADING_STYLE = /^(?:heading|berschrift|titre)\s*(\d)?/i;
/** The basedOn links of a paragraph style followed for its list: a chain longer than any real one ends there. */
const MAX_STYLE_CHAIN = 20;
const NO_STYLES = new Map();
const NO_LIST = {};
const styleOf = (props) => /<w:pStyle w:val="([^"]*)"/.exec(props)?.[1] ?? '';

/**
 * The list a paragraph's properties, or a style's XML, put it in by their <w:numPr>: `{ numId, ilvl }`, each
 * undefined where the numPr names none; null with no numPr at all. A numId of 0 is Word's "no list" — how a
 * paragraph takes off the list its style gives it. Found by indexOf, not a pattern read to an end tag: a file of start
 * tags that never close is read in linear time (typing-freeze 7a).
 */
function numberingOf(xml) {
  const at = xml.indexOf('<w:numPr>');
  if (at < 0) return null;
  const end = xml.indexOf('</w:numPr>', at);
  const numPr = end < 0 ? xml.slice(at) : xml.slice(at, end);
  const ilvl = /<w:ilvl w:val="(\d+)"/.exec(numPr)?.[1];
  const numId = /<w:numId w:val="(\d+)"/.exec(numPr)?.[1];
  return { numId: numId === undefined ? undefined : Number(numId), ilvl: ilvl === undefined ? undefined : Number(ilvl) };
}

/**
 * word/styles.xml's paragraph styles that put their paragraphs in a list, by style id: `{ numId, ilvl }`, as
 * numberingOf reads a style's own <w:numPr>, each from the nearest style in its chain of basedOn styles to name it (a
 * style says nothing of what it leaves to the one it is based on). A custom list style keeps its numbering here,
 * and its paragraphs only name the style (R4-SW-I-02). A Heading style's numbering is left out, and the chain
 * stops at one: it numbers the sections ("1  Experience"), it is no bullet. The chain ends at a style this part
 * does not define, at a loop, and after MAX_STYLE_CHAIN links. An empty map for no styles.xml. Each style is
 * read from its start tag to the next one's, in a well-formed copy: a part of start tags that never close
 * is read in linear time too.
 */
export function docxStyles(xml) {
  const own = new Map(); // style id → { basedOn, numId, ilvl }, as the style itself names them
  for (const chunk of xml ? wellFormedXml(String(xml)).split(/<w:style\b/).slice(1) : []) {
    const gt = chunk.indexOf('>');
    const tag = gt < 0 ? chunk : chunk.slice(0, gt);
    const id = /\bw:styleId="([^"]*)"/.exec(tag)?.[1];
    const type = /\bw:type="([^"]*)"/.exec(tag)?.[1] ?? 'paragraph'; // a table's or a character's numbering is no paragraph's
    if (id === undefined || type !== 'paragraph') continue;
    const end = chunk.indexOf('</w:style>');
    const body = chunk.slice(gt + 1, end < 0 ? undefined : end);
    own.set(id, { basedOn: /<w:basedOn w:val="([^"]*)"/.exec(body)?.[1], ...numberingOf(body) });
  }
  if (!own.size) return NO_STYLES;
  const styles = new Map();
  for (const id of own.keys()) {
    const found = {};
    const seen = new Set();
    for (let at = id; own.has(at) && !seen.has(at) && seen.size < MAX_STYLE_CHAIN && !HEADING_STYLE.test(at); at = own.get(at).basedOn) {
      seen.add(at);
      found.numId ??= own.get(at).numId;
      found.ilvl ??= own.get(at).ilvl;
    }
    if (found.numId !== undefined || found.ilvl !== undefined) styles.set(id, found);
  }
  return styles;
}

/**
 * A paragraph's list level — 0 for a top-level item, 1 and more for a nested one — or -1 when it is no list item.
 * `props`: its <w:pPr>'s content; `style`: its style's id; `named`: the list that style gives (docxStyles), if any.
 * The paragraph's own <w:numPr> says, its numId and its ilvl each standing over the style's (a numId of 0 is no
 * list, whatever the style says); else the style's does; else Word's built-in List Bullet and List Number
 * styles are list items by their names, at the level their number gives where no ilvl says one (R4-SW-I-02).
 */
function listLevel(props, style, named = NO_LIST) {
  const own = numberingOf(props);
  const builtIn = LIST_STYLE.exec(style);
  const numId = own?.numId ?? named.numId;
  if (numId === undefined ? !own && !builtIn : numId === 0) return -1;
  return own?.ilvl ?? named.ilvl ?? Math.max(0, Number(builtIn?.[1] || 1) - 1);
}

/**
 * `xml` with an entry header set in a borderless table ("Acme Corp" | "Jan 2020 – Present", "Software
 * Engineer" | "Austin, TX", as many Word templates set one) read as the lines a tab or a PDF's baseline
 * gives: each row whose cells hold one line apiece as one paragraph, its cells joined by tabs. Read a
 * line a cell, the city went into the description, the next job took this one's company and a school
 * came in as the degree (R5-HUNT7-DOCX-TABLE-ROW-CELLS). Only a table with such a row ending in a date
 * is read so: a grid of skills or certificates a cell each ("Go" | "Rust", the Word export's Grids)
 * stays a line a cell. A row with a cell of several lines (a layout table's columns), a list item, a
 * nested table or a text box is left as it was too. The joined line takes its first cell's paragraph
 * properties (a heading stays one). `listed(props)`: whether a paragraph with these <w:pPr> contents
 * is a list item, as docxXmlLines reads one (its own numbering, or its style's).
 */
function joinedRows(xml, listed) {
  const PARA = /<w:p(?=[\s>/])[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g;
  const textOf = (p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((t) => xmlText(t[1])).join('').trim();
  const propsOf = (p) => /^\s*<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(p[1] ?? '')?.[1] ?? ''; // the paragraph's own, its first child
  const ROW = /<w:tr(?=[\s>])[^>]*>([\s\S]*?)<\/w:tr>/g;
  /** A row's one-line cells' paragraphs, or null for a row read a line a paragraph. */
  const oneLineCells = (inner) => {
    const cells = [...inner.matchAll(/<w:tc(?=[\s>])[^>]*>([\s\S]*?)<\/w:tc>/g)]
      .map((c) => [...c[1].matchAll(PARA)].filter((p) => textOf(p[0])));
    const paras = cells.flat();
    return paras.length < 2 || cells.some((c) => c.length > 1) || paras.some((p) => listed(propsOf(p))) ? null : paras;
  };
  // The innermost tables: a nested one's rows are read, its outer table's left as it was.
  return xml.replace(/<w:tbl(?=[\s>])[^>]*>(?:(?!<w:tbl[\s>])[\s\S])*?<\/w:tbl>/g, (tbl) => {
    if (/<w:txbxContent\b/.test(tbl)) return tbl;
    const dated = [...tbl.matchAll(ROW)].some((r) => {
      const paras = oneLineCells(r[1]);
      return paras && readDateRange(textOf(paras[paras.length - 1][0]).replace(/\s+/g, ' ')); // one space for a run: the date patterns read a long run of white space from each of its characters
    });
    if (!dated) return tbl;
    return tbl.replace(ROW, (row, inner) => {
      const paras = oneLineCells(inner);
      if (!paras) return row;
      const props = /^<w:pPr>[\s\S]*?<\/w:pPr>/.exec(paras[0][1].trim())?.[0] ?? '';
      const runs = paras.map((p) => p[1].replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, ''));
      return `<w:p>${props}${runs.join('<w:r><w:tab/></w:r>')}</w:p>`;
    });
  });
}

/**
 * word/document.xml as lines: a paragraph a line (its breaks as more lines, its tabs as tabs), a
 * list paragraph behind a "• ", an empty one as a blank line. A Heading style marks a heading, the
 * Title style the name — the app's Word export writes its section titles as Heading 1.
 *
 * A text box's paragraphs sit inside the paragraph that anchors it: each is a line of its own, after
 * the anchoring paragraph's own text (what comes before and after the box). Word saves every text box
 * twice, the drawing in <mc:Choice> and a VML copy in <mc:Fallback>: the copy is not read, or each
 * line of a designed résumé's header or side column came out twice (R4-IMP-04).
 *
 * `links`: the part's hyperlink targets by relationship id (docxLinks). A hyperlink whose text is not
 * its address — a contact shown as its Display label, "My profile" — reads as "My profile (https://…)"
 * (linkText), so the address is kept: the label alone was dropped, the URL nowhere (R4-IMP-10).
 *
 * `styles`: the paragraph styles' lists (docxStyles). A paragraph in a custom list style, whose numbering is
 * in styles.xml and not in its own <w:numPr>, is a list item at its style's level (R4-SW-I-02).
 */
export function docxXmlLines(xml, links = {}, styles = NO_STYLES) {
  // A single widened space run separates fields in Word's side-by-side job and
  // inline name headers (inlineGap). Preserve the boundary like a tab on readback.
  const source = wellFormedXml(String(xml)).replace(/<w:rPr>(?:<w:[^<>]{1,256}\/>){1,24}<\/w:rPr><w:t(?:\s[^>]*)?> <\/w:t>/g,
    run => Number(/<w:spacing w:val="(\d+)"/.exec(run)?.[1]) >= 40 ? '<w:tab/>' : run);
  const levelOf = (props, style = styleOf(props)) => listLevel(props, style, styles.get(style));
  const body = joinedRows(withoutFallbacks(source.split(/<w:body\b[^>]*>/)[1] ?? source), (props) => levelOf(props) >= 0);
  const lines = [];
  const levels = []; // each line's Heading level, 0 for none
  const open = []; // the paragraphs being read, the innermost last
  // A paragraph's line goes before the lines of the text boxes anchored in it (a heading's after them). Those were
  // put in with splice at the index the paragraph started at, which moves every line after it: paragraphs nested
  // 100 000 deep took minutes (time squared). Each finished paragraph keeps the ones that finished inside it
  // instead, and the lines are written out in order at the end.
  const finished = []; // the paragraphs that finished outside any other
  const emit = (node, parent) => (parent ? parent.kids : finished).push(node);
  const TOKEN = /<w:p(?=[\s>])[^>]*>|<\/w:p>|<w:pPr>([\s\S]*?)<\/w:pPr>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|ptab|br|cr|noBreakHyphen|softHyphen)(?:\s[^>]*)?\/>|<w:hyperlink\b([^>]*)>|<\/w:hyperlink>|<w:fldChar\b[^>]*?w:fldCharType="(begin|separate|end)"[^>]*>|<w:instrText\b[^>]*>([^<]*)<\/w:instrText>|<w:fldSimple\b([^>]*?)(\/?)>|<\/w:fldSimple>/g;
  // A field's result, as a link when its instruction is HYPERLINK: `field` the one ended, its text from `at`.
  // `para`'s text from `at` as a link to `to` (linkText), kept in its links for the rich text (R4-LO-05).
  // A paragraph's text is kept as pieces and its length: a link rewrote the string from its start (slice and
  // concatenate), so a paragraph of 20 000 links took seconds (time squared).
  const add = (para, text) => { para.pieces.push(text); para.size += text.length; };
  const takeFrom = (para, at) => { // the text from index `at` on, taken off
    const taken = [];
    let need = para.size - at;
    while (need > 0 && para.pieces.length) {
      const piece = para.pieces.pop();
      if (piece.length <= need) { taken.push(piece); need -= piece.length; para.size -= piece.length; }
      else { taken.push(piece.slice(piece.length - need)); para.pieces.push(piece.slice(0, piece.length - need)); para.size -= need; need = 0; }
    }
    return taken.reverse().join('');
  };
  const link = (para, at, to) => {
    const label = takeFrom(para, at);
    add(para, linkText(label, to));
    // Only an address the rich text may link (as the Markdown's and the PDF's): not javascript:, file: or a relative one.
    if (label.trim() && /^(?:https?:|mailto:|tel:)/i.test(to)) (para.links || (para.links = [])).push({ label: label.trim(), url: to });
  };
  const linkField = (para, field) => {
    const to = field && field.at >= 0 && hyperlinkTarget(field.instr);
    if (to) link(para, field.at, to);
  };
  for (const m of body.matchAll(TOKEN)) {
    const para = open[open.length - 1];
    if (m[5] !== undefined || m[6] !== undefined || m[7] !== undefined || m[0] === '</w:fldSimple>') {
      // A field (R4-LO-03): Word writes many a link as a HYPERLINK field, not a <w:hyperlink> — its
      // instruction in <w:instrText> runs between "begin" and "separate", the text it shows after them
      // up to "end"; or a <w:fldSimple w:instr="…"> around the text. Read as a <w:hyperlink> is.
      if (!para) continue;
      const fields = para.fields || (para.fields = []);
      if (m[5] === 'begin') fields.push({ instr: '', at: -1 });
      else if (m[5] === 'separate') { if (fields.length) fields[fields.length - 1].at = para.size; }
      else if (m[5] === 'end') linkField(para, fields.pop());
      else if (m[6] !== undefined) { if (fields.length) fields[fields.length - 1].instr += xmlText(m[6]); }
      else if (m[7] !== undefined) {
        if (!m[8]) fields.push({ instr: xmlText(/\bw:instr="([^"]*)"/.exec(m[7])?.[1] ?? ''), at: para.size, simple: true });
      } else if (fields[fields.length - 1]?.simple) linkField(para, fields.pop());
    } else if (m[4] !== undefined) {
      const id = /\br:id="([^"]*)"/.exec(m[4])?.[1];
      if (para && !m[0].endsWith('/>')) para.link = { to: links[id], at: para.size };
    } else if (m[0] === '</w:hyperlink>') {
      if (para?.link?.to) link(para, para.link.at, para.link.to);
      if (para) para.link = null;
    } else if (m[0] === '</w:p>') {
      if (!para) continue;
      open.pop();
      const style = styleOf(para.props);
      // A list item's numbering is its own <w:numPr>, else its style's in styles.xml (a custom list style names
      // only the style on its paragraphs), else Word's built-in List Bullet … List Number 5 by their names:
      // they keep theirs in styles.xml too (R4-SW-I-02). List Paragraph has none, so it is one only with a
      // numPr. Its level: a nested one's is 1 and more (R4-LO-02), its own w:ilvl, else its style's, else
      // its built-in style's number less one: List Bullet 2 is a level-1 item.
      const listed = levelOf(para.props, style);
      const list = listed >= 0;
      const depth = Math.max(0, listed);
      const heading = HEADING_STYLE.exec(style);
      // Its own line before its text boxes' lines, read while it was open: a side column's box is
      // anchored to the first paragraph, often the name, and the name comes first. A heading's after
      // them: a box of the name and contacts anchored to the first section's title ("PROFILE") is the
      // page's header, over that title.
      const level = heading ? Number(heading[1] || 1) : 0;
      const text = para.pieces.join('');
      const line = { text: list && text.trim() ? `• ${text}` : text, hint: heading ? 'heading' : (/^title$/i.test(style) ? 'name' : undefined), ...(depth ? { depth } : {}), ...(para.links ? { links: para.links } : {}) };
      emit({ line, level, after: Boolean(heading), kids: para.kids }, open[open.length - 1]);
    } else if (/^<w:p[\s>]/.test(m[0])) { // a paragraph's start (not <w:pPr>, not <w:ptab/>)
      if (!m[0].endsWith('/>')) open.push({ pieces: [], size: 0, props: '', kids: [] }); // <w:p/>: an empty one, no line (as before)
    }
    else if (!para) continue;
    else if (m[1] !== undefined) para.props = m[1];
    else if (m[2] !== undefined) add(para, xmlText(m[2]));
    // A non-breaking hyphen (Ctrl+Shift+-, "2019‑2021" kept on one line) is a hyphen; a soft one
    // (an optional break) is nothing. Before, both were dropped, and "2019‑2021" read "20192021".
    else if (m[3] === 'noBreakHyphen') add(para, '-');
    // An alignment tab (<w:ptab/>, Insert Alignment Tab: a date pushed to the right margin) is a tab too;
    // skipped before, "Acme Corp" and its date ran together and no date was read (R5-HUNT7-DOCX-ALIGNMENT-TAB-DROPPED).
    else if (m[3] !== 'softHyphen') add(para, m[3] === 'tab' || m[3] === 'ptab' ? '\t' : '\n');
  }
  // Written out in order: a paragraph's line, then its text boxes' paragraphs (a heading's line last).
  const todo = finished.map((node) => ({ node, seen: false })).reverse();
  while (todo.length) {
    const top = todo.pop();
    const { node } = top;
    if (top.seen || !node.kids.length) {
      if (!top.seen || node.after) { lines.push(node.line); levels.push(node.level); }
      continue;
    }
    // Pushed in reverse, so they come off in order: before the kids, or after them for a heading.
    if (node.after) todo.push({ node, seen: true });
    for (let i = node.kids.length - 1; i >= 0; i -= 1) todo.push({ node: node.kids[i], seen: false });
    if (!node.after) todo.push({ node: { ...node, kids: [] }, seen: false });
  }
  return headingLevels(lines, levels);
}

/**
 * A HYPERLINK field's address, from its instruction: ` HYPERLINK "https://…" \o "tip" `; null for one
 * to a place in the document (`\l "bookmark"` alone) or for another field (PAGE, TOC …).
 */
function hyperlinkTarget(instr) {
  const words = String(instr).match(/"[^"]*"|\S+/g) || [];
  if (!/^hyperlink$/i.test(words[0] || '')) return null;
  for (let i = 1; i < words.length; i += 1) {
    if (/^\\[lotm]$/i.test(words[i])) { if (/^\\[lot]$/i.test(words[i])) i += 1; continue; }
    if (words[i].startsWith('\\')) continue;
    return words[i].replace(/^"|"$/g, '').trim() || null;
  }
  return null;
}

/**
 * The Heading levels a Word file uses, as Markdown's: the top one used starts the sections ('heading'),
 * a deeper one an entry ('entry'), as Word's own résumé templates set them (Heading 1 "Experience",
 * Heading 2 "Senior Engineer | Acme Corp", Heading 3 its dates). Every level was a section, so a job's
 * title line became a section with nothing under it and was dropped (R4-IMP-03). A top-level heading
 * that is the file's first line and its only one of that level, over deeper ones, is the name.
 */
function headingLevels(lines, levels) {
  const used = levels.filter(Boolean);
  if (!used.length) return lines;
  let top = used.reduce((a, b) => Math.min(a, b), Infinity); // (not Math.min(...used): an argument list that long throws)
  const first = lines.findIndex((l) => l.text.trim());
  const named = !lines.some((l) => l.hint === 'name') && levels[first] === top
    && used.filter((v) => v === top).length === 1 && used.some((v) => v > top);
  if (named) top = used.filter((v) => v !== top).reduce((a, b) => Math.min(a, b), Infinity);
  return lines.map((l, i) => {
    if (!levels[i]) return l;
    if (named && i === first) return { ...l, hint: 'name' };
    return levels[i] > top ? { ...l, hint: 'entry' } : l;
  });
}

/** A part's relationships file (word/_rels/<part>.rels) as its relationships: { id, type, target }. */
function docxRels(rels) {
  return [...wellFormedXml(String(rels ?? '')).matchAll(/<Relationship\b([^>]*)>/g)].map(([, attrs]) => {
    const attr = (name) => xmlText(new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1] ?? '');
    return { id: attr('Id'), type: attr('Type'), target: attr('Target') };
  });
}

/** A part's relationships file as its hyperlinks' targets, by id. */
export function docxLinks(rels) {
  return Object.fromEntries(docxRels(rels).filter((r) => r.type.endsWith('/hyperlink') && r.target).map((r) => [r.id, r.target]));
}

/** One part of a .docx (word/document.xml, word/header1.xml) as lines, with its own hyperlinks' targets and the file's paragraph styles (docxStyles). */
async function docxPartLines(bytes, part, styles) {
  const xml = await unzipEntry(bytes, `word/${part}`);
  if (!xml) return null;
  const rels = await unzipEntry(bytes, `word/_rels/${part}.rels`);
  return docxXmlLines(decode(xml), docxLinks(rels && decode(rels)), styles);
}

// "page", white space, a number and "of" a number, each part optional: \s*\d*(?:\s*of\s*\d+)? split a long run of white
// space between its two \s* every way (time squared); this reads the same text with one reading of each space.
// The white space before the number is part of the optional group, so no \s* is followed by another \s*: the tail below
// ends in \s*$, and "page", a long run of spaces and a letter was read as every split of the run between the two.
const PAGE_OF = 'page(?:\\s*\\d+(?:\\s*of\\s*\\d+)?|\\s*of\\s*\\d+)?';
const FURNITURE = new RegExp(`^(?:curriculum vitae|cv|r[ée]sum[ée]|confidential|draft|page\\s*|${PAGE_OF}|\\d{1,3})$`, 'i');
/** The link lists a joined PDF item owns (and may add to), not the ones it shares with a line it came from. */
const ownedLinks = new WeakSet();
// The separator starts where a run of white space does (a match starting inside one starts at its start too), and a
// tab in the run is looked for ahead, once, so a long run is not read again from each of its characters.
const FURNITURE_TAIL = new RegExp(`(?<!\\s)(?:\\s+[-–—|·•]\\s+|(?=[^\\S\\t]*\\t)\\s+)(?:curriculum vitae|cv|r[ée]sum[ée]|confidential|draft|${PAGE_OF})\\s*$`, 'i');

/**
 * The page header the first page shows, as lines, else []: many résumés set the name and the contact
 * line in Word's page header (Insert → Header), which is not in word/document.xml — they were lost,
 * and the first body line ("Summary") became the name (R4-IMP-05). The first section's "first page"
 * header when it has a different first page (<w:titlePg/>), else its default one. The app's own export
 * has a different first page with no header on it, its running header ("Name · Page 2") on the others:
 * none of that is read.
 */
async function docxHeaderLines(bytes, xml, styles) {
  // (Without an end tag no start is worth trying: each read to the end.)
  const sect = xml.includes('</w:sectPr>') ? /<w:sectPr\b[\s\S]*?<\/w:sectPr>/.exec(xml)?.[0] ?? '' : '';
  const titlePage = /<w:titlePg(?:\s+w:val="(?:1|true|on)")?\s*\/>/.test(sect);
  const ref = [...sect.matchAll(/<w:headerReference\b[^>]*>/g)].map(([tag]) => tag)
    .find((tag) => new RegExp(`w:type="${titlePage ? 'first' : 'default'}"`).test(tag));
  const id = ref && /\br:id="([^"]*)"/.exec(ref)?.[1];
  if (!id) return [];
  const rels = await unzipEntry(bytes, 'word/_rels/document.xml.rels');
  const target = docxRels(rels && decode(rels)).find((r) => r.id === id)?.target.replace(/^\/?word\//, '');
  const lines = (target && await docxPartLines(bytes, target, styles)) || [];
  // A header's furniture is no name: "Curriculum Vitae", "Confidential", "Page 1"; and "Robin Vale –
  // Resume" is the name alone.
  return lines
    .map((l) => ({ ...l, text: l.text.replace(FURNITURE_TAIL, '') }))
    .filter((l) => !FURNITURE.test(l.text.trim()));
}

/**
 * A .docx file's text as lines (docxXmlLines), its hyperlinks' targets read from its relationships:
 * the first page's header first (docxHeaderLines), less any line the body starts with too, then the body.
 */
export async function docxLines(bytes) {
  const xml = await unzipEntry(bytes, 'word/document.xml');
  if (!xml) throw new Error('That Word file has no document in it.');
  const text = wellFormedXml(decode(xml));
  const rels = await unzipEntry(bytes, 'word/_rels/document.xml.rels');
  // The styles' lists are best-effort: a styles part that cannot be read costs the lists its styles give, not the import.
  const stylesXml = await unzipEntry(bytes, 'word/styles.xml').catch(() => null);
  const styles = docxStyles(stylesXml && decode(stylesXml));
  const body = docxXmlLines(text, docxLinks(rels && decode(rels)), styles);
  const opening = new Set(body.map((l) => l.text.trim()).filter(Boolean).slice(0, 12));
  const header = (await docxHeaderLines(bytes, text, styles)).filter((l) => !l.text.trim() || !opening.has(l.text.trim()));
  return header.some((l) => l.text.trim()) ? [...header, { text: '', hint: undefined }, ...body] : body;
}

// ── PDF ──────────────────────────────────────────────────────────────────────

const MARKER = /^(?:[•◦▪▸‣⁃●○■–-]|\d{1,2}[.)]|[a-z][.)]|[ivx]{1,4}[.)])$/i;

const heightOf = (it) => it.h || 10;
const sizeRatio = (a, b) => Math.max(heightOf(a), heightOf(b)) / Math.min(heightOf(a), heightOf(b));
/** Two baselines close enough, for their text's size, to be one line. */
const sameLine = (y1, h1, y2, h2) => Math.abs(y1 - y2) <= Math.max(1.5, Math.min(h1, h2) * 0.35);

/** Text items with text, grouped by baseline `{ y, h, items }`, top to bottom. */
function rowsOf(items) {
  const rows = [];
  const sorted = items.filter((it) => typeof it.str === 'string' && it.str.trim())
    .sort((a, b) => b.y - a.y || a.x - b.x);
  // The rows are in order of their y, highest first, as the items are: an item can only join one whose y is within
  // its own height's reach of its own, at the end of the list. (Asking every row for each item took time squared in
  // the rows: 16 000 of them, six seconds.) Without finite y's the order says nothing, and every row is asked.
  const ordered = sorted.every((it) => Number.isFinite(it.y));
  for (const it of sorted) {
    const h = heightOf(it);
    let row;
    if (ordered) {
      const reach = it.y + Math.max(1.5, h * 0.35);
      for (let i = rows.length - 1; i >= 0 && rows[i].y <= reach; i -= 1) if (sameLine(rows[i].y, rows[i].h, it.y, h)) row = rows[i]; // the first of them, the highest
    } else row = rows.find((r) => sameLine(r.y, r.h, it.y, h));
    if (!row) { row = { y: it.y, h, items: [] }; rows.push(row); }
    row.h = Math.max(row.h, h);
    row.items.push(it);
  }
  return rows.sort((a, b) => b.y - a.y);
}

/** The narrowest empty band, in pt, a gutter between two columns leaves; the narrowest column. */
const GUTTER = 10;
const MIN_COLUMN = 60;
/** The most lines of a page whose section headings alone may say it has two columns (headedColumns). */
const SHORT_PAGE = 40;

/**
 * A run of rows read as two columns at the gutter `at` when they are two: most of its lines have
 * text on one side of it alone, and each side has lines of its own, three or more one after another
 * with no line shared across (a side column's labels and a main column's paragraphs fall on
 * baselines of their own). A right-aligned date or a second contact shares its line with the text
 * at its left, and a location under a date sits alone between such lines (Executive's): that is one
 * column of entries with fields at the right, not two columns.
 */
function isTwoColumns(rows, at) {
  const alone = { left: 0, right: 0 };
  const streak = { left: 0, right: 0 };
  const most = { left: 0, right: 0 };
  for (const row of rows) {
    const l = row.items.some((it) => it.x < at);
    const r = row.items.some((it) => it.x >= at);
    if (l && r) { streak.left = 0; streak.right = 0; continue; }
    const side = l ? 'left' : 'right';
    alone[side] += 1;
    streak[side] += 1;
    most[side] = Math.max(most[side], streak[side]);
  }
  return most.left >= 3 && most.right >= 3 && alone.left + alone.right >= rows.length / 2;
}

/**
 * Two columns by their section headings: one at the left edge of each side ("CERTIFICATIONS" beside "PROFESSIONAL
 * EXPERIENCE"), not on one line, as two cells of a grid are. In capitals, as the designs print them: "Skills" or
 * "Experience" may be any words of a page. For a page too short for isTwoColumns: the Sidebar with one job and one
 * bullet was read across, its certificate's heading and the job's bullet as one line.
 */
function headedColumns(rows, at) {
  const edge = (items) => items.reduce((m, it) => Math.min(m, it.x), Infinity);
  const headings = (side) => {
    const left = edge(rows.flatMap(side));
    return rows.filter((r) => {
      const text = side(r).map((it) => it.str).join(' ').trim();
      return edge(side(r)) - left < 2 && !/\p{Ll}/u.test(text) && headingType(text);
    });
  };
  const [l, r] = [headings((row) => row.items.filter((it) => it.x < at)), headings((row) => row.items.filter((it) => it.x >= at))];
  return l.length > 0 && r.some((row) => !l.includes(row));
}

/**
 * One page's text items as blocks to read one after another (R2-148). A two-column page — the
 * Sidebar template's coloured side column beside its main one — read by baseline across the whole
 * width interleaves the columns line by line. So: find a gutter, an x band at least GUTTER wide that
 * no item crosses (a line that does, such as a full-width header or footer, is read across the page
 * as before); each run of rows between such lines that really is two columns (isTwoColumns) is read
 * column by column, the left one first, as a page is read. Each side is split the same way in turn,
 * so a page in three or more columns is read a column at a time, left to right (R2-148-b); every
 * block inside a side is a column's. A page with no gutter is one block.
 */
export function pdfPageBlocks(items) {
  const one = [{ items, column: false }];
  const texts = items.filter((it) => typeof it.str === 'string' && it.str.trim());
  if (texts.length < 8) return one;
  // (Not Math.min(...list): a page of 200 000 text items is more arguments than a call takes.)
  const minX = texts.reduce((m, it) => Math.min(m, it.x), Infinity);
  const maxX = texts.reduce((m, it) => Math.max(m, it.x + (it.w || 0)), -Infinity);
  // Candidates: where an item starts, the right column's edge. The one fewest lines cross wins.
  let best = null;
  for (const at of new Set(texts.map((it) => it.x))) {
    if (at - minX < MIN_COLUMN || maxX - at < MIN_COLUMN) continue;
    const crossing = texts.filter((it) => it.x < at - 0.5 && it.x + (it.w || 0) > at - GUTTER).length;
    if (crossing * 5 > texts.length) continue;
    if (!best || crossing < best.crossing) best = { at: at - 0.5, crossing };
  }
  if (!best) return one;
  const { at } = best;
  const crosses = (row) => row.items.some((it) => it.x < at && it.x + (it.w || 0) > at + 0.5 - GUTTER);

  // Runs of rows no line crosses, between the rows that cross the gutter.
  const rows = rowsOf(texts);
  const blocks = [];
  let whole = [];
  let run = [];
  const endRun = () => {
    if (run.length && (isTwoColumns(run, at) || (rows.length <= SHORT_PAGE && run.length === rows.length && headedColumns(run, at)))) {
      const atTop = !blocks.length && !whole.length; // nothing above this run: the columns start the page
      if (whole.length) blocks.push({ items: whole, column: false });
      whole = [];
      const its = run.flatMap((r) => r.items);
      // Either side may be columns of its own (a third column beside the second): split it again.
      // Each call has fewer items than the last, both sides holding lines, so this ends.
      const side = (part) => pdfPageBlocks(part).map((b) => ({ items: b.items, column: true }));
      const left = its.filter((it) => it.x < at);
      const right = its.filter((it) => it.x >= at);
      // The Sidebar with its details on the right (Design → Layout → Details): its name, set far larger
      // than any heading or entry, heads the right column, and a page is read from its name. Read
      // the right column first then, else the main column's summary came before the name and the résumé
      // was named after its first line.
      const tallest = (part) => part.reduce((m, it) => Math.max(m, heightOf(it)), 0);
      blocks.push(...(atTop && tallest(right) >= tallest(left) * 1.3 ? [right, left] : [left, right]).flatMap((part) => side(part)));
    } else for (const r of run) for (const it of r.items) whole.push(it);
    run = [];
  };
  for (const row of rows) {
    if (crosses(row)) { endRun(); for (const it of row.items) whole.push(it); } else run.push(row);
  }
  endRun();
  if (whole.length) blocks.push({ items: whole, column: false });
  return blocks.some((b) => b.column) ? blocks : one;
}

/**
 * One page's text items `{ str, x, y, w, h }` (y the baseline from the page's foot, pt) as lines, top
 * to bottom: items on one baseline are one line, in x order — a word gap a space, a wider gap (a date
 * at the right margin, two contacts, two grid cells; the app sets two fields on a line at least 0.7 em
 * apart, PdfItemHeader's fieldGap) a tab. A list item's marker
 * joins its text with a space. Each line keeps where it starts and ends, and its text height.
 */
export function pdfPageLines(items) {
  return rowsOf(items).map((row) => {
    const its = row.items.sort((a, b) => a.x - b.x);
    let text = '';
    let textX = its[0].x;
    // A marker in one run with its text ("• Built …", as Sidebar's main column sets a list item):
    // its text starts the marker's share of the run in, where a wrapped line of the item starts.
    const inline = /^\s*[•◦▪▸‣⁃●○■–-]\s+/.exec(its[0].str);
    if (inline && its[0].w) textX = its[0].x + (its[0].w * inline[0].length) / its[0].str.length;
    // A lone "·" first — in a run of its own or leading one — is the third level's list marker
    // (richText's BULLETS) or a separator a wrapped line starts with: pdfLinesOfPages tells which
    // (dotMarker). Where the text after it starts, for when it is a marker, and — in a run of its
    // own — the gap before that text (R5-IMP-01b).
    let dotX;
    let dotGap;
    const dot = /^\s*·\s+/.exec(its[0].str);
    if (dot && its[0].str.trim() !== '·' && its[0].w) dotX = its[0].x + (its[0].w * dot[0].length) / its[0].str.length;
    its.forEach((it, i) => {
      if (i) {
        const prev = its[i - 1];
        const gap = it.x - (prev.x + prev.w);
        if (i === 1 && prev.str.trim() === '·') { dotX = it.x; dotGap = gap; }
        const marker = i === 1 && MARKER.test(prev.str.trim());
        if (marker) { text = `${text.trim()} `; textX = it.x; }
        // A run in a much larger or smaller size is a field of its own: the name and the job title
        // set on one line (Compact's Inline layout) are only the Name & Title gap apart.
        else if (gap > Math.max(5, row.h * 0.55) || (gap > 2 && sizeRatio(prev, it) >= 1.4)) text = `${text.trimEnd()}\t`;
        else if (gap > row.h * 0.12 && !/\s$/.test(text) && !/^\s/.test(it.str)) text += ' ';
      }
      text += it.str;
    });
    const last = its[its.length - 1];
    const links = its.flatMap((it) => it.links || []);
    // The font of the line's first item, and whether the line ends in another font than it began in: a bold label and its
    // list run in on one line ("LANGUAGES: Python, …", the Sidebar's skills group) are two items in two fonts, the list's
    // last (fontChanged). An inline bold word in the middle of a line (regular, bold, regular) ends in its first font.
    const mixed = its[its.length - 1].font !== its[0].font;
    return { text: text.replace(/[ ]{2,}/g, ' ').trim(), font: its[0].font, mixed, x: its[0].x, textX, right: last.x + last.w, y: row.y, h: row.h, ...(dotX === undefined ? {} : { dotX }), ...(dotGap === undefined ? {} : { dotGap }), ...(links.length ? { links } : {}) };
  });
}

/**
 * In a column: whether `line`'s first word would have fitted at the end of `prev` (its width guessed,
 * a little on the short side, from its share of the line's letters) — then `prev` ended there, it
 * did not wrap. In a narrow side column every short line ends near the column's right edge ("AWS
 * Certified Data Engineer" over its issuer), so being near the edge alone does not make it wrapped;
 * nor does a line of one word there (a heading, an email address over a phone number).
 */
function fitsAfter(prev, line, right) {
  const word = line.text.split(/\s/)[0];
  const width = ((line.right - line.x) * word.length) / Math.max(1, line.text.length);
  return prev.right + width * 0.8 < right;
}
/** In a column: a line that starts with a name and a colon ("PLATFORMS: Spark, …") is a field of its own. */
const LABELLED = /^\p{Lu}[^:.!?]{0,30}:\s/u;
/**
 * In a column: a line that is one email address, link or phone number is a contact of its own, not the end of the line above (a side
 * column lists them one under another). Each part is read once by index, its character classes apart from each other's (the first
 * took time squared in the '@' of one long word: \S+@\S+\.\S+ tried each of them); a phone number is not a range of years.
 */
const CONTACT_LINE = /^(?:[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+|(?:https?:\/\/|www\.)\S+|(?:[\w-]+\.)+[a-z]{2,}\/\S*|(?!\d{4}[\s-]+\d{4}$)\+?\d[\d\s().-]{6,})$/i;
/**
 * A bare site ("janedoe.com") ends in an address ending we know, in lower case: any word with a dot ("Node.js", "Vue.js", "B.Sc") is
 * not one, nor is "ASP.NET". (A site with a path is CONTACT_LINE's.)
 */
const BARE_SITE = /^(?:[\w-]+\.)+(?:com|net|org|io|dev|co|me|app|ai|edu|gov|info|biz|xyz|tech|site|online|blog|page|in|uk|us|ca|de|fr|au|nl|se|es|ch|eu|it|pl|br|jp|ru|cn|no|fi|dk|at|be|ie|nz|za|sg|pt|cz|kr|mx|pro|cloud|studio|design)$/;
/**
 * In a column: whether `line` is a contact of its own under `prev`. Only a short line is asked (a contact is, and a long one
 * has no business here); and not under a line that ends in a comma or a semicolon, where a list goes on ("AWS, Docker,"
 * over "Socket.io"). A paragraph whose last wrapped line is only an address is split at it all the same; its text is kept.
 */
const contactAfter = (prev, line) => line.text.length <= 200 && !/[,;]$/.test(prev.text) && (CONTACT_LINE.test(line.text) || BARE_SITE.test(line.text));
/**
 * In a column: a line set in another font than the line above (a bold label alone over its list, a bold degree over its school)
 * starts something new; a wrapped line keeps the font its paragraph began in. Not when that first line ends in another font than it
 * began in (`mixed`): a bold label with its list run in on the same line ("LANGUAGES: Python, …") has its wrapped lines in the list's
 * font. A first line that has an inline bold word in the middle (regular, bold, regular) ends in the font it began in: it is not
 * such a line, and a bold label alone under it is still a new line.
 */
const fontChanged = (prev, line) => Boolean(prev.font && line.font && prev.font !== line.font && !prev.mixed);

/**
 * Page `index`'s furniture, not the résumé's text: the running header the app prints atop every page
 * after the first ("Pat Lee · Page 2", ATS-7) and Design → Page numbers' footer ("Page 1 of 3",
 * R2-147) — the page's first or last line, and only with that page's own number.
 */
function isPageFurniture(line, index, first) {
  const n = index + 1;
  if (first && index > 0 && new RegExp(`^(?:.+ · )?Page ${n}$`).test(line.text)) return true;
  return !first && new RegExp(`^Page ${n} of \\d+$`).test(line.text);
}

/**
 * Page `index`'s items without its furniture (isPageFurniture): its last row when that is the page
 * number, then its first when that is the running header. Taken off the items, before the page is
 * split into columns (pdfPageBlocks), so neither is read into a column's text.
 */
function withoutPageFurniture(items, index) {
  let rows = rowsOf(items);
  const drop = new Set();
  const lineOf = (row) => pdfPageLines(row.items)[0];
  if (rows.length && isPageFurniture(lineOf(rows[rows.length - 1]), index, false)) {
    rows[rows.length - 1].items.forEach((it) => drop.add(it));
    rows = rows.slice(0, -1);
  }
  if (rows.length && isPageFurniture(lineOf(rows[0]), index, true)) rows[0].items.forEach((it) => drop.add(it));
  return drop.size ? items.filter((it) => !drop.has(it)) : items;
}

/**
 * Whether `line`, which starts "· " right under a list item, is a third-level list item — the app's
 * default Bullet style prints its levels '•', '–', '·' — and not a line of that item wrapped just before
 * a "·" the user typed as a separator ("Tools: React · Node · … · Terraform"), which the PDF's line
 * breaking allows (R5-IMP-01b). A '·' marker sits under a '–' item (where its text starts, or at a
 * sibling '·' marker's x; centred, on its middle), so a '·' starting a wrapped line of any other item is
 * a separator. Under a '–' item the two start at one x, and these tell them apart, in this order:
 * - the dot in a run of its own, a marker's gap (over 0.45 em) after it: pdf.js keeps a word space in
 *   the run, and parts a run only past 0.6 em — the app's gap after '·' at a body size up to ~10.5 pt;
 * - the line pitch: the app sets list items LIST_GAP (1.5 pt) apart, a wrapped line at the line's own
 *   pitch — `pitch.wrap` the last wrapped line's step in this list, `pitch.item` the last new item's;
 * - with neither seen, a line above that ended well short of the block's right edge did not wrap.
 * `open`: the list items open above it (pdfLinesOfPages), `dy` its step down from `prev`.
 */
function dotMarker(line, prev, open, dy, pitch, right) {
  const mid = (line.x + line.right) / 2;
  const under = open.some((o) => (o.glyph === '–' && Math.abs(line.x - o.textX) < 2)
    || (o.glyph === '·' && Math.abs(line.x - o.x) < 2)
    || ((o.glyph === '–' || o.glyph === '·') && Math.abs(mid - o.mid) < 1.5));
  if (!under) return false;
  if (line.dotGap !== undefined && line.dotGap > line.h * 0.45) return true;
  if (pitch.wrap !== undefined) return dy > pitch.wrap + 0.75;
  if (pitch.item !== undefined) return dy > pitch.item - 0.75;
  return prev.right < right - 2 * line.h;
}

/**
 * The lines of every page as the parser takes them: a line the PDF wrapped joined back to the one
 * it continues (a list item's next line starts under its text; a paragraph's line before it ran to
 * the right margin), a larger gap than a line's as a blank line, a page break as one too. A page in
 * two or more columns is read a column at a time (pdfPageBlocks), each to its own right margin, with a
 * blank line after each. A page's running header and page number (isPageFurniture) are left out. A line
 * that is one field alone at a block's right margin carries hint 'end' (a location under a date).
 */
export function pdfLinesOfPages(pages) {
  const out = [];
  // The list items open where the last page ended, when it ended in one block across the page: a
  // sub-point atop the next page nests under its item as it would on one page (IMP-REV-5).
  let carried = [];
  for (const [index, page] of pages.entries()) {
    const blocks = pdfPageBlocks(withoutPageFurniture(page, index));
    for (const [b, { items, column }] of blocks.entries()) {
      const lines = pdfPageLines(items);
      const right = lines.reduce((m, l) => Math.max(m, l.right), 0);
      const left = lines.reduce((m, l) => Math.min(m, l.x), Infinity);
      let prev = null;
      // The list items still open in this block, outermost first: each one's marker x, where its text
      // starts and its middle — for a list item's depth (R4-SW-I-01).
      let open = b === 0 && !column ? carried : [];
      // This list's line steps: a wrapped line's and a new item's, the last of each (dotMarker).
      let pitch = {};
      for (let line of lines) {
        if (prev) {
          const dy = prev.y - line.y;
          const near = dy <= Math.max(prev.h, line.h) * 1.9;
          const sameSize = Math.abs(prev.h - line.h) < 1;
          const listed = MARKER.test(prev.text.split(' ')[0]) || prev.listed;
          // A "·" leading a line under a '–' item is the next level's marker (the default Bullet style's
          // third, '•', '–', '·'): read as a list item's, so the item is not joined to its parent's text
          // ("B · C") nor split at its gap. A "·" a wrapped line starts with stays the user's separator,
          // joined to its item (dotMarker, R5-IMP-01b).
          if (near && listed && /^·\s/.test(line.text) && dotMarker(line, prev, open, dy, pitch, right)) {
            line = { ...line, text: `• ${line.text.slice(1).trim()}`, textX: line.dotX ?? line.textX, dot: true };
          }
          const plain = !line.text.includes('\t') && !prev.text.includes('\t') && !MARKER.test(line.text.split(' ')[0]);
          const continues = near && sameSize && plain && (
            (listed && Math.abs(line.x - prev.textX) < 2 && line.x > prev.x + 2)
            || (!listed && Math.abs(line.x - prev.x) < 2 && prev.right >= right - 60 && !/[.!?:]$/.test(prev.text)
              && !(column && (!/\s/.test(prev.text) || fitsAfter(prev, line, right) || LABELLED.test(line.text) || contactAfter(prev, line) || fontChanged(prev, line))))
          );
          if (listed && near && sameSize) {
            if (continues) pitch = { ...pitch, wrap: dy };
            else if (MARKER.test(line.text.split(' ')[0])) pitch = { ...pitch, item: dy };
          }
          if (continues) {
            const last = out[out.length - 1];
            // Joined at the end: each join rebuilt the string to read its last character (time squared in a paragraph of
            // 30 000 lines).
            const pieces = last.pieces || (last.pieces = [last.text]);
            pieces.push(pieces[pieces.length - 1].endsWith('-') && /^\p{Ll}/u.test(line.text) ? line.text : ` ${line.text}`);
            if (line.links) {
              // Added to the item's own list: a copy of the whole list for each joined line took time squared in the links. The list
              // is copied once, as the first line's list belongs to that line.
              if (!last.links || !ownedLinks.has(last.links)) { last.links = [...(last.links || [])]; ownedLinks.add(last.links); }
              for (const link of line.links) last.links.push(link);
            }
            // Where the item's last line ends: a justified item's first line runs to the edge, its last not.
            if (listed && open.length) open[open.length - 1].right = line.right;
            prev = { ...line, x: prev.x, textX: prev.textX, font: prev.font, mixed: prev.mixed, listed };
            continue;
          }
          if (!near) { out.push(dy <= Math.max(prev.h, line.h) * 3.2 ? { text: '', loose: true } : { text: '' }); open = []; pitch = {}; }
        }
        // A list item's depth: its marker right of an open item's (by more than 2 pt) and at or past
        // where that item's text starts is nested under it — the app prints a nested item's marker where
        // its parent's text starts — and its depth is how many are still open to its left. Markers at one
        // x are siblings, and so are centred items (Section Options → Alignment), whose x moves with their
        // length, not their level, and right-aligned ones (the editor's Align right): the line and the
        // item above both end at the block's right edge. A line of text at the list's left edge ends it. Before, every PDF list
        // item was level 0: an award's or a certificate's sub-point came in as an entry of its own.
        let depth = 0;
        const mid = (line.x + line.right) / 2;
        if (MARKER.test(line.text.split(' ')[0])) {
          while (open.length && open[open.length - 1].x >= line.x - 2) open.pop();
          const top = open[open.length - 1];
          // Right-aligned items end at the block's right edge, each (its last line) as the one above.
          const rightSet = top && Math.abs(line.right - right) <= 2 && Math.abs(top.right - right) <= 2;
          if (top && (line.x < top.textX - 2 || Math.abs(mid - top.mid) < 1.5 || rightSet)) open.pop();
          depth = open.length;
          open.push({ x: line.x, textX: line.textX, mid, right: line.right, glyph: line.dot ? '·' : line.text.split(' ')[0] });
        } else {
          // Text is a further paragraph of the open item whose text it starts under; left of that, it
          // closes the item (an entry's next title line, a paragraph at the margin).
          while (open.length && line.x < open[open.length - 1].textX - 2) open.pop();
        }
        // One field alone at the right margin, well right of the left edge: set at the end of its line
        // on purpose, as a location right-aligned under a date is (Title "Inline" and "Side by side",
        // Executive's jobs). Hinted, so the parser reads it as the entry's location (importText.js).
        const atEnd = !line.text.includes('\t') && Math.abs(line.right - right) <= 2 && line.x - left > (right - left) / 2;
        const links = line.links ? { links: line.links } : {};
        out.push({ text: line.text, ...(atEnd ? { hint: 'end' } : {}), ...(depth ? { depth } : {}), ...links });
        prev = { ...line, listed: false };
      }
      out.push({ text: '' });
      if (b === blocks.length - 1) carried = column ? [] : open;
    }
  }
  for (const line of out) if (line.pieces) { line.text = line.pieces.join(''); delete line.pieces; }
  return out;
}

/** pdf.js, as the preview loads it (the legacy build, its worker from the bundle). */
async function loadPdfjs() {
  const [lib, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}

const LABEL_LEAD = /[\s|•·]/;
const LABEL_TAIL = /[\s|•·,.;:!?]/;
/** `text` without the separators at its start and the separators and punctuation at its end (/^[\s|•·]+|[\s|•·,.;:!?]+$/g, which read a long run again from each of its characters). */
function trimEdges(text) {
  let from = 0;
  let to = text.length;
  while (from < to && LABEL_LEAD.test(text[from])) from += 1;
  while (to > from && LABEL_TAIL.test(text[to - 1])) to -= 1;
  return text.slice(from, to);
}

/**
 * A page's text items with its links' addresses: the text a Link annotation covers, when it is not
 * the address itself (a contact shown as its Display label, "My profile"), reads as "My profile
 * (https://…)" (linkText) — the text layer holds only the label, and the URL was lost (R4-IMP-10).
 * An item mostly inside the link's box is its text; one that runs well past it — a contact line set
 * as one run of text ("a | b | c", Design → Contact style Bar or Bullet), which pdf.js reads as one
 * item — gives it the letters its share of the width holds, to the nearest word's edge.
 */
function withLinks(items, links) {
  if (!links.length) return items;
  const out = items.map((it) => ({ ...it }));
  const whole = new Set();
  const inserts = new Map(); // item → [{ at, text }], put in once every link is read
  // An item's link list is copied once (it may be the caller's), then pushed to: a copy per link made a line of N links cost N².
  const ownedLinks = new Set();
  const edge = (str, i) => {
    for (let d = 0; d <= 8; d += 1) {
      for (const j of [i - d, i + d]) {
        if (j >= 0 && j <= str.length && (j === 0 || j === str.length || /\s/.test(str[j]) || /\s/.test(str[j - 1]))) return j;
      }
    }
    return Math.max(0, Math.min(str.length, i));
  };
  for (const { rect, url } of links) {
    const [x1, y1, x2, y2] = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
    const hits = [];
    for (const it of out) {
      if (whole.has(it) || !it.str.trim()) continue;
      // Its letters sit above its baseline, y.
      const cy = it.y + heightOf(it) * 0.3;
      if (cy < y1 - 1 || cy > y2 + 1) continue;
      const w = it.w || 0;
      const a = Math.max(x1 - 1, it.x);
      const b = Math.min(x2 + 1, it.x + w);
      if (!w ? it.x < x1 - 1 || it.x > x2 + 1 : b <= a) continue;
      if (!w || (b - a) / w >= 0.8) hits.push({ it, from: 0, to: it.str.length });
      else {
        const n = it.str.length;
        const from = edge(it.str, Math.round(((a - it.x) / w) * n));
        const to = edge(it.str, Math.round(((b - it.x) / w) * n));
        if (to > from) hits.push({ it, from, to });
      }
    }
    if (!hits.length) continue;
    hits.sort((p, q) => q.it.y - p.it.y || p.it.x - q.it.x);
    // A box snapped to a word's edge takes the punctuation after the word ("Tidewater,"): not the label's.
    const label = trimEdges(hits.map((h) => h.it.str.slice(h.from, h.to)).join(' ')).replace(/\s+/g, ' ');
    if (!label) continue;
    // An address set in pieces ("linkedin.com/in/" "pat") is still the address.
    if (linkText(label.replace(/\s+/g, ''), url) === label.replace(/\s+/g, '')) continue;
    const text = linkText(label, url);
    // Its label and address, for the rich text (R4-LO-05): on the item its text ends in.
    const kept = hits[hits.length - 1].it;
    const to = text === label ? url : text.slice(label.length + 2, -1);
    if (/^(?:https?:|mailto:|tel:)/i.test(to)) {
      if (!kept.links || !ownedLinks.has(kept.links)) { kept.links = [...(kept.links || [])]; ownedLinks.add(kept.links); }
      kept.links.push({ label, url: to });
    }
    if (text === label) continue;
    hits.forEach((h) => { if (h.from === 0 && h.to === h.it.str.length) whole.add(h.it); });
    const last = hits[hits.length - 1];
    // Never after the separator past its label: a box a little wider than its letters.
    let end = last.to;
    while (end > 0 && LABEL_TAIL.test(last.it.str[end - 1])) end -= 1;
    const list = inserts.get(last.it);
    if (list) list.push({ at: end, text: text.slice(label.length) });
    else inserts.set(last.it, [{ at: end, text: text.slice(label.length) }]);
  }
  for (const [it, list] of inserts) {
    // From the last place to the first, the string cut once at each: put in one at a time, N addresses in one item cost N².
    const parts = [];
    let rest = it.str.length;
    for (const { at, text } of list.sort((p, q) => q.at - p.at)) {
      parts.push(it.str.slice(at, rest), text);
      rest = at;
    }
    parts.push(it.str.slice(0, rest));
    it.str = parts.reverse().join('');
  }
  return out;
}

/** A PDF's text as lines (pdfLinesOfPages). `lib`: pdf.js, loaded here when not given (the tests give Node's). */
export async function pdfLines(bytes, lib) {
  const pdfjs = lib || await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 });
  try {
    // A PDF that needs a password to open: pdf.js's own words are "No password given".
    const doc = await task.promise.catch((e) => { throw e?.name === 'PasswordException' ? new Error(LOCKED) : e; });
    // A résumé is a few pages; a file whose page tree lists hundreds of thousands (a few MB can) would keep the tab reading for minutes.
    if (doc.numPages > MAX_PDF_PAGES) throw new Error(TOO_MANY_PAGES);
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      // A marked-content item (pdf.js's beginMarkedContent) has no str and no transform: not text.
      const items = content.items.filter((it) => typeof it.str === 'string' && it.transform).map((it) => ({
        str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]), font: it.fontName,
      }));
      const annotations = await Promise.resolve(page.getAnnotations?.()).catch(() => []);
      pages.push(withLinks(items, (annotations || []).filter((a) => a?.subtype === 'Link' && a.url && a.rect)));
    }
    // Pages, but not a letter of text on them: the pages are pictures, a scan or a photo.
    if (pages.length && !pages.some((p) => p.some((it) => it.str.trim()))) throw new Error(SCANNED);
    return pdfLinesOfPages(pages);
  } finally {
    await task.destroy();
  }
}

// ── Any of them ──────────────────────────────────────────────────────────────

/**
 * A text or Markdown file's text, in the encoding Windows saved it in: Notepad's "Unicode" is UTF-16
 * behind its byte-order mark; Word's "Save as Plain Text" is Windows-1252 by default, where • – — and
 * curly quotes are bytes UTF-8 cannot read (they became "�", and no date or list was found).
 */
function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // UTF-8 with a stray bad byte (a paste, a cut-off file) stays UTF-8, its one bad byte a "�": read as
    // Windows-1252, every "–" and "é" in it would turn to "â€“". A file with no UTF-8 letter at all is
    // Windows-1252.
    const utf8 = new TextDecoder('utf-8').decode(bytes);
    return /[\u0080-\ufffc\ufffe\uffff]/.test(utf8) ? utf8 : new TextDecoder('windows-1252').decode(bytes);
  }
}

/** A file's text as the parser's lines, by its kind. `bytes` its contents. */
export async function documentLines(name, bytes, { pdfjs } = {}) {
  if (/\.pdf$/i.test(name)) return pdfLines(bytes, pdfjs);
  // An older .doc is not a zip: docxLines says to save it as .docx (a .docx named .doc reads as one).
  if (/\.docx?$/i.test(name)) return docxLines(bytes);
  const text = decodeText(bytes).replace(/^﻿/, '');
  return /\.(md|markdown)$/i.test(name) ? markdownLines(text) : text;
}

/**
 * A résumé from a PDF, .docx, Markdown or text `file` (a File, or anything with a name and
 * arrayBuffer()). Throws, with a message to show, when the file holds no text to read.
 */
export async function resumeFromFile(file, options) {
  if (Number(file?.size) > MAX_IMPORT_BYTES) throw new Error(TOO_BIG);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const lines = await documentLines(file.name, bytes, options);
  const count = (Array.isArray(lines) ? lines.map((l) => l.text ?? l).join('') : lines).replace(/\s/g, '').length;
  if (!count) throw new Error(NO_TEXT);
  return resumeFromText(lines);
}
