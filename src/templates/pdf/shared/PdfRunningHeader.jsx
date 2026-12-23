import { Text } from './PdfText';
import { breakHugeText } from './splitHugeBlock';
import { pageMargins } from '@/constants/pageMargins';
import { RUNNING_HEADER_PT, runningHeaderText, runningHeaderTop } from '@/constants/runningHeader';
import { textShades } from './pdfColors';

/**
 * "Name · Page 2" in the top margin of every page after the first (ATS-7, constants/runningHeader.js).
 * A template puts it FIRST among its page's children: `pdftotext -raw` writes words in drawing order,
 * and only a line drawn before the page's text takes the form feed off a heading that opens the page.
 * `insetPt`: a band the template carries along the paper's top edge (the Banner's strip), kept clear.
 * `left`: where the line's box starts (the Sidebar's main column); the right margin ends it — it is
 * set flush right, so a short name never reaches past the page's own text. `right`: where it ends
 * instead, with the Sidebar's column on the right (Design → Layout → Details Right). A line of more than
 * 12 000 characters (a name that long, repeated on every page) is cut into lines (breakHugeText): its
 * text comes from a render prop, which Text's own cut does not see.
 */
export function PdfRunningHeader({ personal, settings, insetPt = 0, left, right }) {
  const { v, h } = pageMargins(settings);
  const top = runningHeaderTop(v, insetPt);
  // An application copy has none: a portal read the line into the job that crosses the page.
  if (top == null || settings.plainText) return null;
  return (
    <Text
      fixed
      style={{
        position: 'absolute', top, left: left ?? `${h}mm`, right: right ?? `${h}mm`,
        fontSize: RUNNING_HEADER_PT, lineHeight: 1.2, textAlign: 'right',
        color: textShades(settings.textColor || '#111111').meta,
      }}
      render={({ pageNumber }) => (pageNumber > 1 ? breakHugeText(runningHeaderText(personal?.name, pageNumber)) : '')}
    />
  );
}
