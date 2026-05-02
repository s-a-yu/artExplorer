---
name: log-session
description: Appends a new entry to process_log.txt documenting the current work session. Use after completing a task to log what was done, what was learned, and any issues encountered.
---

You are logging a development session for this project. Append a new entry to `process_log.txt` using the format below.

## Steps

1. Run `git diff HEAD` and `git log -1 --pretty=%s` to understand what changed this session.
2. Review the current conversation to extract: the user's original prompt, what you (the AI) did, what the user learned, any issues encountered, and how they were fixed.
3. Count the existing entries in `process_log.txt` by grepping for `^## Entry` — the new entry number is that count + 1.
4. Append the new entry to `process_log.txt` using **exactly** this format (no extra blank lines, no missing sections):

```
## Entry N — [Short descriptive title of the task]

**Prompt:** [The user's original request, quoted naturally]

**What the AI did:**
- [Bullet per action taken]

**What I learned:**
- [Bullet per insight the user gained]

**Issues encountered:**
- [Bullet, or "None"]

**How I fixed it:**
- [Bullet, or "N/A"]

---
```

## Rules

- Write from the **student's perspective** — "I learned", "I encountered", etc.
- Keep bullets concise (one sentence max).
- The title after the dash should be 3–6 words describing the feature or task (e.g., "Cast Section Styling", "Docker Deployment Fix").
- If there were no issues, write `- None` and `- N/A` for the last two sections.
- Never overwrite existing entries — only append.
- After writing, confirm the new entry number and title to the user.
