# CPWT-CV session continuity

At the start of every conversation in this repository, read the **Current checkpoint** at the top of [docs/tracking/HANDOFF.md](docs/tracking/HANDOFF.md). Check `git status -sb` and `git log -4 --oneline` before changing anything. Reconcile any differences with the working tree and the user's latest request. Older handoff entries are history. A request to continue means resume the first unfinished step without repeating completed work.

After meaningful milestones and before finishing a conversation, refresh the current checkpoint whenever progress, decisions, blockers or priorities change. Record the goal, active branch, last verified code commit, uncommitted work, test results and links, what remains, and the next concrete action. Keep the newest checkpoint first and preserve previous milestones below it. Avoid empty updates when nothing changed. Never put personal résumé content, secrets, login data or private application records into the repository.

The owner runs automated tests only in GitHub Actions. See [CLAUDE.md](CLAUDE.md) and [.github/workflows/ci.yml](.github/workflows/ci.yml) for the project workflow. A push to master deploys the site. Distinguish a verified feature branch from a deployed release.
