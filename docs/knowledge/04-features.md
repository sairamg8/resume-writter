# 04 — Feature Map

Maps user-facing features → primary code locations.

## Dashboard (`#/`)

| Feature | Code |
|---------|------|
| List resumes | `pages/Dashboard.jsx`, `components/ResumeCard.jsx` |
| New resume | `store.createResume` |
| New cover letter (from a résumé, picker `NewLetterModal`) and the Cover Letters list | `store.createLetter`, `utils/letters.js`, navigate with `?tab=coverletter` |
| Start from a role starter | `components/StarterTemplateModal.jsx`, `utils/starterTemplates.js` |
| Import a backup JSON or a JSON Resume file | Dashboard `handleImport` (`components/ImportDialog.jsx`, which also offers "Import as my original" in a demo account) |
| Import PDF / Word / Markdown / text (best-effort, R2-148) | `importDocument.js` → `importFile.js` (text out of the file) → `importText.js` (text → résumé) |
| Job Tracker entry | navigate `/jobs` |
| Career history panel (the experience the PDF prints: visible entries, only the company, role and dates their eyes and Show dates leave shown) | `components/CareerHistoryPanel.jsx`, `utils/careerHistory.js` |
| Auth + sync indicator | `components/AuthBar.jsx` |

## Resume editor (`#/resume/:id`)

| Feature | Code |
|---------|------|
| Tab: resume / design / cover letter / ATS check | `pages/Editor.jsx` `activeTab`, `hooks/useEditorTab.js` |
| Personal info | `PersonalInfoEditor*.jsx` |
| Header spacing (Personal Info → Header Customization: one stepper per gap the header prints, and Reset; the letter's own Name ↔ Contacts under Cover Letter → Header Layout) | `components/HeaderSpacingControls.jsx` (`HeaderSpacingGroup`, `GapStepper`), `utils/headerSpacingRows.js` (`headerGapRows` — which rows show for the template and header; `gapIsSet`; `headerGapKeysSet` for Reset; `letterSideGapRow`), `constants/headerSpacing.js` (the keys, their ranges, `storedGapPx`), `constants/templateHeaderGaps.js` (each template's own gaps) |
| Sections + DnD | `SectionEditor*.jsx`, dnd-kit |
| Add section types | `SECTION_GROUPS` + `addSection` |
| Live preview (the exported PDF) | `PdfPreview.jsx` + `renderResumePdf` (`utils/pdfExportReactPDF.js`) |
| Layout modes (split/etc.) | `LayoutToggle.jsx` |
| Resizable editor panel | localStorage `cpwtcv-panel-width` |
| Export menu | `ExportDropdown.jsx` + `hooks/useEditorExports.js` |
| Share a public link (signed in, Firebase only) | `ShareLinkModal.jsx`, `utils/publicLink.js`; the page `#/r/:shareId` is `pages/PublicResume.jsx` |
| Design panel | `DesignPanel.jsx` + Colors/Typography/Headings/Dates/Shared |
| ATS check | `AtsCheckerPanel.jsx`, `utils/atsChecker.js` (`extractJobKeywords` reads a pasted posting's keywords, leaving out figures, salaries, web and e-mail addresses and hashtags; `atsHeadingLabel` quotes a section's heading in the report (the headings and side-by-side entries warnings) and fix notices, a cleared one by its standard heading marked "(no heading)"; `extractResumeCorpus` holds what the résumé prints for the job match and keyword check — a certificate's Link label only while its URL is set, R5-HUNT9) |
| Writing helpers | `BulletOptimizerModal.jsx` (`utils/bulletOptimizer.js`), `CoverLetterGeneratorModal.jsx` (`utils/coverLetterGenerator.js`) — rules, no AI service. A power-verb chip replaces a leading action verb (one of `ACTION_VERBS`, the list the ATS score reads too, e.g. "Launched", "Shipped", "Ran") with its particle ("Set up", "Rolled back", "Took on"; "Took over" before a number keeps its "over") or weak phrase ("Took part in" too), and goes in front of any other opening. A current job's present tense ("Manage", "Develop", "Lead") counts as an action verb in the badge and the ATS score, unless the word opens a noun or a title ("Design system…", "Lead engineer…", "Support engineer…", "Mentor to…"); "Contribute to" and "Collaborate on" go whole under a chip, as their past tense does. A phrase with a noun in it keeps the noun ("Maintained compliance with" → "Streamlined compliance with"); "Member of…" takes no verb and asks for a rewrite. A verb and "with" ("Worked with PMs", "Collaborated with", "Coordinate with", "Aligned with", "Negotiated with", "Integrated with"; also with an adverb before "with" — "Worked closely with" — or "alongside", and "Teamed up with"; a noun ending in -ly there is the object: "Aligned supply with…" takes any chip verb) takes only a chip verb that takes "with" too (Partnered, Liaised, Coordinated, Aligned, Negotiated, Integrated: "Partnered with PMs"); any other asks for a rewrite, as it would make the people its object. Auto-Fix writes "Collaborated with" for "Worked with" and "Engineered" for "Worked on". An adverb inside a weak phrase ("Worked extensively on", "Helped significantly to", "Participated actively in", "Responsibilities primarily included"; a listed adverb, never a name or "early on") is part of the phrase for the badge, Auto-Fix, the ATS score and a chip: "Worked extensively on the billing service" → "Spearheaded the billing service" (chip) or "Engineered the billing service" (Auto-Fix), and "Tried hard to" keeps its "efforts to". An adverb before the opening stays in front of the chip's verb, lowercase ("Actively assisted in…" → "Actively spearheaded…", "Successfully delivered 12 projects" → "Successfully spearheaded 12 projects"), and "Contributed extensively to", "Collaborated closely on" and "Took active part in" go whole. A chip alone also replaces the present tense and gerund of those phrases ("Working on", "Help with", "Participate in", "Handle", "Ensure", "Try to") and "Worked hard to", never a noun that opens the same way ("Work experience…", "Help desk for…"). "Working with", "Worked hand in hand with", "side by side with" and "in tandem with" take only a verb that takes "with", as "Worked with" does. A weak verb with no phrase to replace ("Worked as a lead on…", "Helped the team…", "Worked on-call rotations…") is left as it is and asks for a rewrite, never "Spearheaded Worked…". A helper verb before "responsible for", "tasked with", "in charge of" or "involved in" goes with the phrase, under Auto-Fix and a chip ("Was tasked with rebuilding…" → "Led rebuilding…" / "Spearheaded rebuilding…"; "Was directly involved in…" stays, a chip asks for a rewrite); a passive keeps it ("was handled by" → "was managed by"); an adverb between them stays in front of the verb ("Was solely responsible for…" → "Solely led…", "Was later tasked with…" → "Later led…"); a verb that puts someone in the role goes too, under Auto-Fix and a chip ("Became responsible for payroll" → "Led payroll", "Was put in charge of QA" → "Oversaw QA"), with an adverb after it kept in front ("Became solely responsible for…" → "Solely led…"; a chip: "Solely spearheaded…"), and a negated one is left as it is ("Was not responsible for…"). The STAR Optimizer button in `RichTextEditor.jsx` opens on the bullet or line the caret is in and Apply replaces it; opened from an empty bullet or line, Apply fills that one; with no caret in the field, the result is a new bullet at the end |

## Design system

| Feature | Code |
|---------|------|
| Template picker | Design panel + `setTemplate`; the list is `constants/templateTable.js` |
| Accent / text / sidebar colors | `DesignPanelColors.jsx` |
| Fonts + Google fonts | `utils/fonts.js` |
| Spacing / margins | Design panel keys → `settings`; their rows are `NumberRow` (`DesignPanelShared.jsx`): − / + land on the next step below / above, so from a preset's 1.65 Line Height they give 1.6 / 1.7, and a typed Line Height keeps two decimals (1.35 stays 1.35) (R5-HUNT9) |
| Per-section overrides | `updateSectionSettings`, Section customizer |

## Cover letter

| Feature | Code |
|---------|------|
| Editor panel | `CoverLetterPanel.jsx` |
| Preview and PDF | `CoverLetterTemplatePDF.jsx` via `renderCoverLetterPdf` / `exportCoverLetterPDFReact` |

## Job tracker

| Feature | Code |
|---------|------|
| Board | `JobTracker.jsx` + Kanban/List |
| Detail | `JobDetail.jsx` + job/* tabs |
| Create/edit form | `JobForm.jsx` |
| Status pipeline | `constants/jobs.js`, Pipeline, StatusHistory |
| Interviews, rating, Needs action filter | `components/job/Interviews.jsx`, `Excitement.jsx`, `JobFilterChips.jsx` |
| Job Map (accounts the owner allowed) | `JobMap.jsx`, `components/jobmap/*`, `utils/jobMap*.js`; crawler `tools/job-map` |
| Link resume | `resumeId` field + résumés from the `store` prop |

## Boards

| Feature | Code |
|---------|------|
| Boards list, a board, its backlog and settings, "Your work" | `pages/Boards.jsx`, `Board.jsx`, `Backlog.jsx`, `BoardSettings.jsx`, `YourWork.jsx` |
| Store (localStorage `cpwtcv_boards_v2`) | `hooks/useBoardStore.js`, `utils/board*.js` |
| Cards, columns, labels | `components/board/*` |

## Legal

| Feature | Code |
|---------|------|
| Terms | `pages/TermsPage.jsx` |
| Privacy | `pages/PrivacyPage.jsx` |

## Non-features (common expectations not implemented)

- Collaborative multi-user editing
- AI rewrite / tailoring (no LLM SDK in package.json; the writing helpers are rules)
- Server-side PDF rendering
