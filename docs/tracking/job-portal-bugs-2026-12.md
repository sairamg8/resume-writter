# Job portal bugs, December 2026 (`JP-`)

> The hunt of 2026-12-22 and 23 through the Job Tracker (`#/jobs`), the Job Map (`#/job-map`) and its crawler
> (`tools/job-map/`), base `bc51b3a4`, branch `feat/job-portal`. How the pages work:
> [07-job-tracker.md](../knowledge/07-job-tracker.md), [the crawler](../../tools/job-map/README.md).
> **Found 73 · ✅ 73 · open 0.** The master count is in [bug-status.md](bug-status.md).

- A row is ✅ once its commit is on `master`, which deploys the site (`git merge-base --is-ancestor <commit> origin/master`).
- Each fix has a test that fails without it. In the Tests column `pdf/660` is `tests/pdf/660-*.test.mjs`, a name that ends
  in `.spec.mjs` is in `tests/playwright/`, and any other is `tests/unit/<name>.unit.mjs`. What was wrong before a fix is in
  its commit message: `git show <commit>`.
- `failfirst` in `ci.yml` undoes `src/`, never `tools/`. A crawler fix is proved on a throwaway branch where it undoes both.

## Job Tracker

| ID | Fix | Commit | Tests |
|---|---|---|---|
| JP-01 ✅ | A job's follow-up date shows on its Board card and in a List column | `033a9c33` | pdf/103, pdf/660 |
| JP-02 ✅ | Add job and the c key do nothing while the Add job form is already open | `cc50d8d3` | pdf/661 |
| JP-03 ✅ | The status chips count what the search keeps, and a List with no match offers Clear filters | `f3664409` | pdf/662 |
| JP-04 ✅ | Cancel on Add job steps back to the tracker, and Back no longer opens the form again | `34361f57` | pdf/663 |
| JP-05 ✅ | A long salary is cut in the List instead of stretching its column | `67c2fb9b` | pdf/190, pdf/664 |
| JP-06 ✅ | A salary with letters touching the number sorts by the whole number | `d7917ed3` | job-salary |
| JP-07 ✅ | Pay by the hour, day, week or month sorts as a year of it | `faa3d899` | job-salary |
| JP-08 ✅ | A job added already rejected, with its applied date, counts in the response rate | `55bd2c22` | job-query |
| JP-09 ✅ | The Overview's deadline words change at midnight on a page left open | `a80e84c2` | pdf/670 |
| JP-10 ✅ | Back keeps what was typed into an open value or task on the job page | `21d33b8d` | pdf/671 |
| JP-11 ✅ | The Deadline box saves a whole day once, not every digit of its year | `7c67c719` | pdf/675 |
| JP-12 ✅ | An interview's day is saved the way the job's own days are | `81803f32` | job-interviews |
| JP-13 ✅ | A job another tab has just deleted is no longer reported as saved | `5862087a` | pdf/331 |
| JP-14 ✅ | A job whose history lags its status keeps that step when it moves on | `91bf42ab` | job-edits |
| JP-15 ✅ | A date typed with a two-digit year is stored in this century | `de6a53c2` | job-days |
| JP-16 ✅ | An imported job keeps the dates its file writes as text | `50c79431` | job-import |
| JP-17 ✅ | The import says when the file has another version of a job that it did not take | `dc81668a` | job-import, job-store-edits |
| JP-18 ✅ | A task or interview another tab has just saved is not replaced by an edit here | `75de4904` | pdf/672 |
| JP-19 ✅ | A late follow-up is named on its card | `7f5082ec` | pdf/660 |
| JP-20 ✅ | The step a job's history lacked is dated by its last save, not by the move | `f4ff01f2` | job-edits |
| JP-21 ✅ | Adding, ticking or deleting a task keeps the one another tab has just saved | `e722f6d8` | pdf/676 |
| JP-22 ✅ | Half a typed date no longer erases or replaces the one saved | `276bdd54` | pdf/675, job-days |
| JP-23 ✅ | A yearly salary is not multiplied by a week or month named later in its text | `da9a2f79` | job-salary |
| JP-24 ✅ | Half a day typed in the job form no longer clears or replaces the saved date | `5c720284` | pdf/677 |
| JP-25 ✅ | An interview typed and left with Back is saved, and one deleted in another tab stays deleted | `e89554d5` | pdf/672, job-interviews |
| JP-26 ✅ | An imported interview written as one timestamp shows its time, on the user's own day | `fe837fd9` | job-interviews |
| JP-27 ✅ | An interview is over a minute after its time with the tracker left open, not at midnight | `8370f737` | pdf/678, pdf/523 |
| JP-28 ✅ | The List's delete button is back inside a laptop's window | `6bd38801` | pdf/660 |
| JP-29 ✅ | Ticking a task another tab has just ticked leaves it ticked | `f488606b` | pdf/676 |
| JP-30 ✅ | An imported time written as a day or in seconds is no longer the evening before, or 1970 | `480c904c` | job-days |
| JP-31 ✅ | Importing an old backup does not call a job different for the empty fields it lacks | `4cdc496f` | job-import |
| JP-32 ✅ | The Add button for a stage of one's own stays inside the job form's section | `20c93366` | pdf/103 |
| JP-33 ✅ | The List shows a job's delete button and follow-up date on a laptop, and a phone's Status column stays free | `89ceae12`, `3754eaef` | pdf/681, job-pages-fit.spec.mjs |

## Job Map page

| ID | Fix | Commit | Tests |
|---|---|---|---|
| JP-34 ✅ | The Languages and Skills buttons open their pickers | `7e68805b` | pdf/645 |
| JP-35 ✅ | A language or skill filter lists exactly the roles that have it | `c71f8649` | job-map-terms |
| JP-36 ✅ | A role is tagged by its own words, not by its employer's name or web address | `c73446bd` | job-map-role-words |
| JP-37 ✅ | The list shows only the picked country's roles, with a loading state and Retry | `7ad4f73b` | pdf/646 |
| JP-38 ✅ | A failed first load says so in plain words with a Retry, and so does a wrong file | `93f60a07` | pdf/647 |
| JP-39 ✅ | "Match: Any / All" shows only when there are two languages or two skills to match | `344b4b5b` | pdf/648 |
| JP-40 ✅ | The country, the filters and the search survive Back and a reload | `9a9ebb22` | pdf/649 |
| JP-41 ✅ | Save says when the role could not be stored, Undo keeps a changed job, a double click stays | `de366c58` | pdf/650 |
| JP-42 ✅ | The best match reads what the résumé prints: no hidden part, any list of skills, English at any level | `b5865731` | job-map-match |
| JP-43 ✅ | No "Could not load" for a country picked while newer data is being read | `461cc82a` | pdf/646 |
| JP-44 ✅ | A role from a job board is saved as one for a company with a site of its own too | `cdc91a98` | job-map-track |
| JP-73 ✅ | The filters show their whole value on a tablet | `bb2e4465` | pdf/652 |

## Job Map crawler and upload (`tools/job-map/`)

| ID | Fix | Commit | Tests |
|---|---|---|---|
| JP-45 ✅ | An upload never shows a role under another employer's name | `51b88d19` | pdf/640, job-map-refresh, job-map-scripts, job-map-upload |
| JP-46 ✅ | A job feed that shrinks no longer blocks every later upload | `1aa305c7` | job-map-guards |
| JP-47 ✅ | Put each role in the country its location names | `a89a710d` | job-map-places |
| JP-48 ✅ | Read every SmartRecruiters posting with the country the board states | `23e1748e` | job-map-readers |
| JP-49 ✅ | Keep an Ashby job's other places and country, and drop unlisted postings | `92a606ec` | job-map-readers |
| JP-50 ✅ | Read a Lever job's requirements, all its places and its country | `ba8da73c` | job-map-readers |
| JP-51 ✅ | An Arbeitnow role is listed in the country its place names | `b136c06b` | job-map-aggregators |
| JP-52 ✅ | The feed roles already stored get their real country, function and level | `3a01c532` | job-map-aggregators, job-map-build |
| JP-53 ✅ | A job board's roles go to the company the board names | `ab5d3f61` | job-map-build, job-map-employers |
| JP-54 ✅ | Discovery files a guessed board under the company it names | `4ddb751b` | job-map-build, job-map-employers |
| JP-55 ✅ | A feed's role is listed with its company whatever the spelling | `b8165b74` | job-map-build |
| JP-56 ✅ | The country a job board states for a role is the one it is listed in | `2285a002` | job-map-build |
| JP-57 ✅ | A job API that is down keeps its roles for 45 days, not for ever | `a2436f63` | job-map-aggregators, job-map-build |
| JP-58 ✅ | Read the real place of Greenhouse and Workday jobs that name none | `2a3a9807` | job-map-readers |
| JP-59 ✅ | Know the small German, Swiss, French and Dutch towns of the job feeds | `4f374e53` | job-map-places |
| JP-60 ✅ | File recruiters, finance roles and AI-flavoured jobs under their own function | `dc8174e2` | job-map-classify |
| JP-61 ✅ | Read a role's level from the whole title, with directors as their own level | `b42d2e02` | job-map-classify |
| JP-62 ✅ | Judge a role by its own words, not by its employer's name or web address | `dbdd90c4` | job-map-classify |
| JP-63 ✅ | A job feed that ends does not block the weekly upload | `27680501` | pdf/640, job-map-build, job-map-refresh |
| JP-64 ✅ | The roles a feed gives now are taken even when it gives fewer than are stored | `3b0a3e84` | job-map-discovery |
| JP-65 ✅ | A feed's date still to come is no posting date | `1cc2802e` | job-map-aggregators |
| JP-66 ✅ | A company is listed once and keeps its own board | `611642ea` | job-map-build, job-map-employers, job-map-readers |
| JP-67 ✅ | Sellers, product managers and technical staff are filed under their own job | `5c2e8ba4` | job-map-classify |
| JP-68 ✅ | A staff rank counts in every kind of job | `47ef5ff0` | job-map-classify |
| JP-69 ✅ | British and Italian towns, Brazilian states and Valencia, CA find their country | `6ff48948` | job-map-places |
| JP-70 ✅ | A company only a job feed names is listed while it has a role there | `f301cfa5` | job-map-build, job-map-scripts |

## Boards and the app

| ID | Fix | Commit | Tests |
|---|---|---|---|
| JP-71 ✅ | A double click on a link opens its page once in the history | `efce61bd` | pdf/680, pdf/481 |
| JP-72 ✅ | One Backspace in an issue's due or start date no longer clears it | `c32a80a9` | pdf/82 |

## New in this work

| What | Commit | Tests |
|---|---|---|
| A Needs action filter on the Board and the List | `d1b73af5` | pdf/665, job-attention |
| A Board card shows the next interview and how exciting the job is | `f7381235` | pdf/666 |
| A job's interviews are listed, added and edited on its Overview | `29514ec1` | pdf/672, job-interviews |
| The Summary lists the interviews of the next two weeks | `ac1ea313` | pdf/673 |
| Rate a job from 1 to 5 stars on its page | `55f2c03e` | pdf/674 |
| Save a role to the Job Tracker from its card | `a4fa288c` | pdf/650, job-map-track |
| Order the roles by how well they fit one of your résumés | `e8842a74` | pdf/651, job-map-match, job-map |
| When a role was posted, newest first, and only the past week or month | `6bb9becc` | pdf/652, job-map-labels, job-map-posted |
| Countries are listed by name, not by code | `ec8ecf16` | pdf/646, pdf/653, job-map-labels |
| The page says how old its data is, with a warning past two weeks | `b9d027c3` | pdf/654 |
| A role's row carries the day it was posted | `1593a76b` | job-map-build |
| The weekly build reads the job APIs again, not only on the 1st | `a85d1d41` | job-map-build |

## Looked at and left as it is

| What | Why |
|---|---|
| A job open in several countries is listed in one of them | In 5,242 jobs of 180 public boards, 795 have several places and 22 of those no country from the board. Another rule would have picked another country for none |
| "Eureka, Ca", "Ontario, Ohio" and "Aschaffenburg (DE)" read as the wrong country | The board states the country now, and that one is used |
| Two companies whose names share a word stay apart | The rules that would join them join other companies too |
| Forward into the edit form shows the value from before an edit on the job page | Nothing is lost: the form writes only the fields changed in it |
| Cancel on Add job could do nothing in a tab the browser restored | Not reproduced. A restored tab keeps the one step back it needs |
| A date cleared in the Start sprint dialog | The boards' store puts its default in |
| A board's checklist does not take in an edit another tab is saving at that moment | Its list is read while the page draws, where the store must not change |
