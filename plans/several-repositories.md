# One product in several repositories

**State:** built on 26 December 2026. How it works is in [docs/repos.md](../docs/repos.md).

## Why
Many products are an API, a website and a worker in a repository each. A crew in one of them sees only half of a change, and the mistakes are between them: a field that was renamed, a check that each side leaves to the other, a release in the wrong order.

## What people see
They say what they want, once. One lead agrees on it with them, each repository gets its own crew, and they get one pull request for each, with the order to merge them in.

## Not in this
- Merging or releasing by itself. Each merge is the owner's.
- Repositories on other computers, or services that can't be started here.

## Done means
- Three small repositories: a change in two of them is built, and tried as a whole. **Seen in tests**, with real processes.
- A change that is right as a whole but breaks the live website until the second release is found. **Seen in tests.**
- After one more edit in any of them, the pull request is refused until the whole was tried again. **Seen in tests.**
- One wish in plain words leads to one question about how the repositories belong together, then to a plan with the agreement and the order. **Seen once** with Opus 5.6, in a shop with an API and a website and no owlcrew: one question and nothing written before the yes ($0.26). After it, both set up on a branch, a purchase from the shop page to the order total as the test, both planted bugs caught, and a plan in which today's website keeps working with the new API ($0.82).
- **Not seen yet:** the whole way to the finished change. The pipeline for several repositories is tested with stand-ins for the agents only.

## Could go wrong
- Cost: a crew for each repository. The lead can run them one after the other.
- `uses` is wrong or old, so something isn't tried again. The map of features fails loudly if a used repository is named nowhere, but nothing finds a use that nobody listed.

## Open questions
- Is one yes for the plan enough when the repositories have different owners?
