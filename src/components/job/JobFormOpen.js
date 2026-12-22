import { useContext } from 'react';
import { UNSAFE_DataRouterContext, useLocation, useNavigate } from 'react-router-dom';

const FORM = '/jobs/new';

/**
 * `useOpenJobForm()` → a function that opens the Add job form: the top bar's button and its `c` key, the
 * tracker's button and its empty Board's. On the form already it does nothing: a second entry for the form
 * left a blank one behind the job just saved, and Back landed on it. Where the user is, is the router's own
 * address, not the one drawn: the form is drawn in a transition, so a double click's second press still
 * sees the page before it. Opened from the tracker, the form's entry says so: its Cancel then steps back.
 */
export function useOpenJobForm() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // The app's router is a data router; a test's plain one has only the address drawn.
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  return () => {
    const at = router ? (router.state.navigation.location ?? router.state.location).pathname : pathname;
    if (at !== FORM) navigate(FORM, at === '/jobs' ? { state: { fromTracker: true } } : undefined);
  };
}
