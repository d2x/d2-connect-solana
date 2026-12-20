# Contributing

Thank you for helping. This library sits on the page where people approve payments, so the bar is high and the rules are specific.

All rules are in [AGENTS.md](AGENTS.md). They apply the same way to people and to coding agents. Read it before you start. The short version:

1. Open an issue first for anything that adds to the public interface or changes behavior.
2. Make one small change per pull request.
3. Add a test that fails without your change.
4. Run `pnpm check` and `pnpm test`. Both must pass with no warnings.
5. Add a line to `CHANGELOG.md` under Unreleased if a user could notice the change.
6. Fill in the pull request checklist honestly. Say what you tested and what you did not.

Things that get a pull request sent back straight away: a new dependency, a comment in source, code for a future case, detection of a wallet by name, a guessed wallet behavior, an edited lint rule or test that exists only to make the change pass.

Report a security problem through the repository's private vulnerability reporting, never in a public issue.
