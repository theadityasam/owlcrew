---
name: remove
description: Takes owlcrew out of a project without leaving anything behind - running copies, proofs, settings, files and the plugin itself. Use when the owner wants to remove, uninstall or get rid of owlcrew. Not for switching it off for a while.
---
# Remove

Claude Code tells a plugin nothing when it is uninstalled, so do this **instead of** uninstalling it.

1. Work in a folder without unsaved changes, on a branch of its own (`git switch -c remove-owlcrew`), so that the owner can see what goes. If there are unsaved changes, say so and let them decide.
2. `owlcrew remove` shows what would go and what stays. It changes nothing.
3. Tell the owner in a few lines, then ask one question: remove it? Name what can't come back: proofs, throwaway copies, and saved work if they want that gone too (`--saves`). Saved work may be the only copy of something, so look at it first (`git show --stat refs/owlcrew/saved/<id>`).
   Several repositories in one folder? Each has an owlcrew of its own. Show and ask for all of them at once, then remove it in each repository, and in the folder around them last.
4. After the yes: `owlcrew remove --yes`. It stops the private copies, drops their data, cleans the project and uninstalls the plugin.
5. Clean up what it lists as still mentioning owlcrew, such as a line in CLAUDE.md or a step in CI. Records of what was decided and done, such as `docs/work/`, stay.
6. Run the project's own tests. Commit. The merge is the owner's.

The guard is active until Claude Code restarts. Say so.

**Tell the owner:** what is gone, what is still there and why, and how to bring it back: install the plugin and take the commit back.
