# Lesson progress

- Step: 02 (tool design) -- BUILD DONE: notes toolset on KV, structuredContent + annotations, model-friendly errors, bad-tool specimen + DESIGN-COMPARISON.md; deployed at learn-mcp-step-02.qk-velox-mcp.workers.dev/mcp. Two production bugs fixed: create_note description front-loaded with "Remember" (loaded-not-called case), readNote shape check for legacy {title,body} notes (list_notes undefined.length crash; legacy notes deleted). All 5 client prompts pass in Claude and ChatGPT; claude.png + chatgpt.png in the step folder; NOTES.md created with build/test facts filled and My decisions / Practice / Reflection left blank for the learner. 6 tests + typecheck pass.
- Last finished: step 01 -- committed, tagged `step-01-done`, pushed; live: https://learn-mcp-step-01.qk-velox-mcp.workers.dev/mcp. Reflection written.
- Still open: step 01 practice questions (15): fill the `Practice:` line in NOTES.md, commit, move the `step-01-done` tag to the last commit, push.
- Ideas to check: book lesson 17.2 (why the model picks a tool) is the bridge to step 02; learner prefers direct answers plus short copy-paste messages.
- Next piece: learner fills NOTES.md (My decisions, Practice answers, Reflection), syncs the fork, then commits step-02-tool-design/ + LESSON-PROGRESS.md, tags `step-02-done`, pushes -- all in GitHub Desktop. Then practice page step-02 and on to step 03.
