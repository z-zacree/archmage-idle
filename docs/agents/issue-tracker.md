# Issue tracker: GitHub

Issues and specs live in `z-zacree/archmage-idle`.
Use the `gh` CLI for tracker operations.

## Conventions

- Verify the target with `gh repo view --json nameWithOwner`.
- Create issues with `gh issue create --title "..." --body-file <path>`.
  Use a temporary UTF-8 file for multiline bodies.
- Read issues with `gh issue view <number> --json number,title,body,labels,comments`.
- List issues with `gh issue list`, using appropriate state and label filters.
- Apply or remove labels with `gh issue edit`.
  Read `triage-labels.md` for the label vocabulary.
- Add comments with `gh issue comment`, using `--body-file` for multiline text.
- Post the closing explanation before running `gh issue close`.
- Use native sub-issues and dependencies when supported by the installed CLI
  and repository. Otherwise, record `Part of #<parent>` and
  `Blocked by: #<number>` in issue bodies.
- An issue is unblocked when every blocker is closed.

## Skill operations

“Publish to the issue tracker” means create a GitHub issue.
“Fetch the relevant ticket” means read the referenced GitHub issue.

## Pull requests as a triage surface

PRs as a request surface: no.

## Wayfinding

Use one issue labelled `wayfinder:map` for the map and linked child issues
for tickets. Use `wayfinder:<type>` labels for research, prototype, grilling,
or task tickets. If sub-issues are unavailable, maintain a child task list
in the map and parent references in the children.

Select the first open, unassigned, unblocked child in map order.
Claim it by assigning yourself before work. Resolve it by posting the answer,
closing it, and adding a summary and link to the map's Decisions-so-far.
