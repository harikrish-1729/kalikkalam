# Kalikkalam · കളിക്കളം

Two-player games you play online with a friend. One player starts a game and shares a 5-character room code (or link). The other joins, and you each play on your own phone or computer.

It's a static website (plain HTML, CSS and JavaScript, no build step), so it can be hosted free on GitHub Pages. Moves are shared live through a free Firebase Realtime Database.

## The games

| Game | Type |
| --- | --- |
| Memory Match: flip cards to find pairs (with Malayalam names on the cards) | Turn-based |
| Word Guess: one sets a secret word, the other guesses before the lamp goes out | Turn-based |
| Tic-Tac-Toe | Turn-based |
| Ultimate Tic-Tac-Toe | Turn-based |
| Four in a Row | Turn-based |
| Checkers | Turn-based |
| Dots and Boxes | Turn-based |
| Pallanguzhi (പല്ലാങ്കുഴി): the traditional pit-and-seed game | Turn-based |
| Aadu Puli (ആടുപുലി): goats and tigers | Turn-based |
| Vadamvali (വടംവലി): the Onam tug of war | Real-time |

Every room keeps score across rounds, and the player who starts swaps each round. The rules for each game are under "How to play" on its page.

## Try it on your computer

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Until Firebase is set up, the site runs in **test mode**: rooms only work between tabs of the same browser, so open the room link in a second tab to play both sides.

## Switch on online play (Firebase, about 5 minutes)

1. Go to the [Firebase console](https://console.firebase.google.com/) and sign in with a Google account.
2. Click **Create a project**. Any name works, for example `kalikkalam`. You can turn off Google Analytics.
3. In the left menu open **Build → Realtime Database** and click **Create Database**.
   - Pick a location close to your players (for India, **Singapore (asia-southeast1)**).
   - Choose **Start in locked mode**.
4. Open the database's **Rules** tab, replace everything with the contents of [`database.rules.json`](database.rules.json), and click **Publish**.
5. Open **Project settings** (the gear icon) → **General**. Under **Your apps**, click the **Web** icon (`</>`), give the app a nickname, and click **Register app**. You don't need Firebase Hosting.
6. Firebase shows a `firebaseConfig` block. Copy its values into [`js/firebase-config.js`](js/firebase-config.js). Make sure `databaseURL` is filled in. If it's missing, copy it from the top of the Realtime Database page; it looks like `https://<project>-default-rtdb.<region>.firebasedatabase.app`.
7. Reload the site. The yellow "Test mode" banner disappears, and rooms now work across devices.

The values in `firebase-config.js` are meant to be public: they identify your project, and the database rules decide what can be read or written. The rules only allow access to game rooms, and moves can be added but never changed.

The free Spark plan is plenty for this site (it allows 100 players connected at once and 1 GB of stored data).

## Put it on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose the `main` branch and the `/ (root)` folder, then click **Save**.
4. After a minute the site is live at `https://<your-username>.github.io/<repo-name>/`. Share that link, or a room link, with your friends.

GitHub Pages is free for public repositories. A private repository needs a paid GitHub plan for Pages.

## How it works

- Starting a game creates a room in the database with a random 5-character code (letters and digits that can't be confused, such as no `O`/`0` or `I`/`1`).
- Each move is added to the room's move list. Both browsers replay the same moves through the same rules (`js/games/*.js`), so both players always see the same board. Card shuffles use a shared random seed.
- Vadamvali, the real-time game, also shares each player's tap count live. The first player's browser decides the winner and records it, so both screens agree.
- If you close the tab and open the room link again on the same device, you get your seat back.

## Project layout

```
index.html               page shell
css/style.css            Kerala theme and the styles for each game
js/app.js                home page, rooms, invites, scores
js/firebase-config.js    your Firebase settings (empty = test mode)
js/net/                  firebase.js (online) and local.js (test mode)
js/games/                one file per game, listed in js/games/index.js
database.rules.json      Firebase security rules
```

## Adding a game

Create `js/games/<name>.js` exporting an object with `id`, `name`, `icon`, `type`, `blurb`, `rules`, and these functions:

- `init(rng, first)` returns the starting state. `first` is the seat (0 or 1) that moves first.
- `apply(state, move, by)` returns the new state, or `null` if the move isn't allowed.
- `status(state)` returns `{ over, winner, turn }`.
- `render(el, state, ctx)` draws the board. Call `ctx.send(move)` to play a move.

Then add it to the list in `js/games/index.js`.
