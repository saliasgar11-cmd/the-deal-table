# Contributing

Thanks for helping. Bug reports, balance ideas, writing and code are all welcome.

## Before you start

- For a small fix, open a pull request.
- For a new feature or a change to the rules of the game, open an issue first so we can agree on it.

## Run it

Open `index.html` in Chrome. There is nothing to install or build.

## Ground rules

- **No dependencies and no build step.** The game must open straight from the file, with no network.
- **Old saves must keep loading.** If you add a field to the save, give it a safe default and add it to the save checks.
- **Escape all text from a save** before you draw it on the page.
- **Keep it fair.** The win rates in `test/winrate.js` must stay inside their ranges. If you mean to move a range, say why.
- **Keep randomness repeatable.** The same seed and the same moves must give the same game.
- **Keep screens short.** Show the choice, its price and its risk. Put the rest behind the small "i". Never hide a cost, a risk or a promise there.
- **Invent everything.** Do not use real companies or real people, or copy another game's names, characters or look.

## Test it

```
node test/all.js     # the rules and balance; takes several minutes
node test/play.cjs   # a full game in a real browser; needs Playwright
node test/saves.cjs  # damaged save files; needs Playwright; run it if you touch saving or loading
```

Fixed a bug? Add a test for it in `test/regress.js`.

In the pull request, say what changed, which tests you ran, and add a screenshot if the screen changed.

By contributing, you agree that your work is released under the MIT licence in `LICENSE`.
