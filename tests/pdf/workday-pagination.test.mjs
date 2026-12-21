import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, resume, experience, loadModule, render, read, renderDocx } from './harness.mjs';

before(setup);
after(teardown);

function job(index, count) {
  const points = Array.from({ length: count }, (_, k) => `<li>Delivered milestone J${index}M${k}X.</li>`);
  return { role: 'Analyst R' + index, company: 'Northwind C' + index, description: '<ul>' + points.join('') + '</ul>' };
}

it('application PDFs keep short jobs together across page boundaries and allow oversized jobs to flow', async () => {
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  for (const pageSize of ['LETTER', 'A4']) {
    const counts = [8, 7, 9, 10, 8, 9, 7, 85, 6];
    const cv = applicationCopy(resume({ settings: { pageSize }, sections: [experience(counts.map((n, i) => job(i, n)))] }));
    const pages = await read(await render(cv));
    const pageOf = (text) => {
      const hits = pages.flatMap((p, i) => p.text.includes(text) ? [i] : []);
      assert.equal(hits.length, 1, text);
      return hits[0];
    };
    assert.ok(pages.every(p => p.text.trim() && p.items.every(item => item.y > 0 && item.y < p.H)));
    assert.equal(pageOf('EXPERIENCE'), pageOf('Analyst R0'));
    counts.forEach((count, i) => {
      const start = pageOf('Analyst R' + i);
      assert.equal(pageOf('Northwind C' + i), start);
      for (let k = 0; k < count; k++) {
        const p = pageOf(`J${i}M${k}X`);
        if (count <= 10 || k === 0) assert.equal(p, start, `${pageSize} role ${i} point ${k}`);
        if (count > 10 && k === count - 1) assert.ok(p > start);
      }
    });
  }
});

it('Word keeps short application job paragraphs together and releases the last before the next job', async () => {
  const { applicationCopy } = await loadModule('/src/utils/applicationCopy.js');
  const cv = resume({ sections: [experience([job(0, 3), job(1, 85)])] });
  for (const copy of [cv, applicationCopy(cv)]) {
    const { paragraphs } = await renderDocx(copy);
    const keeps = (text) => /<w:keepNext\s*\/>/.test(paragraphs.find(p => p.text.includes(text)).xml);
    assert.equal(keeps('J0M0X'), copy !== cv);
    assert.equal(keeps('J0M1X'), copy !== cv);
    assert.equal(keeps('J0M2X'), false);
    assert.equal(keeps('J1M0X'), false);
  }
});
