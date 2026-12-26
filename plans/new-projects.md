# New projects

**State:** proposed. Needs [automatic setup](automatic-setup.md).

## Why
owlcrew assumes that a project exists. Tried on 26 December 2026: in a folder without git, or with git but no commit, some commands crash. With one empty commit they work, but there is no app to use and no check to pass, so nothing can be proven.

## What people see
In an empty folder they write "a site where people can book my dog walks". They get a proposal of one page: what the first version does and doesn't do, the technology and why, what it costs to run. After their yes, a small app is there that starts, has one real page and passes its checks. From then on it is a project like any other.

## Not in this
- A collection of templates. They age, and choosing one is the easy part.
- Accounts, hosting, domains and payments. The plan names them, the owner makes them.
- A crew for the first version. Everything depends on everything else there, so one agent builds it.

## Steps
1. **No crashes.** Without git or a first commit, each command says what is missing in one sentence.
2. **Tell new from existing.** Empty, or only notes and pictures: new. Anything that runs: existing. In doubt, ask.
3. **The planner learns to choose.** Without code to trace, it proposes the technology: common, stable, few parts, versions checked and not remembered. It names one alternative and why not.
4. **A base, built by one agent:** the smallest true version of the main page, storage if it is needed, sign-in only if the first version needs it, one test of each kind, CI.
5. **Prepared for the crew** in the same step: the folder `.owlcrew/` with a map with one feature.
6. **An attack before the second feature.** A mistake in the base is copied into everything after it.

## Done means
- From an empty folder and one sentence to a running app with two questions: the plan, and going live.
- `owlcrew check`, `owlcrew app up` and one end-to-end test pass, on macOS and Linux.
- A planted bug in the main page is caught by a check.
- The next feature goes through `/owlcrew:feature` without any change to the setup.
- Tried with three different ideas, one of them not a JavaScript project.

## Could go wrong
- **Too much on day one.** Limit: if the first version doesn't need it, it isn't there.
- **Old knowledge.** Models remember old versions of libraries. The agent checks what is current before it installs.

## Open questions
- What if the owner names a technology that fits badly? *Our pick: say so once, with the reason, then do it their way.*
