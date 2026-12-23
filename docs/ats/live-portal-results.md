# What live career portals read from the application copies

Trials of 2026-12-22 and 2026-12-23. Every rule in [applicationCopy.js](../../src/utils/applicationCopy.js) comes from a result on this page. No application was submitted from these trials.

## How each portal was read

| Portal | Where | What was compared | Person |
|---|---|---|---|
| Workday | Its own careers site, **Autofill with Resume** | The parsed record the page receives, then the filled My Experience form | A real résumé with six jobs, with its owner's consent. Its content is not stored here. |
| SmartRecruiters | Its own board, Easy Apply upload | The parsed record the page receives | Fictional |
| Lever | The demo board's apply form | The parsed record and the filled fields | Fictional |
| Ashby | Its own board's apply form | The filled fields | Fictional |
| Greenhouse | Its own board's apply form | The file attaches. The form fills nothing from it. | Fictional |

A record counts as right only when title, employer, city, both months and the whole description sit in the same job.

## What went wrong, and the layout that fixed it

| Seen on | File | Result | Rule in the copy |
|---|---|---|---|
| Workday | Title line first, no labels | A title that starts with an acronym gave its employer field the acronym, and the employer was lost | Employer line first, both lines labelled (`Employer:`, `Job Title:`) |
| Workday | Employer first, no labels | One of six employers blank | The labels stay |
| Workday | Title line first, labelled | Employers right, two with the city glued on | Employer line first |
| SmartRecruiters | No labels, either line first | 3 to 5 of 6 titles whole. A prefix such as `SPX -` was cut. | The labels stay |
| SmartRecruiters | School on one line, city at the end of the degree line | The city became the school, or the school was blank | `School, City, ST` on one line |
| SmartRecruiters | `Major:` label on the field of study | The label stayed in the value, and one major lost a word | No labels in Education |
| Lever | Two bare addresses on two lines | LinkedIn and GitHub joined into one address | Whole `https://` addresses |
| SmartRecruiters | Each contact on a line of its own | The personal city was missing, also with a ZIP code, a street or a country | Contacts along one line with bars |
| Workday | PDF with link targets | The page's `mailto:`, `tel:` and web targets were pasted into its last job, whose last line was lost | The PDF prints addresses as text alone |
| Workday | Word file with list bullets | Every bullet read as `1.` | Bullets typed as text |
| Workday | `Tech: a, b, c` as the last line of the last job | The line was dropped | That line prints as a list item |
| Workday | Certifications directly under the jobs | The heading and both certificates became part of the last job | Education or Skills follows the jobs |
| Workday | A summary under the contacts without a heading | It became one more job, titled with the headline, and the phone and email stayed empty | The heading `Summary` |
| Workday | `Tech: a, b, c` ending the last job, right above the heading `Skills` | One of six texts: all skills and certificates became part of that job | The heading `Technical Skills` in this case |
| Workday | The same place, `Key Skills` or `Professional Skills` | One of six texts lost the `Tech:` line | `Technical Skills` kept all six texts whole |
| SmartRecruiters | `Name · Page 2` at the top of a page | The line was pasted into the job that crosses the page | No page header in the PDF. Word keeps it: its header was not read. |
| Workday | `Location:` and other labels on contact lines | The label became the city | No labels on contact lines |

Workday kept `•`, `◦`, `▪`, `○` and `■` when typed. Its `1.` came from the list numbering the Word library writes, not from the glyph.

## Result with the current code

| Portal | PDF | Word |
|---|---|---|
| Workday, Workday format | 6 of 6 jobs whole, contact fields, city, school, degree, major and summary right | The same |
| SmartRecruiters, Workday format | 6 of 6 jobs whole, both schools with their places, contact fields and city right | The same |
| SmartRecruiters, standard copy | 5 of 6 titles whole, the `SPX -` prefix went to the employer | Not tried |
| Lever, Workday format | Name, email, phone, place, current employer and three separate addresses right | The same |
| Ashby, Workday format | Name, email, LinkedIn and place right | Not tried |

The last trials of 2026-12-23 compared every word of each job, not only its length. They used one real history in five wordings written for five openings.

| Portal | Files | Result |
|---|---|---|
| Workday, Workday format | Five PDFs, two Word files | 6 of 6 jobs exact in each, with phone, email and city |
| SmartRecruiters, Workday format | One PDF, one Word file | 6 of 6 jobs exact in both, with phone, email and city |

## Limits no layout changed

- Workday reads by the words too. One title with an unusual prefix lost its bullets when a certain bullet came first, and read whole when another did. One project line directly under a job title was dropped, as text and as a bullet, and kept when it began with `Project:`.
- Workday returned the summary for three of the five wordings and nothing for the other two. Its form has no summary field.
- SmartRecruiters files certificates under Education when the résumé has no Education section. Remove them there by hand.
- SmartRecruiters filled the place of a job from `Portland, OR`, but not from a city and country without a state. The box is optional.
- Workday returned no certificates and no website addresses for any file, and picked skills from its own list.
- Workday's Degree and Field of Study are lists each employer defines. A degree missing from the list stays empty.
- Lever read the GitHub address but left its GitHub and website boxes empty.
- SmartRecruiters puts degree and field of study together in Major for every wording tried, and returns no web address.
- Greenhouse attaches the file and fills nothing from it on the board tested.

Check those fields by hand before submitting.
