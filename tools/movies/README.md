# Guess the Movie: clue rewrite helpers

Work branch `movies-clue-rewrite`. Not for `main` until every Malayalam film is rewritten and the owner approves.

- `node tools/movies/check.mjs`: checks the film data and plays thousands of test games. It must print "all good".
- `python3 tools/movies/merge.py BATCH.js`: swaps each `F(...)` entry in BATCH.js for the old `M(...)` entry with the same id in `js/games/movies/ml.js`, keeping old alternative spellings.
- `node tools/movies/sample.mjs > sample.md`: prints every rewritten film in a readable form for review.

The clue pattern is described at the top of `js/games/movies/ml.js`.

## Progress

Rewritten in the new 10-clue English + Malayalam style: 2000, 2001, 2002, 2003.
Still to do: 2004 to 2026 (about 358 films), then Tamil later.

For each year: get facts from the film's English Wikipedia article, write a batch file of `F(...)` entries, merge it, run the check.
