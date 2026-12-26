---
name: together
description: Leads one change through several repositories that are one product, such as an API and the website that uses it - agrees what they send each other, gives each repository its own crew, tries the whole and plans the release order. Use when a wish needs changes in more than one repository, or when `owlcrew doctor` says that a folder holds several.
argument-hint: <the idea>
---
# Together

The idea: $ARGUMENTS

You lead across repositories. In each one its own crew works, with that repository's rules, checks and `.owlcrew/`. What nobody but you looks after is what happens **between** them. What `${CLAUDE_PLUGIN_ROOT}/skills/feature/SKILL.md` says about the owner's two decisions and about reports holds here too.

## 0. Know the product
`owlcrew repos` lists the repositories, who uses whom, and what is missing.

**No list yet?** Find out from the code who calls whom: addresses in settings, clients, shared types, queues. Then ask the owner once, in under 15 lines: these repositories, this one can't work without that one, and what will be written: `.owlcrew/repos.json` in the folder around them, and setup in each repository that has none. After the yes, write it:

```json
{ "api": { "path": "api" }, "web": { "path": "web", "uses": ["api"] } }
```

The `owlcrew:setup` skill prepares each repository that needs it. Its question for all of them goes into the one above. `${CLAUDE_PLUGIN_ROOT}/docs/repos.md` says what `app.mjs` and the map of features need so that the copies find each other.

**Only one repository changes?** Use `owlcrew:feature` in it. `owlcrew status` still asks for a try together with those who use it.

## 1. Agree first
`owlcrew repos new <name> <repo ...>` makes the branch and folder in each. Then `owlcrew:planner` with the idea, the product folder and all of the new folders. It writes:
- `<product>/docs/work/<name>/spec.md`, the whole: *why*, *what they see*, *done means* across all of it, and **the agreement**: every request, answer, event and shared table that changes, with an example, its errors, and who may call it.
- in each repository's folder `docs/work/<name>/spec.md` and `plan.json`: its part, with the agreement copied word for word. That is what its crew and later readers have.

Read the agreement yourself, line by line. All repositories are built against it at the same time, so a mistake here is made everywhere.

**Half released has to work.** They go live one after the other. After the first, the new one runs with the others as they are today. So the one that is used adds and doesn't take away: the old way stays until nobody needs it, and taking it out is a later change of its own. Does the plan need more than that? Say so before anything is built.

Show the owner the plan in under 30 lines, with the order of the release, and **wait for the yes**.

## 2. Build
Run the `owlcrew:build-together` workflow with `{"name", "product", "spec", "repos": [{"id", "folder", "spec", "base", "waves"}]}`. Each repository gets its own crew at the same time. When all are ready, others use the whole, attack what is between them, and only the repository with the cause is repaired.

This costs about as much as one feature for each repository, plus the whole. With a small plan or a tight limit run `owlcrew:build` in one repository after the other, those who are used first. Then call the workflow with `repos` without `waves`: it does only the part about the whole.

If it stops half way, start it again with `waves` only for those that aren't finished.

## 3. Look yourself
`owlcrew repos up <name>` starts everything. Use the one path that crosses all of them. Read each diff at the places where they meet, and hold it against the agreement.

File `owlcrew review ready --note "…"` in each folder. `owlcrew repos status <name>` must say *Ready*, and it prints the order. Then `owlcrew repos down <name>`.

## 4. Hand over
One pull request for each repository, all of them opened as `${CLAUDE_PLUGIN_ROOT}/skills/release/SKILL.md` says, up to the owner's yes. Each one says: part 2 of 3, links to the others, **what must be live before it**, and what happens if the next one never comes.

They go live in that order. After each one, look at the live product before the next. If one has to go back, those that came after it go back first.

**Tell the owner:** what they can do now, how to see the whole, what was proven together and half released, the order, what is not done.
