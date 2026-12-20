# Cee-lo

A single-page cee-lo dice game: you against the computer, betting play chips.
Plain HTML, CSS and JavaScript with no build step, made for an iPhone screen.

## Play

Open `index.html` in a browser, or serve the folder and open it on your phone:

```sh
python3 -m http.server 8000
# then visit http://<your-computer's-ip>:8000 on the iPhone
```

On iPhone, Share → Add to Home Screen gives it a full-screen icon.

You start with 100 chips and choose a bet before each round. Wins pay even
money. Your chip total and the last 50 rounds of history are saved in the
browser's local storage, so they're there on your next visit. If you run out,
you can start over with 100 chips; the rules screen (the **?** button) also has
a reset.

## Rules

Each round, you and the computer each roll three dice. You roll first.

- **4-5-6** wins instantly.
- **1-2-3** loses instantly.
- **Triples** (three of a kind) beat any point. Higher triples beat lower
  ones: 6-6-6 is the best, 1-1-1 the lowest.
- **A pair plus a third die** sets the **point**, which is the value of the
  third die. 2-2-5 is a point of 5. The higher point wins; the pair doesn't
  matter, so 2-2-5 and 6-6-5 tie.
- **Any other roll** scores nothing and is rerolled automatically until it
  scores.
- **Ties push**: nobody wins and you keep your bet.

If your roll is 4-5-6 or 1-2-3, the round ends there and the computer doesn't
roll. Otherwise the computer rolls, and its 4-5-6 or 1-2-3 is an instant win
or loss for it in the same way.

Ranking, best to worst: 4-5-6, triples (6 down to 1), points (6 down to 1),
1-2-3.

## Files

- `index.html`: the page, styles and UI.
- `ceelo.js`: scoring and round logic, shared by the page and the tests.
- `tests/ceelo.test.js`: tests for the scoring logic.

## Tests

Requires Node 18 or later; no dependencies to install.

```sh
npm test
```
