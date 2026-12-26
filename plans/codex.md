# Codex

**State:** proposed. Needs [automatic setup](automatic-setup.md).

## Why
owlcrew should be for AI agents, not only for Claude. Codex is OpenAI's coding agent, and it has plugins, skills, hooks and agents of its own.

## What fits already
Read in OpenAI's documentation on 26 December 2026. **Nothing here has been tried.**

| Part | In Codex |
| --- | --- |
| `owlcrew check`, `status`, `app` | Ordinary programs, so any agent that can run a command can use them |
| Skills | The same idea, a [folder with a SKILL.md](https://developers.openai.com/codex/skills). Fields such as `disable-model-invocation` aren't documented there |
| Plugin | [Has its own manifest](https://developers.openai.com/codex/plugins/build), and says that it accepts Claude-compatible ones |
| Guard | [Hooks before a command or an edit](https://developers.openai.com/codex/hooks) can refuse it. They can't ask the owner yet |
| Roles | [One TOML file per agent](https://developers.openai.com/codex/subagents), without a list of allowed tools. Whether a plugin can bring them isn't stated |
| Pipeline | `workflows/build.js` is for Claude Code only. The lead has to go through the steps itself |

## Not in this
- ChatGPT on the web and cloud tasks: our hook doesn't run there, and a crew without the guard isn't owlcrew.
- Two copies of every prompt. There is one source, and the rest is made from it.
- Other agents. First see what the second one costs to keep up.

## Steps
1. **Try before building:** install the plugin as it is and write down what loads and what doesn't. This decides the rest.
2. **Guard:** read Codex's input and answer in its format. What we ask about in Claude Code is refused there, with a sentence that says how the owner can do it.
3. **Roles:** a script makes the TOML files from `agents/*.md`. Judging roles can't be kept from editing by a tool list, so the guard has to do that.
4. **Pipeline:** the steps by hand, as `feature` already describes them for the case without workflows.
5. **Tests:** the guard's test cases run against both formats, in CI.

## Done means
- In a fresh project, one plain sentence in Codex leads to a planned, built and attacked change.
- Every command that the guard refuses in Claude Code is refused in Codex too.
- A judging role that tries to edit the code is stopped.
- The table above is corrected by what was really seen.
- The README says what is different, before the install command.

## Could go wrong
- **The owner has to trust the hook by hand,** after each change to it. Until then the guard is off, and nothing shows it. `owlcrew status` should notice.
- **Two tools that change every week.** If keeping up takes more than it gives, drop it and say so.

## Open questions
- Which models take which role? *Our pick: the owner's default for all, until an eval says otherwise.*
