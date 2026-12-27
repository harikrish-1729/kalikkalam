# Kalikkalam · കളിക്കളം

Games you play online with a friend. One player starts a game and shares a 5-character room code (or link). The other joins, and you each play on your own phone or computer. Guess the Movie, IPL Auction and Kazhutha can also be played alone.

It's a static website (plain HTML, CSS and JavaScript, no build step), so it can be hosted free on GitHub Pages. Moves are shared live through a free Firebase Realtime Database.

## The games

| Game | Type |
| --- | --- |
| Guess the Movie: 5, 7 or 10 clues per film, trickiest first. Malayalam and Tamil films from 2000 on, getting harder as you go. Can be shown in English or Malayalam | Quiz, 1 or 2 players |
| IPL Auction: ten teams bid ₹50 crore each for 200 real IPL players in a random order (the computer runs the teams nobody plays), then you and your friend play a best-of-5 series decided by the players' real IPL batting and bowling numbers. Or play alone against 9 computer teams | Auction, 1 or 2 players |
| Memory Match: flip cards to find pairs (with Malayalam names on the cards) | Turn-based |
| Word Guess: one sets a secret word, the other guesses before the lamp goes out | Turn-based |
| Tic-Tac-Toe | Turn-based |
| Ultimate Tic-Tac-Toe | Turn-based |
| Four in a Row | Turn-based |
| Checkers | Turn-based |
| Dots and Boxes | Turn-based |
| Pallanguzhi (പല്ലാങ്കുഴി): the traditional pit-and-seed game | Turn-based |
| Aadu Puli (ആടുപുലി): goats and tigers | Turn-based |
| Kazhutha (കഴുത): the Kerala card game. Follow suit or cut (vettu); the last one holding cards is the Kazhutha. You and a friend play with 2, 3 or 4 computer players, or on your own, at Easy, Medium or Hard. Can be shown in English or Malayalam | Cards, 1 or 2 players |
| Vadamvali (വടംവലി): the Onam tug of war | Real-time |

Every room keeps score across rounds, and the player who starts swaps each round. The rules for each game are under "How to play" on its page.

## Themes

The 🎨 button at the top of every page picks one of eight themes: Classic (the original Kerala look), Modern, Retro, Simple, Jazzy, Complex, Beautiful and Elegant. Each theme has its own colours, fonts and layout touches, and its own way of celebrating:

| Theme | Win gift | Effects | Good-move cheer |
|---|---|---|---|
| Classic | 🏆 | gold confetti | "Superb!" |
| Modern | 🏅 | burst of colourful shapes | "Big play" |
| Retro | 👾 | pixel explosion, "HIGH SCORE!" | "COMBO x3" |
| Simple | a tick | none | "Good move" |
| Jazzy | 🥳 | party poppers, emoji and balloons | "🔥 x3 On fire!" |
| Complex | 💠 | fireworks | "STREAK x3" |
| Beautiful | 💐 | falling petals and hearts | "Wonderful!" |
| Elegant | 🥂 | gold glitter, champagne toast | "Encore, ×3" |

Winning a round opens a gift box with the theme's prize. Losing or drawing shows a short encouraging message that goes away by itself. Good moves get a cheer over the board, and several in a row show a streak. Good moves are a pair found, a box closed, a capture, seeds won, a small board won, a goat caught, a letter found or a film guessed. People watching a room don't get celebrations. Sounds are off until a player turns them on in the theme chooser. With "reduce motion" set on the device, the effects stay still.

The choice is saved in the browser. For a signed-in player it is also saved in their account, so it follows them to other devices.

## Try it on your computer

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Until Firebase is set up, the site runs in **test mode**: rooms only work between tabs of the same browser, so open the room link in a second tab to play both sides.
Once Firebase is set up, add `?local=1` to the address (<http://localhost:8000/?local=1>) to use test mode anyway. Test rooms, and single-player games, are kept in the browser for two weeks.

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

The values in `firebase-config.js` are meant to be public: they identify your project, and the database rules decide what can be read or written. The rules only allow access to game rooms, and moves can be added but never changed. Each signed-in player's own records (their game list and scores) can only be read and written by that player.

### Switch on sign-in (optional, about 2 minutes)

Signing in is optional for players. A signed-in player can carry on an unfinished game from any phone or computer, and gets a dashboard of games played, won, lost and drawn against each friend. Players sign up with an email address and a password. Until sign-in is switched on, the **Sign in** page shows "This way of signing in isn't switched on yet".

1. In the Firebase console open **Build → Authentication** and click **Get started**.
2. On the **Sign-in method** tab, add **Email/Password** (turn on the first switch only, not "Email link") and click **Save**.
3. Publish the latest [`database.rules.json`](database.rules.json) again (Realtime Database → **Rules** → paste → **Publish**). It has the rules for players' own records and their chosen theme.

Sign-in with Google is built but switched off. To offer it later: turn on **Google** on the same **Sign-in method** tab, add your site's domain (for example `harikrish-1729.github.io`) under **Authentication → Settings → Authorized domains**, and set `GOOGLE = true` at the top of [`js/me.js`](js/me.js). Google sign-in doesn't work inside the WhatsApp or Instagram in-app browsers; the sign-in page then tells players to open the site in Chrome or Safari, or to use email instead.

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
- Kazhutha's computer players play inside the game's rules (`js/games/kazhutha.js`): after each move, the rules play the computer's cards until it's a person's turn. Every browser works out the same table, so no extra data is stored. The computer only uses its own cards and what has been played. Easy often plays any card, Medium plays carefully, and Hard counts the cards still out and guesses when a vettu is coming.
- IPL Auction's computer teams also bid inside the game's rules (`js/games/ipl/engine.js`), worked out from the room's seed alone, so every browser sees the same auction. Each team has its own leanings and moods that shift as the auction goes on; some players set off a bidding war, some go cheap, and a team may jump the price or come in just as the hammer falls. The teams know the whole list, so they hold back for the better players still to come. The rules settle each player at once; the page then plays the bids out one at a time ("Show each bid" turns this off). With a friend each person has 25 seconds to bid or pass; a friend whose time runs out twice in a row is put on auto-bid until they come back, so the other person isn't kept waiting.
- IPL Auction's player numbers are real IPL career stats worked out from ball-by-ball data from [Cricsheet](https://cricsheet.org) (2008–2026), used under its ODC-By licence. Every player in the pool has played at least 10 IPL matches. `js/games/ipl/players.js` is generated: don't edit it by hand.
- IPL Auction's match rules have versions. Each series keeps the version it started with (`rulesAt` in `js/games/ipl/engine.js`, by the time of the move that started it), so changing the rules never changes a game already under way. Version 2 judges batters on strike rate and average (then highest score), bowlers on economy, strike rate and average, keepers on catches and batting, and gives Marquee and Set A players a small big-match edge.
- Vadamvali, the real-time game, also shares each player's tap count live. The first player's browser decides the winner and records it, so both screens agree.
- If you close the tab and open the room link again on the same device, you get your seat back. A signed-in player gets their seat back on any device, and finds the game under **Continue playing** on the home page.
- Games with options (Guess the Movie, IPL Auction, Kazhutha) show a setup screen first. The choices are saved as the room's first move. A guest's single-player game stays in their browser and never touches the database; a signed-in player's is saved online so it can be carried on anywhere.
- When a game ends, each signed-in player's browser saves the result (won, lost, drawn, or the points in a solo quiz) under their own account. The dashboard (the name in the top corner) adds these up per friend and per game.

## Project layout

```
index.html               page shell
css/style.css            Classic theme and the styles for each game (colours come from CSS variables)
css/themes.css           the other seven themes
css/fx.css               theme chooser, win gift, encouraging messages and cheers
js/theme.js              theme list, saving the choice, and the theme chooser
js/celebrate.js          each theme's celebrations and words
js/sound.js              each theme's sounds (made in the browser, no sound files)
js/app.js                home page, rooms, invites, scores
js/rooms.js              reading a room: settings, seats, and the game rebuilt from its moves
js/account.js            optional sign-in (Firebase Authentication; test-mode accounts in the browser)
js/me.js                 sign-in page, dashboard, and the "Continue playing" list
js/firebase-config.js    your Firebase settings (empty = test mode)
js/net/                  firebase.js (online) and local.js (test mode and single-player games)
js/games/                one file per game, listed in js/games/index.js
js/games/movies/         Guess the Movie: the game (index.js), the Malayalam films (ml.js) and the Tamil films (ta.js)
js/games/ipl/            IPL Auction: the game and its screens (index.js), the auction and match rules (engine.js) and the 200 players (players.js)
js/games/ml-words.js     the site's words in Malayalam, for games that can be shown in Malayalam
database.rules.json      Firebase security rules
```

## Adding a game

Create `js/games/<name>.js` exporting an object with `id`, `name`, `icon`, `type`, `blurb`, `rules`, and these functions:

- `init(rng, first)` returns the starting state. `first` is the seat (0 or 1) that moves first.
- `apply(state, move, by)` returns the new state, or `null` if the move isn't allowed.
- `status(state)` returns `{ over, winner, turn }`.
- `render(el, state, ctx)` draws the board. Call `ctx.send(move)` to play a move.
- Optional: `cheer(before, after, seat)` is called after a player's own move. It returns `'nice'` or `'great'` for a good move, `'miss'` for a wrong guess (this ends a streak), or `null`.
- Optional: `options`, the choices on the setup screen. A choice with `need: { key: value }` is greyed out unless that other choice is picked.

Then add it to the list in `js/games/index.js`.

## Adding films to Guess the Movie

Films live in `js/games/movies/ml.js` (Malayalam) and `ta.js` (Tamil). Each one has an id, title, year, a difficulty (`1` easy, `2` medium, `3` hard), clues from trickiest to easiest, and optional other spellings.

Malayalam films are being rewritten in a new style: a Malayalam title and 10 clues, each in English and Malayalam. The comment at the top of `ml.js` explains what each of the 10 clues should be. A game with 5 or 7 clues picks a spread of the 10.

```js
F('narasimham', 'Narasimham', 'നരസിംഹം', 2000, 1, [
  ['riddle', 'He walks out of jail and back into his village…', 'ജയിലിൽ നിന്നിറങ്ങി…'],
  // … 10 clues in all …
  ['cast', 'Mohanlal plays Poovalli Induchoodan…', 'മോഹൻലാൽ പൂവള്ളി ഇന്ദുചൂഡനായി…'],
]),
```

Older films, and all the Tamil films, still have five English clues: `M('id', 'Title', year, tier, [[kind, text], …], [other spellings])`. The setup screen offers 7 and 10 clues only with Malayalam films (those choices carry `need: { lang: 'ml' }`). An older Malayalam film still shows its five in a longer game, and in Malayalam mode its clues show in English.

Only add films people know for something: a star, a famous song, a twist, a record. Keep the title's words out of every clue but the last, and keep names of the cast and crew out of the first six.

To add another language, create a file like `ta.js` in the same shape, add it to `LANGS` in `js/games/movies/index.js`, and remove `disabled: true` from that language in the game's `options`.
