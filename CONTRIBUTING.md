# Contributing

Thanks for helping. Small, focused changes are easiest to review.

1. For anything bigger than a fix, open an [issue](https://github.com/spandex-labs/spandex-climb/issues) or a
   [discussion](https://github.com/spandex-labs/spandex-climb/discussions) first.
2. Node 22.12 or newer. `npm install`, then `npm run dev`. `?mock` at the end of the address gives
   you a pretend trainer.
3. Before a pull request: `npm test` and `npm run build`.

## House rules

- All art and music must be your own: no copyrighted music, characters or logos.
- No real people, teams, races, brands, places or political symbols in the app. A test checks the
  text against `tests/banned-words.json`.
- Never commit `.env` files, Strava keys or tokens, or ride files with real data.
- Say in the pull request which trainer you tested with, if any.

Contributions are released under the [MIT licence](LICENSE).
