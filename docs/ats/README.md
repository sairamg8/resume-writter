# Résumé export audit for Workday and other career portals

## ATS Professional

For Workday or another portal, open **Export → ATS Professional** in the résumé editor. Choose the file type the employer accepts. PDF and Word create a separate application copy. Text is for pasting into a form. The copy retains the paper size, visible entries and hidden fields. Sections keep their order, except that Education or Skills moves up when neither follows the jobs. Web addresses print in full, a school prints with its place, and a simple international phone number prints without separators. It uses standard headings for recognized sections, repeats each employer and omits photos. If you chose year-only display, the copy includes the months stored in the editor. Missing months stay missing.

To customize the look, choose **Design → Template → Professional → ATS Professional**. This editable design uses the Classic renderer. Selecting it adjusts the section layouts. Regular exports reflect your later edits, including any photo. The dedicated application downloads always apply the single-column settings without changing your design.

The CI checks in [ats-professional.test.mjs](../../tests/pdf/ats-professional.test.mjs) exercise the actual export transforms, original dates, employer associations and hidden fields. The [audit](../../tools/ats-audit.mjs) accepts `--professional` to measure the application copies. Without the flag it measures the regular layouts. A clean application copy does not imply the original multi-column layout or a third-party portal will produce the same result.

### Workday format (beta)

Use it for Workday and SmartRecruiters: in the [live trials](live-portal-results.md) it was the only layout that kept all six jobs whole on both. In **Export → ATS Professional**, **Workday format (beta)** is ticked by default, for PDF, Word and Text. Untick it for the standard application copy, without the labels. Every résumé download is named `Firstname_Lastname_Designation_resume`. Neither option uploads a file or edits the saved résumé.

- Both application PDF variants try to keep a short job on one page. Long descriptions can continue onto another page. Word requests that short description paragraphs stay together. Its final pagination depends on the reader.
- Both copies print the summary under the heading Summary, and the PDF has no page header. When the last job ends in a list such as `Tech: React, Node.js`, the skills below it get the heading Technical Skills.
- The beta uses the headings Work Experience, Education and Skills. Each job starts with its labelled employer, then its labelled job title. An unusual prefix stays in the title. Enter degree and field of study separately if applicable. The exporter does not infer a missing major from a degree name.
- The beta changes straight double quotes in job descriptions to curly quotes. Check quotes in measurements and code samples.
- Both copies remove common separators from a simple international phone number beginning with `+`. A masked number, extension or optional trunk prefix needs review. The app cannot recover missing digits.
- Links in the PDF print as text alone, because Workday pasted their targets into a job. Word keeps its links. Word bullets are typed, because Workday read list bullets as `1.`.
- Check the country code, phone, job descriptions and all education and skills selections after autofill. Use the Text download for manual corrections. If a form rejects punctuation, edit that field before submitting.

The [pagination checks](../../tests/pdf/workday-pagination.test.mjs) inspect PDF pages and Word paragraph settings. The [Workday copy checks](../../tests/pdf/workday-copy.test.mjs) use fictional data, independent PDF text extraction and the app's readers. The [portal rule checks](../../tests/pdf/application-copy-portals.test.mjs) hold each layout rule a live trial proved. None of them can predict how one employer configures its form.

## Original baseline before Phase 3

**Recommendation** — Use Classic with stacked entries, a separate employer on every role, one contact per line and month-level dates. In this audit that combination preserved all checked fields in PDF, Word and ATS text across a one-page résumé, a three-page résumé and an international example. The existing Classic defaults also passed those three examples. No template or saved résumé has been changed.

**Scope** — CPWT-CV at `975dc51`. All records were fictional. This measures how reliably the files carry information and how CPWT-CV reads them back. No employer system received a file for this baseline. Later [live trials](live-portal-results.md) cover Workday, SmartRecruiters, Lever, Ashby and Greenhouse.

## Settings to use today

| Editor control | Choice | Reason |
|---|---|---|
| Design → Template | Classic, single column | Keeps the section order clear in three Poppler extraction modes. |
| Personal Info → Contact Details | Layout **Single**, Style **Bar** | Places each value on a separate line without icons. With Bar and Justify, the PDF importer lost the city in this example (fixed since). Application copies now use one line, see the [live trials](live-portal-results.md). |
| Experience → Section Options | Order **Role / Co.**, Title **Stacked**, Show dates and Show location on | Gives each job a separate role, employer, date range and place. |
| Group roles by company | Off | Repeat the employer for promotions. A grouped job lost its employer association in one reader. |
| Education | Stacked, with institution, degree, field of study and dates | Prevents the fields sharing one comma-separated line. |
| Design → Dates | Month and year, e.g. **Apr 2023** (`MMM YYYY`) | Preserves the difference between a March end and an April start in the same year. Use Present for an ongoing role. |
| Skills and certifications | One column, ordinary text with standard section titles | Keeps category names and values together. |

Use the file type requested by the employer. Where both are accepted, the Classic DOCX and text-based PDF are both candidates for a Workday trial. Keep the ATS text export for fields that accept pasted text. Review the autofilled form before submitting.

## What the files actually preserved

The [39-case evidence file](baseline-975dc51.json) covers all 19 base templates, eight built-in design presets, two additional Sidebar modes and ten Classic variants. Each case generated one PDF, one DOCX and one ATS text export. The cases reuse the same base data to isolate layout changes. These fractions describe those specific cases, not an estimated success rate on applications.

| Check | Cases with no flagged differences | What it measures |
|---|---:|---|
| Raw text checks | 39/39 | Expected strings including displayed ranges and credential IDs in the Word body and three PDF text extractions. Text can survive while going into the wrong field. |
| Poppler field checks | 35/39 | The repository's proximity and heading rules on default, raw and layout PDF text. |
| PDF reimport | 31/39 | PDF.js lines interpreted by the app's importer and compared with the original records. |
| DOCX reimport | 32/39 | The app reads Word XML, then compares the same fields. |
| ATS text reimport | 38/39 | The same comparison on the exported plain text. |
| All five checks together | 28/39 | No recorded difference in any row above. |

The year-only case deliberately removes month information. It counts as a mismatch in all three reimports. The default Classic export scored 91/100 in the editor and had no field differences. Executive scored 94/100 and lost structured education fields. The [editor score](../../src/utils/atsChecker.js) awards points for writing and layout as well as completeness. It cannot certify autofill accuracy.

### Findings in priority order

| Priority | Layout or control | Observed result | First change to evaluate |
|---|---|---|---|
| P0 | Sidebar, Mixed | The PDF importer returned six jobs instead of three, no schools instead of two, and an empty skill list. Poppler layout missed two of four headings. | Offer the existing single-column mode for application copies. It passed this fixture. |
| P0 | Sidebar, two columns | Poppler reading order failed to associate all three job titles with employers and years. PDF reimport dropped both fields of study. The editor preview marked every job field separate. | Include a second reading-order check and flag conflicting results. |
| P0 | Timeline and Grove | DOCX reimport joined all three employers to their job titles. Every employer field was empty. The PDF reimport succeeded. | Use stacked job lines for the application copy. Check the [Word field gap](../../src/utils/wordExportBuilders.js) independently from PDF layout. |
| P0 | Year-only display | Five employment dates, four education dates and two certificate dates lost their months by design. The preview still marked all three job dates separate. | Warn about the loss of precision before export. Compare both endpoints and current status. Never invent a missing month. |
| P0 | Classic grouped roles | Poppler layout could not match the second role to its employer and year. The app's own importers reconstructed it. | Repeat employers in the application copy, as ATS text already does. |
| P1 | Executive and Crimson | Both PDF and DOCX returned each school, degree and major together in the institution field, leaving degree and major blank. | Stack school and degree. Review [education parsing](../../src/utils/importText.js) for comma-separated fields. |
| P1 | Compact and Inkwell | DOCX returned the headline as part of the name. Both PDFs misread certificate fields. Compact also lost four of eight skill associations in Poppler reading order. | Stack name and headline. Avoid two-cell grids for application copies. |
| P1 | Classic with Bar and Justify | PDF reimport missed the personal location. The Word and text versions retained it. | Keep contacts on separate lines. |

The DOCX body contained tables in Modern, Midnight, Sidebar, Sidebar Mixed, Compact and Inkwell. That is a structural risk even though several of these passed reimport. No audited Word body contained drawings. All example files were under 28 KB. This says little about larger résumés with photos or embedded fonts.

## Workday verification plan

Workday is first because incorrect role, employer and date associations require manual correction. [UVA's Workday applicant guide](https://hr.virginia.edu/sites/default/files/TALENT%20COE/Workday/REC-Applicant%20Process%20External.pdf#page=6) describes autofill and the need to review imported data. [The University of Washington](https://www.washington.edu/jobs/before-applying/how-to-apply/) also describes partial work and education autofill.

1. Use an authorized test tenant or an approved application draft. Upload only with consent, since a portal can retain a file before submission. Never submit an application as part of this audit.
2. Start from a clean profile for each format. Record whether a value came from an existing profile or from the upload. Compare the same person's PDF and DOCX under the same employer configuration where allowed.
3. Check contact values, then the count and order of jobs. For every role compare employer, title, location, start month, end month or current flag, and the correct description. Check both schools, degrees, majors, dates and the eight technical skills. Check credentials where the form exposes them.
4. Record each offered field as correct, missing, wrong or assigned to a different record. Separate fields absent from the form, manually required or already populated. Keep personal details out of evidence.
5. Report the correct count over eligible fields, plus the number of complete job and school records and manual edits. Require zero mismatches on eligible fields before calling that specific format and employer combination a full match. Repeat at a second employer before broadening the recommendation.

| Next portal | What to verify when access is available |
|---|---|
| [Greenhouse](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse) | Single-column PDF and table-free DOCX, contacts in the document body, file below the documented 2.5 MB parsing limit. |
| [Lever](https://help.lever.co/s/article/Understanding-Resume-Parsing) | Selectable text, name, organization, work history and contact fields. Record whether email parsing is enabled. |
| [iCIMS](https://community.icims.com/s/article/Candidate-Guide-to-the-iCIMS-Talent-Platform) | Upload before manual profile entry. Distinguish prefilled account data from uploaded fields. |
| [SAP SuccessFactors](https://help.sap.com/docs/SAP_SUCCESSFACTORS_RECRUITING/8477193265ea4172a1dda118505ca631/282b8727ec494684b2ef8e26a75788b6.html) | Check the employer's field mapping and enabled language before attributing a missing field to formatting. |
| [Oracle Taleo](https://docs.oracle.com/en/cloud/saas/taleo-enterprise/20a/otrec/using-recruiting.pdf#page=168) | Record allowed file types and size for the employer. Compare work history and education, including pasted text where offered. |
| [SmartRecruiters](https://developers.smartrecruiters.com/reference/candidatesresumeparse) | Separate unreadable files from incomplete records, then compare the returned fields. |
| [Ashby](https://developers.ashbyhq.com/reference/candidateresumeupdatewebhook) | Confirm the file attached and evaluate only fields visible in an approved test environment. Attachment alone gives no evidence of field accuracy. |

## Reproducing the audit

From the repository root with project dependencies installed and Poppler on PATH, run the [diagnostic](../../tools/ats-audit.mjs) in an environment that permits a loopback font server. The baseline used Node 26.15.1 and Poppler 26.08.0.

```sh
node tools/ats-audit.mjs > /tmp/flowcv-ats-audit.json
```

Each JSON entry records page count, file sizes, Word structures, the preview's job labels and five lists of differences. Empty lists mean that reader found no problem under its rules. Compare those lists between runs. Compressed file sizes can vary. The diagnostic emits findings even when a case has differences and exits with an error if it cannot run.

- The comparison checks six personal fields, three ordered jobs including descriptions, two ordered schools, one credential, record counts and the skill list. It normalizes case, whitespace, phone punctuation, equivalent month formats and profile URL schemes. It compares skills without regard to order and treats descriptions as text.
- The extended cases include a three-page job history, a name with an accent and curly apostrophe, an Indian phone number and location, a company with a comma, promotions, numeric dates and year-only dates.
- [The preview](../../src/utils/parserText.js) examines PDF text runs. Its date check accepts a matching year from either endpoint. [The Poppler field checker](../../tests/pdf/ats-fields.mjs) looks for nearby titles, employers and start years. Neither verifies both months. The structured comparison covers those gaps, but all three imports share the app's [text interpreter](../../src/utils/importText.js).
- The raw check searches for expected values anywhere in the text. It cannot prove that repeated values were preserved separately. The fixture covers English section headings and selected configurations. It does not cover every custom font, profile, language, employer or parser.

## Consolidation record

The five clean, detached worktrees under `flowcv-wt` were removed with Git after checking for staged, modified, untracked and ignored files. Each tip was already an ancestor of `975dc51`. No source merge was needed. The main source tree, tests and shared stash were unchanged. No active code references the old folder.

| Former checkout | Recoverable commit |
|---|---|
| drawers | `6c643d0c` |
| kitA and kitB | `585f4119` |
| qa | `73e22222` |
| shell | `ea8aed31` |
