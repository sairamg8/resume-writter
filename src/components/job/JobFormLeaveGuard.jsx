import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';

/**
 * Holds the browser's Back and every in-app link (a breadcrumb, the sidebar, the top bar, quick
 * search) while `shouldBlock()` says the form has changes, and asks `ask()` the form's question:
 * Discard goes on to where the user was going, Keep editing stays (R4-DUX-06). useBlocker needs the
 * app's data router (main.jsx, createHashRouter); JobForm renders this only inside one.
 */
export function LeaveGuard({ shouldBlock, asking, ask, onDiscard }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (
    currentLocation.pathname !== nextLocation.pathname && shouldBlock()
  ));
  const latest = useRef(blocker);
  useEffect(() => { latest.current = blocker; });
  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined;
    // The question is already up (Cancel's, or the back arrow's): that answer decides, so this way out
    // is dropped. A second question queued behind it outlived the form: after Discard it showed on
    // the page the form went to, where answering did nothing (R4-DUX-06 review).
    if (asking()) { latest.current.reset?.(); return undefined; }
    let live = true;
    Promise.resolve(ask()).then((discard) => {
      if (!live) return;
      if (discard) { onDiscard(); latest.current.proceed?.(); } else latest.current.reset?.();
    });
    return () => { live = false; };
    // One question per blocked navigation: the blocker's state, not each render's callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);
  return null;
}
