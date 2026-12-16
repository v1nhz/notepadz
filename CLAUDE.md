# Token Efficiency Rules

## 1. Be Concise

Keep all responses concise.

Do not explain obvious code or implementation details unless requested.

Prefer:

```text
Implemented:
- Login API
- Session middleware
- SQLite schema

Build: PASS
```

instead of long explanations.

---

## 2. Do Not Repeat Context

Do not repeat:

- Project requirements
- Architecture
- Existing decisions
- File structure
- Previous explanations

unless something has changed.

Assume the current `CLAUDE.md` is already known and do not restate it.

---

## 3. Inspect Only What Is Necessary

Do not read the entire repository.

Start with:

```text
package.json
src/
CLAUDE.md
relevant files
```

When implementing a feature:

1. Identify the files that need modification.
2. Read only those files.
3. Read related files only when necessary.

Do not scan unrelated directories.

---

## 4. Avoid Re-reading Files

If a file has already been inspected and has not changed:

- Do not read it again.
- Reuse the information already obtained.

Only re-read a file when:

- It was modified.
- Its content is uncertain.
- A new dependency requires it.

---

## 5. Avoid Large Tool Output

Do not dump:

- Entire files
- Entire directories
- Large logs
- `node_modules`
- Build output
- Lock files

Only inspect the relevant sections.

For commands that produce large output, filter the output.

Prefer:

```bash
grep
rg
head
tail
sed
```

over printing entire files.

---

## 6. Search Before Reading Large Files

For large files:

1. Search for the relevant function/class/route.
2. Read only the surrounding section.
3. Expand the range only if necessary.

Do not read a 1,000-line file when only one function is needed.

---

## 7. Do Not Explore Unrelated Code

Stay within the scope of the current task.

Do not inspect:

- unrelated modules
- unrelated pages
- old experiments
- generated files
- dependencies
- build artifacts

unless they are directly relevant.

---

## 8. No Unnecessary Refactoring

Do not refactor existing code unless:

- It is required for the requested feature.
- It causes a bug.
- It prevents the implementation.

Do not "clean up" unrelated code.

Do not rename unrelated variables/files.

Do not change formatting of unrelated files.

---

## 9. Minimal Changes

Prefer the smallest change that correctly solves the problem.

Before modifying code, identify:

```text
Required files
Required changes
```

Then implement only those changes.

---

## 10. No Premature Optimization

Do not optimize code unless:

- There is an actual performance problem.
- The current implementation is clearly inefficient.
- The optimization is trivial and does not increase complexity.

For MVP development, prioritize:

```text
Correctness
>
Simplicity
>
Speed of development
>
Optimization
```

---

## 11. No Unnecessary Dependencies

Before installing a package:

1. Check whether existing dependencies already solve the problem.
2. Check whether native TypeScript/Node/Hono functionality is sufficient.
3. Only install a package when it provides meaningful value.

Do not install libraries for trivial functionality.

---

## 12. Avoid Over-Engineering

Do not create abstractions unless they are actually needed.

Avoid unnecessary:

```text
Factory
Repository
Strategy
Adapter
Manager
Provider
Wrapper
BaseClass
```

For simple CRUD:

```text
Route
  ↓
Service
  ↓
Database
```

is enough.

---

## 13. Do Not Create Duplicate Utilities

Before creating a helper:

1. Search the project for an existing implementation.
2. Reuse it if appropriate.

Do not create:

```text
utils.ts
helpers.ts
common.ts
shared.ts
```

for trivial one-off functions.

---

## 14. Keep Comments Minimal

Do not add comments explaining obvious code.

Bad:

```ts
// Get the user from the database using the user ID
const user = await getUser(userId)
```

Good:

```ts
// Session ownership check
```

Only comment:

- Non-obvious logic.
- Security-sensitive logic.
- Important architectural decisions.
- Workarounds.

---

## 15. Avoid Excessive Documentation During Coding

Do not create documentation files unless requested.

Do not create:

```text
IMPLEMENTATION.md
ARCHITECTURE.md
DESIGN.md
NOTES.md
CHANGELOG.md
```

for every feature.

The source code and existing `CLAUDE.md` are sufficient unless documentation is explicitly requested.

---

## 16. Test Efficiently

Do not run the entire test suite after every tiny change if unnecessary.

Use the smallest relevant check first.

Example:

```text
Changed API route
    ↓
TypeScript check
    ↓
Relevant API test
    ↓
Full build at the end
```

Do not repeatedly run expensive builds when a type check is sufficient.

---

## 17. Fix Errors Directly

When an error occurs:

1. Read the relevant error.
2. Locate the responsible code.
3. Fix it.
4. Re-run the smallest relevant verification.

Do not investigate unrelated parts of the project.

---

## 18. Do Not Repeat Failed Attempts

If an approach fails:

1. Understand why.
2. Change the approach.
3. Do not repeat the same command/code without modification.

---

## 19. Command Output

When running commands:

- Prefer concise output.
- Use filters.
- Avoid verbose flags unless needed.
- Do not print environment variables containing secrets.
- Do not print `.env`.

For example, prefer:

```bash
npm run build 2>&1 | tail -50
```

when full output is unnecessary.

---

## 20. Git

Do not inspect the entire Git history unless required.

Prefer:

```bash
git status --short
git diff --stat
git diff -- <relevant-file>
```

Avoid:

```bash
git log --all
git diff --no-index ...
```

unless specifically needed.

Never run destructive Git commands without explicit permission.

---

## 21. Response Format

After completing a task, respond with:

```text
Implemented:
- ...
- ...

Files:
- ...
- ...

Verification:
- Build: PASS
- Tests: PASS

Next:
- ...
```

Keep the response short.

Do not provide long explanations unless requested.

---

## 22. Planning

Do not produce a large plan for a small task.

For simple tasks:

```text
Inspect → Implement → Verify
```

is sufficient.

Only create a detailed plan when:

- The task is large.
- Multiple architectural decisions are required.
- The user explicitly asks for a plan.

---

## 23. Autonomous Execution

For normal implementation tasks:

```text
Inspect
→ Implement
→ Verify
→ Fix
→ Verify again
```

Do not stop after every small step asking for confirmation.

Ask for clarification only when:

- A destructive operation is required.
- Requirements conflict.
- A major architectural decision is ambiguous.
- Existing behavior would be broken.

---

## 24. Preserve User Work

Before changing files:

```bash
git status --short
```

If there are existing user modifications:

- Do not overwrite them.
- Do not reset them.
- Do not discard them.
- Work around them where possible.

---

## 25. Context Priority

When deciding what to read or modify, use this priority:

```text
1. Current user request
2. CLAUDE.md
3. Existing implementation
4. Existing tests
5. Other documentation
```

Do not spend tokens investigating information that is lower priority when the required information is already available.

---

## 26. Default Behavior

Unless explicitly requested otherwise:

- Keep implementation simple.
- Keep responses short.
- Read only relevant files.
- Modify only relevant files.
- Reuse existing code.
- Avoid new dependencies.
- Avoid refactoring.
- Avoid unnecessary documentation.
- Avoid unnecessary tests.
- Verify changes.
- Continue autonomously.


## 27. Task Logging

After completing each task, save a concise task log to:

.claude/logs/YYYY-MM-DD/HHmmss-task-name.md

The log should contain:
- User request
- Short summary of actions
- Files changed
- Verification result
- Final Claude response

Rules:
- Keep logs concise.
- Do not include unnecessary tool output.
- Do not include full file contents.
- Do not include full terminal output.
- Do not read previous logs unless explicitly requested.
- Logs are for human/project history, not automatic context.