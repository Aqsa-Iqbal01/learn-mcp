# Step 00: Readiness Check — My Results

> My notes for Step 00. The step's `README.md` belongs to the bootcamp, so it stays untouched; everything I record goes here.

## Setup

| Item | Status |
| --- | --- |
| Fork of `panaversity/learn-mcp` | Yes — `origin` points at my own fork, not the original repo |
| Cloned locally | Yes, at `A:\learn-mcp\learn-mcp` |
| Agent used for this bootcamp | OpenCode, opened on my local clone |
| Agent told never to commit or push | Yes — I review, commit, tag and push myself |
| Bootcamp skills available to the agent | Yes — `build-mcp-server`, `build-mcp-app`, `build-mcpb`, `work-checker`, `practice-questions` |

## Tool versions

Recorded with `node --version`, `npm --version`, `git --version` and `npx cf --version`.

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | v24.24.0 | ✅ Upgraded during this step from v24.11.1, which was older than the required 24.22.1 |
| npm | 11.7.0 | ✅ Comes with Node |
| Git | 2.44.0.windows.1 | ✅ |
| Cloudflare CLI (`cf`) | 1.4.0 | ✅ Run with `npx cf --version`; `cf` replaces Wrangler in this bootcamp |

## The seven checks

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | ✅ Passed | A **diff** is the line-by-line change between the last commit and my working folder; I read it before accepting, because a commit is what reaches GitHub. A **tag** is a fixed name for one commit (`step-00-done`), so a grader can find the exact state I finished a step in. |
| 2. The terminal | ✅ Passed | `node`, `npm`, `git` and `npx cf` all print a version. An environment variable is not stored in a file: it lives in the running process, and child processes inherit it, so a brand-new window starts with an empty one. |
| 3. Reading TypeScript | ✅ Passed | (1) `quantity: 2.5` fails `.int()`, so `safeParse` fails and no request is sent — validation always comes first. (2) `fetch` returns a promise, so `await` waits for the response before the next line reads it. (3) A 404 gives `res.ok === false`, so the function returns a readable message instead of crashing. |
| 4. HTTP, JSON and APIs | ✅ Passed | `curl.exe -i` showed `HTTP/1.1 200 OK`, `Content-Type: application/json; charset=utf-8` and `"default_branch": "main"`. A missing repo answers `404 Not Found`. `Authorization: Bearer <token>` sends the key in a header, never in the URL. |
| 5. SQL basics | ✅ Passed | One row: `Karachi Foods \| 500`. `WHERE o.total > 100` runs before `GROUP BY`, so order 12 (50) is dropped and Lahore Traders disappears. `customers.id` is the primary key, `orders.customer_id` the foreign key pointing at it. |
| 6. Keeping secrets safe | ✅ Passed | `.gitignore` ignores `.dev.vars` and `.dev.vars.*` but keeps `.dev.vars.example`. Locally a key lives in `.dev.vars`; in production it is set with `cf workers secrets update <NAME>`. After leaking a key, rotate it first — deleting the commit is not enough on a public fork. |
| 7. Working with Claude in a Claude project | ✅ Passed (agent equivalent) | Tested in OpenCode on my local clone: the agent proposes before acting, never commits or pushes, and can load the bootcamp's skills without editing files. |

## Gaps closed during this step

- [x] Node.js was older than 24.22.1 (v24.11.1) — upgraded to v24.24.0.
- [x] Seven checks answered and recorded above.

## Reflection

1. **What I learned:** an environment variable lives inside the running process, not in a file, and a new terminal window starts with a fresh one — and before accepting any change, I read the diff.
2. **What was hard and how I got past it:** my Node.js version was older than the required 24.22.1, and I mixed up cmd with PowerShell; I upgraded Node and switched to PowerShell, then the commands worked.
3. **What I will learn next on my own:** how to build an MCP server in TypeScript, and how to read a diff well enough to catch a mistake before I commit.
