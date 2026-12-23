const NAMED = 4;

/** On a card in the "Best match" order: how much of what the role asks for the résumé names, and which. Nothing when it names none. */
export function MatchNote({ match }) {
  if (!match?.hits) return null;
  const { hits, total, labels } = match;
  return (
    <span className="mt-1 block text-xs font-medium text-cv-good">
      Matches {hits} of {total}: {labels.slice(0, NAMED).join(', ')}{hits > NAMED ? ' …' : ''}
    </span>
  );
}
