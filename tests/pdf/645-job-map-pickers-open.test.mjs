// The Job Map's Languages and Skills buttons did nothing: the popover hands its trigger the click, the ref and the
// aria state, and FilterTrigger dropped them, so neither picker could be opened and no language or skill outside
// the popular chips could be filtered by. They open their picker now, and ticking an entry filters.
// Run: node --test tests/pdf/645-job-map-pickers-open.test.mjs
import { before, after, it } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown } from './harness.mjs';
import { fakeIo, openPage, role } from './645-job-map-helpers.mjs';

before(setup);
after(teardown);

it('Languages and Skills open their picker, and a ticked entry filters the list', async () => {
  const page = await openPage(fakeIo({ US: [role('Python Developer'), role('Kubernetes Engineer')] }));
  try {
    for (const [button, title, entry, left] of [['Languages', 'Languages (code & spoken)', 'Python', 'Python Developer'], ['Skills', 'Skills & technologies', 'Kubernetes', 'Kubernetes Engineer']]) {
      const trigger = page.button(button);
      assert.equal(trigger.getAttribute('aria-expanded'), 'false', `${button} says it opens something`);
      await page.fire(trigger, 'onClick');
      const panel = page.all().find((el) => el.getAttribute('role') === 'dialog' && el.getAttribute('aria-label') === title);
      assert.ok(panel, `${button} opens its picker`);
      const option = page.all().find((el) => el.getAttribute('role') === 'option' && panel.contains(el) && el.textContent.startsWith(entry));
      await page.fire(option, 'onClick');
      assert.deepEqual(page.cards(), [left]);
      await page.click('Clear all');
      assert.equal(page.cards().length, 2);
      await page.fire(page.button(button), 'onClick'); // closes it again
    }
  } finally {
    await page.close();
  }
});
