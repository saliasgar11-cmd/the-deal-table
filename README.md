# The Deal Table

A single-player corporate raider game. You run a $20M fund for 10 years (120 months) and try to reach $150M with your name intact.
It has a cast of eight who remember what you do, five chapters, and nine endings that name the people and the decisions that mattered.
All people and companies are invented.

## Play

Open `index.html` in Chrome or Chromium. No install, no server, no network. The game saves itself after every move.

A decision is waiting the moment the page opens (Marrick's chapter card). Time only passes when nothing needs you: it runs on its own
until the next card arrives (or press Space). A full game is about 100 cards and 15 or more set pieces, roughly 45 to 75 minutes.

Keys: Space continue, 1-9 choose, J/K move through the inbox, M market, Y empire (scorecard), H holdings table, L ledger, Esc close.
The small **i** beside a title or choice explains it. It opens on hover, on keyboard focus and on a tap, and closes on Escape or when you move away. Pressing it never plays anything.

![A chapter opening](docs/02-chapter-opening.png)
![A board meeting](docs/05a-board-opening.png)
In a duel: 1 2 3 raise, F last and best, B bluff, P probe, W walk, D deal debt.
In a meeting: 1-5 director, L listen, P J N G S C T R arguments, V vote, X leave.

### The five chapters (two years each)

The chapter and its goal are on screen all the time (under the top bar). Missing a goal never ends the game; it changes what people say and how it ends.

1. **Small Change** (years 1-2). Reach $25M and control a company. Marrick opens, Kest invites you to lunch, Farrow wants an interview.
2. **The Boom** (3-4). Reach $40M and control a company. Quist offers cheap money, the Lindqvists pitch a roll-up, Abara writes to every fund, Ines Brannock's board is open to someone with a record.
3. **The Crunch** (5-6). The credit crunch is forced at month 48 whatever the market was doing. Come out richer than you went in. The Lindqvists fall, Brannock's mill is in trouble, Hale-Okoro appears at the end.
4. **The Hostile Years** (7-8). Reach $85M, keep a company, keep your word. Kest declares war, Hale-Okoro bids for what you own.
5. **Last Deal** (9-10). Reach $150M with reputation 50. Farrow's profile runs, Marrick steps back, Kest and Hale-Okoro make their last offers.

Each chapter starts with an opening card and ends with a closing card that reacts to what you did (goal met, layoffs, broken promises, cash held).

### The cast, and where you meet them

- **Odile Marrick** (mentor): chapter cards. Coaches in one line the first time something happens (first tip, first duel, first board, first loan), then steps back at year 6.
- **Teodor Quist** (banker): the bank talks. His terms move with trust: a margin call, a broken promise, heavy debt loading or an intro from Marrick change rate and covenant, and he says why.
- **Aurelio Kest** (predator, wide range, hard to read), **Verity Hale-Okoro** (accountant, tight ceiling, rarely bluffed), **the Lindqvist Brothers** (they argue, they fold to a big jump): the rivals in bidding duels, each with their own tells and lines.
- **Nell Farrow** (journalist): one of the four tip sources (her record counts in the trust ledger) and she writes headlines about you.
- **Ruth Abara** (regulator): opens an inquiry when your pattern earns one (takeover pace, layoffs, debt loading, leaks, hostile hints). Heat above 70 means a hearing.
- **Ines Brannock** (founder who will not sell): Brannock Steelworks. Her board votes on your record of promises kept. You cannot win it without them.

### What the game remembers

Memory is shown on screen, in her or his own words, at the start of the set piece it changes.

- Layoffs: a Labour rep at the next board starts hostile and quotes the number.
- A broken promise: the chair wants it "in the minutes"; Quist prices it; Brannock's board closes.
- Debt loaded to pay yourself: a safety-minded director distrusts you.
- A bluff in a duel: Kest raises harder from then on, and his bluff defence goes up.
- Promises kept: every director starts a little warmer; Brannock's board opens.
- A margin call: Quist's next covenant trips earlier and costs a point more.
- Who you sold to, who you refused, who you bailed out: Hale-Okoro, Kest and the Lindqvists open duels softer or harder.

### Set pieces

- **Bidding duel**: six rounds, raise 3/6/10%, last and best, bluff, probe, walk away. Tells are noisy.
- **Board meeting**: five named directors, three votes needed. Listen, argue what each one cares about. Promises become vows you can break later, at a cost.
- **Bank talks**: amount, rate and covenant, three failures and Quist walks.
- **Running a company**: yearly review (cut, invest, sell a division, load debt, sell, leave). Every choice sends something back months later.
- **Story scenes** arrive as inbox cards with real consequences. Several lead straight into a set piece: lunch with Kest ends in a club deal or a duel; Quist's cheap money opens bank talks; Brannock opens a board meeting; the crash lets you walk into a frightened board.

### Paying for a deal

A board meeting or a duel can be paid three ways, chosen on the screen with the cost and the risk written on each button:
**pay now** (all cash at closing), **half later** (half now, the rest plus 8% in 12 months; miss it and you break your word and the sellers take shares back), or
**a favour** (a friend with trust 2 or more among Marrick, Quist, Kest, Hale-Okoro and the Lindqvists covers 40%; you owe 112% in 24 months and some trust is spent).
A meeting that cannot be funded in at least two ways never opens, and the card that leads to it says why. The bank always offers a second way to sign: for half the amount, with no fee.

### A rival's offer for a company you hold

When a rival tables an offer for a company where you hold shares, the card gives three choices, each with the exact figure it will pay:

- **Sell now**: certain cash today for your whole stake, 2.5% under the offer, fee included.
- **Wait**: the full offer in 2 months, with a stated risk that the bid collapses and the shares fall back (10% to 23%: higher in a downturn or when Kest or the Lindqvists are bidding). Ignoring the card means waiting.
- **Contest**: opens a bidding duel; the card names the price to beat.

While you wait, the holding shows "Offer pays in N months", no second card is made for the company, you cannot buy more of it, and nobody can approach it. You may sell part of the stake meanwhile; the payout then covers only the shares you still hold. A pending offer survives save and load. When it pays or collapses a message gives the dollars received against your cost, or what the shares are now worth. Over 720 simulated offers, waiting is worth about 0.7% more than selling on average, and selling has the higher expected value in about a quarter of offers. Offers for companies you do not hold work as before.

### Holdings and the scorecard

- **Holdings** (right side): every position, biggest first, in a scrolling list. Each row shows the ticker, a control chip, your stake, your average price paid (fees included), the price now, the value, and the gain or loss in dollars and percent. A total line sits under the list. Click a row (or Tab to it and press Enter) for shares, total cost, average price, unrealised gain, dividends received, gain on shares already sold and total return including dividends. Key H opens every holding in one table.
- **Deal debt is not your cost.** When a takeover loads debt on the company, your average price counts only the cash you paid. The detail view shows "Your cash in" and "Deal debt on the company" separately.
- **Empire, key Y** shows one company open at a time with a verdict and three numbers (your return, operating profit, net debt over operating profit); the others are single rows that open in place. "Show the detail" opens the full scorecard: the figures on the day control was taken against now, with the change. Operating profit is revenue times margin (the model has no depreciation, so it is not EBITDA). One line says whether the company is better or worse run than when you bought it.
- **Where the return came from**: your return from the cash you paid to today, starting with the day-one cost of the deal (the premium and the deal debt on the share price). The total equals the holding's total return. It is the change in the value of your stake plus dividends, split into profit growth, the multiple the market pays (enterprise value over operating profit), the change in net debt, dividends received, and "other" (shares you bought, sold, had retired or issued). The parts add up to the total exactly.
- A baseline is recorded whenever you gain control, by any route (agreed takeover, bidding duel, board vote, tender offer, a story scene, any other way control appears). It is dropped when you lose control, sell or the company is taken private or goes bust. After a merger the surviving company gets a fresh baseline from the merger.
- Dividends are counted per position (ordinary, special and recapitalisation payouts) and are kept when you sell part of a holding, because the cash was already paid. Realised gain on partial sales is tracked the same way. Average price is unchanged by a partial sale; a share consolidation raises the average price with the share price; a merger adds the two costs.
- Older saves still load (save version unchanged). Positions and controlled companies without the new fields start tracking from the month you load, and the screen says "Tracking since <date>".

### Save files

A save loaded from a file or from the browser's storage is checked before anything is drawn: size and shape limits, finite numbers, the type of each known field, and a scene the screen can draw. A bad file is refused with a reason and your current game is kept; a bad stored game is thrown away and a new one starts. All text from a save is escaped before it is drawn.

### Share prices

Every listed company trades at 1.00 or more and is shown with two decimals. A company that slides below 1.00 consolidates its shares (value unchanged) when nothing is
in play on it. A company in distress may trade below 1.00 and is labelled "distressed" on screen.

### Writing

`voices.js` holds what the eight people say about what you did (layoffs, bluffs, kept and broken promises, margin calls, who outbid you), naming the company and the chapter.
`lines.js` holds the lines for boards, duels, bank talks and cards. Every pool has at least six lines; a line is picked by how often it has been used in this game
(stored in `desk.said`), so lines do not repeat while a fresh one remains and save/load replay stays exact.

### Endings

Nine endings (wiped out, disgraced, the second chair, the survivor, the operator, the steward, the builder, the shark, the heir), decided by net worth against the $150M goal,
what kind of player you were (promises kept or broken, layoffs, leaks), the rivals' wealth, the regulator and a few flags. The ending screen is "the story you wrote":
chapters met or missed, what each of the eight thinks of you in one line, and the two or three decisions that mattered most.

## Tests

```
node test/all.js        # all node tests below
node test/games.js 18   # 288 full games, 16 play styles, invariants after every move, endings and card mix per style
node test/balance.js 40 # 640 games: no lazy or abusive style may reach the goal; informed play must beat them
node test/regress.js    # permanent regression tests, one per bug found
node test/offers.js     # the offer choice: figures equal payouts, pending offers, save/load, expected value over 720 offers
node test/saves.cjs     # hostile and damaged save files in a real browser (needs Playwright); nothing may run, hang or lock the game
node test/scorecard.js  # average price, every route to control, attribution sums, dividends, old saves, and 36 pinned games that must play out exactly as before
node test/sim.js        # original engine bots
node test/raid.js       # original tender-offer bot
node test/winrate.js   # 3,200 games: win rate per play style must stay inside its band
node test/lines.js     # 50 games: no scene line may show more than twice in one game
node test/endings.js   # every ending is reached and names all eight people
node test/play.cjs      # a full game in real Chromium over file://, through the real controls, including a holding row, the Empire scorecard and an old save; shots/*.png (needs Playwright)
```

Invariants checked on every move: no NaN or undefined, cash/loan/holdings never negative, holdings never above shares outstanding,
share counts change only at a takeover and by exactly the retired amount, takeover cash matches the result, no soft lock, `moves()` never lists a move that `act()` refuses,
every card and scene points at a company that still exists, vows only on companies you control, relationships and heat in range, chapter in step with the month,
a proper ending exists when the game is over, saves round-trip through JSON and replay identically, same seed gives the same game.

Bots (16 styles): idle, accept-everything, careful, informed raider, always-max-bid, always-bluff, spam-buy, spam-last-option, spam-bank, follow-every-tip (two variants),
flipper, debt-loader, random fuzz, the story abuser (bluffs every duel, wins boards with promises and breaks every one, takes the greediest choice in every scene) and the saint
(honest duels, promises everywhere, keeps every one, the decent choice in every scene).

## Known limits

- Balance comes from bots, not people. Over 200 games each, the informed bot reaches the $150M goal in about a third, and the bot that keeps every promise in a little under a third. A person may do better or worse.
- Card mix is measured on bots. Tips, story cards, bank/margin, own-company cards and deals each sit at roughly 10 to 28 percent for careful, raider and saint styles; a player who controls many companies sees more own-company cards.
- The time estimate (45 to 75 minutes) is derived from card counts, not from a stopwatch.
- Brannock's board is only winnable with promises kept 24 months. The first chance is chapter 2; there are two more.
- Scene text is hand-written and short; several scenes share a template feel. No voice, no sound.
- Not tuned for phones. Tested in Chromium only (Chrome or Chromium); not tested in Safari or Firefox.
- The old tender-offer functions remain in the engine (used by `test/raid.js`); the desk game does not use them.

## Licence

MIT. See `LICENSE`.
