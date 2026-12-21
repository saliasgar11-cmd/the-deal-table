/* The Deal Table: lines for the set pieces and cards. Extends the pools in voices.js.
   One line per row. {name} marks a value the game fills in. Every pool has at least six lines so a scene that comes up often
   does not repeat itself inside one game. Plain words, no real people or companies. */
(function (root) {
  'use strict';
  const V = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./voices.js') : root.DealVoices;
  const pool = (key, text) => { V.P[key] = text.split('\n').map(x => x.trim()).filter(Boolean); };

  // ---------- rivals and friends remember how you treated them ----------
  pool('kest.club', `We were partners once, friend. I will not squeeze you this time.
Partners do not bid each other to the wall. Not on the first round.
Our lunch still counts for something. Today it counts for four percent.
You stood beside me once. I am returning the courtesy, once.
I remember who shared a table with me. Do not make me forget.
Old partner, new bid. Do not read too much into the discount.`);
  pool('kest.refused', `You turned me down at lunch. I have a long memory.
You said no to me once, friend. I am charging for it now.
I asked nicely. You declined. Now I ask expensively.
People who refuse me pay a premium. It is a policy.
No is a word you used on me. I kept it.
You are an independent man. It is going to cost you.`);
  pool('hale.refused', `You refused my offer. My model says you pay more now.
You declined me once. The model has a term for that: stubbornness, priced.
I do not hold grudges. I hold probabilities, and they favour me.
Your refusal changed the forecast. Everything costs a little more.
I offered a fair price and you said no. The next price is not the same.
The model said you would refuse. It also said you would regret it.`);
  pool('hale.sold', `You sold to me at a fair price. I will return the courtesy.
You are a counterparty who can be priced. I like that. Discount applied.
Our last trade was clean. I trade cleanly with clean traders.
You took my money and kept your word. I will take a smaller margin.
A fair seller earns a fair buyer. Today that is me.
The model rates you reliable on price. It is a compliment.`);
  pool('hale.overpaid', `You overpaid last time. My model expects it again.
Last deal you chased the price. I intend to let you.
People who overpay once tend to repeat. The data is clear.
I am not going to bid against your pride. I am going to wait for it.
Overpaying is a pattern with a long tail. I can be patient.
You paid well over fair value before. I am betting on a sequel.`);
  pool('lind.bailed', `We owe you! We will not fight hard!
You saved us! Take the company for less! Not a lot less! A little less!
Brother, he bailed us out! Shake his hand! Both hands!
You lent when nobody would! We lend back now! A discount!
Herring for you at Christmas! And a softer bid today!
We have not forgotten the bridge! We never will! Take it!`);
  pool('lind.leaked', `You told the paper our debt! We want this one!
You leaked on us! We leak back! With a higher bid!
Brother, remember the Ledger story? Raise it! Raise it!
You hurt us in print! We hurt you at the table!
A friend would not have told Farrow! A friend! We will bid hard!
The Ledger story cost us a bank! This one will cost you a company!`);

  // ---------- directors who have heard about you (shown as: Name (role): "...") ----------
  pool('director.layoff', `I read about the layoffs. {n} of them. Why trust you with {target}?
You have ordered layoffs before. I answer to the people at {target}.
Every layoff you ordered is in a file on my desk. I want to know what {target} gets.
I am told you order layoffs and then smile. {target} has families too.
After those layoffs, show me a company you kept whole, then ask for my vote on {target}.
The layoffs you ordered left people still looking for work. Is {target} next?`);
  pool('director.broken', `You gave your word and took it back. I want that in the minutes.
You gave your word once and it was cheap. I want that on the record.
You gave your word before and broke it. I will not vote for that man twice.
You gave your word, and it was the cheapest I have heard this year.
You gave your word last time. I have read what you did with it.
You gave your word, then took it back. I will take your offer. I will not take your word.`);
  pool('director.debt', `You loaded a company with debt to pay yourself. I have read the filing.
A dividend funded by loans is a dividend funded by the staff. I have seen it.
You borrow against what others built. Tell me how {target} is different.
Leverage is a tool, and you used it as a lever. Explain.
I know how your last recap ended. Tell me how this one ends differently.
My pension fund cannot hold paper that behaves the way yours did.`);
  pool('director.kept', `Word has got round that you keep your promises. Every director starts a little warmer.
Your name comes up as the one who does what he says. It helps.
People say you honoured every promise. We will see whether it holds.
The trade says you pay what you owe. That buys you a hearing.
We checked your references. They all say you kept your word. That is unusual.
You arrive with a name for straight dealing. Do not spend it carelessly.
Your references are warm. Several mention a promise you kept.
Word is that you honour what you sign. That earns you a fair hearing here.`);

  // ---------- the bank (Quist) ----------
  pool('bank.sheet', `Quist slides a term sheet across: {amt} at base plus {pts} points, forced sale at {trig} of your limit, 1% fee.
Quist opens a folder. {amt}, base plus {pts} points, and a forced sale if the loan reaches {trig} of the limit. Fee 1%.
"The facility, as drafted," Quist says. {amt} at base plus {pts} points. Forced sale at {trig}. One percent to sign.
Quist reads the terms out loud, as he always does: {amt}, base plus {pts} points, covenant at {trig}, fee 1%.
A term sheet arrives before the coffee. {amt}. Base plus {pts} points. Covenant {trig}. Fee 1%.
Quist taps the page. {amt} at base plus {pts} points. If the loan passes {trig} of your limit, the bank sells. Fee 1%.
The draft is short. {amt}, base plus {pts} points, covenant at {trig} of your limit, 1% fee. Quist waits.`);
  pool('bank.rate.ok', `Quist sighs and takes half a point off.
"Half a point," Quist says, as if it hurt. He writes it in.
Quist crosses out a number and writes a smaller one. "Do not tell the others."
"Fine. Half a point. The committee will ask me why."
Quist looks at the ceiling for some time, then nods. Half a point comes off.
"A small concession," Quist says. "Please do not call it a precedent."
Quist strikes half a point from the rate with the air of a man giving blood.`);
  pool('bank.rate.no', `Quist shakes his head. "That is the rate."
"The rate is the rate," Quist says, and turns the page.
Quist does not look up. "No."
"My committee set that number. I only carry it."
Quist smiles with great patience. "I admire the effort. The rate stands."
"If I moved it for you, I would move it for everyone." Quist moves nothing.
Quist taps the line. "This is where the rate lives. It is not moving out."`);
  pool('bank.more.ok', `Quist adds a quarter of your room to the line.
"A little more, then," Quist says, and raises the figure.
Quist consults a second page and increases the amount. "Do not make me regret it."
"The committee tolerates a larger line today," Quist says. He writes the new number.
Quist adds to the facility with the manner of a man adding sugar to a bitter drink.
"More," Quist says. "I will pretend it was my idea."
Quist grants a larger line and looks at the clock.`);
  pool('bank.more.no', `Quist: "Credit committee will not go further."
"The amount stands," Quist says. "Your book does not support more."
Quist shakes his head. "I could ask. They would say no. I prefer not to ask."
"Not today," Quist says. "Ask me again when the book has grown."
Quist closes the folder halfway. "That is the line. The whole line."
"More is possible in a better year," Quist says. "This is not that year."
Quist looks pained. "The room is the room. I cannot enlarge it."`);
  pool('bank.loose.ok', `Quist loosens the covenant and adds 0.4 points for the risk.
"I will give you room," Quist says. "It will cost you four tenths of a point."
Quist lifts the forced-sale line a little. The rate climbs to pay for it.
"A looser covenant is a dearer covenant," Quist says, and writes both numbers.
Quist gives you air and charges for the breathing.
"Done. Looser and dearer," Quist says. "Remember it when the market drops."
Quist agrees, adds his four tenths, and underlines them.`);
  pool('bank.loose.no', `Quist: "A covenant is a covenant."
"No," Quist says. "A loose covenant is a failure waiting for a date."
Quist shakes his head. "Not at your size, not in this market."
"I would be lending to your optimism," Quist says. "I do not lend to optimism."
Quist taps the covenant line. "This stays."
"The committee wrote that line in a bad year," Quist says. "It is still a bad year."
Quist looks at you for a long moment. "No. Ask for something else."`);
  pool('bank.tighten', `You offer a tighter covenant. Quist trims the rate.
"A tighter covenant," Quist says. "You are a careful man. The rate falls."
Quist smiles for the first time today and cuts four tenths of a point.
"Gladly," Quist says. He lowers the rate and raises the covenant line.
Quist writes quickly. A tighter covenant, a cheaper rate, a happier banker.
"That is how it is done," Quist says, and trims the margin.
You offer to be watched more closely. Quist is pleased and shows it with a number.`);
  pool('bank.pull', `Quist pulls the offer: "We are done."
Quist closes the folder. "I think we are finished here."
"I am afraid the committee has lost patience," Quist says, and stands.
Quist caps his pen. "No more today. Perhaps in a few months."
"You have asked for too much," Quist says. "The offer is withdrawn."
Quist rises, buttons his jacket, and leaves you with the empty table.
"That is all," Quist says. The door closes softly behind him.`);
  pool('bank.walk', `You close the file.
You push the term sheet back across the table and stand.
You thank Quist and take nothing.
You leave the folder on the table, unsigned.
You tell Quist you will manage without the line, and go.
You let the offer sit where it is and leave.
You decide the money is not worth the terms and say so.`);
  pool('bank.open', `Quist opens the file.
Quist is already at the table when you arrive.
Quist offers coffee, and then business.
Quist has the paperwork ready. He always does.
The banker adjusts his glasses and begins.
You take the chair opposite Quist. He does not look up yet.
A clerk shows you in. Quist is reading the last page first.`);
  pool('bank.signed', `Signed: {amt} at base plus {pts} points. Forced sale if the loan passes {trig} of your limit. Fee {fee}.
You sign for {amt}. Base plus {pts} points, forced sale at {trig}, fee {fee}.
The ink dries on {amt}. Rate base plus {pts} points, covenant {trig}, fee {fee}.
{amt} lands in your account. Base plus {pts} points, covenant {trig}, fee {fee}.
Quist stamps the page: {amt}, base plus {pts} points, forced sale at {trig}, fee {fee}.
Deal done: {amt}, base plus {pts} points. The bank sells if your loan passes {trig} of the limit. Fee {fee}.
You take {amt} from the bank. Base plus {pts} points, covenant {trig}, fee {fee}.`);
  pool('bank.signedHalf', `Signed for half: {amt} at base plus {pts} points. No fee on the smaller line.
You take the smaller line: {amt}, base plus {pts} points, and Quist waives the fee.
Half the facility, no fee: {amt} at base plus {pts} points.
{amt} signed, base plus {pts} points. Quist waives his fee for the smaller sum.
The smaller line, {amt}, goes through at base plus {pts} points without a fee.
You sign half: {amt}, base plus {pts} points, no fee. Quist approves of caution.
You take {amt} and leave the rest of the room unused. No fee.`);
  pool('bank.pulled', `You pushed too hard. The bank pulls the offer and will not return for four months.
The bank has lost patience and withdraws. It will not talk to you for four months.
Too many asks. The offer is gone and the door stays closed for four months.
Quist leaves and the offer goes with him. Four months before he will take your call.
You asked once too often. The bank is out for four months.
The facility is withdrawn. Do not call the bank for four months.
The talks collapse. The bank will not see you for four months.`);
  pool('quist.call.plain', `Quist: "Your book has grown. I can offer you a facility of up to {room}. Terms are open. Shall we talk?"
Quist: "I have room for you: up to {room}. The terms can be discussed. Will you sit?"
Quist: "My committee would extend as much as {room} against your holdings. Interested?"
Quist: "There is a line of up to {room} available. I would like to hear what you want from it."
Quist: "The bank can lend up to {room}. I am calling before somebody else does."
Quist: "Up to {room}, on terms we can negotiate. Come by when you have an hour."
Quist: "There is room for a loan of up to {room}. I would like to hear what you have in mind."
Quist: "Up to {room} is available, subject to terms. Do come in."`);
  pool('quist.call.trust', `Quist: "You pay on time. I can offer you up to {room}. Terms are open. Shall we talk?"
Quist: "Clients who pay on time deserve a call. Up to {room}, on terms I think you will like."
Quist: "My committee asked about you, and for once the answer was easy. Up to {room}."
Quist: "I can offer up to {room}. I would not say that to most people."
Quist: "Your record speaks for you. Up to {room}, open terms. Come in."
Quist: "I have lent to worse men for more. Up to {room} is yours to discuss."
Quist: "For you, up to {room}, and I will keep it short. Come by."
Quist: "The committee likes your record. Up to {room}. Shall we say Thursday?"`);
  pool('quist.call.margin', `Quist: "My committee remembers the margin call. I can still offer you up to {room}. Terms are open. Shall we talk?"
Quist: "After the forced sale, the committee is wary. Up to {room} is still on the table."
Quist: "I can offer up to {room}, with the covenant tighter than it was. You know why."
Quist: "The committee has not forgotten. It has, however, agreed to up to {room}."
Quist: "Up to {room}, and a firmer covenant. History is history."
Quist: "I am allowed to offer up to {room}. I am not allowed to forget the afternoon the bank sold your shares."
Quist: "Up to {room}, on a tighter covenant. The committee insists on remembering."
Quist: "Despite the forced sale, there is room: up to {room}. Do not make me defend that."`);
  pool('quist.warn', `Quist writes: your loan of {loan} is {pct} of what it will lend against your holdings. At {trig} it sells your shares for you, at a discount.
Quist writes: the loan is {loan}, which is {pct} of your limit. The bank sells your shares at {trig}, at a discount.
A note from Quist: {loan} borrowed, {pct} of the limit. Past {trig} the desk sells for you, below the market.
Quist writes, briefly: {loan} against a limit that is {pct} used. The forced sale starts at {trig}.
Quist, again: your loan stands at {loan}, {pct} of the limit. The bank sells at {trig}.
Quist sends a warning. {loan} outstanding, {pct} of your room. Beyond {trig} the bank sells your holdings at a discount.
A short message from Quist: you owe {loan}, {pct} of the limit. At {trig} the bank acts without asking.`);

  // ---------- boards ----------
  pool('meet.scene', `The boardroom smells of coffee and old paper.
Five chairs, one long table, and a pitcher of water nobody touches.
The directors are already seated when you come in.
A clerk closes the door. The room goes quiet.
The board has put you at the foot of the table.
Rain on the glass. Five directors, each with a folder.`);
  pool('meet.ask', `Five directors, three votes. Name your price, then work the room.
You need three of the five. Set the offer first, then talk to each of them.
Three votes carry it. Choose your price, then decide who to listen to.
Three yes votes and you are in. Start with the price.
The rule is simple: three of five. The offer comes first.
Win three of the five. Set your price, then use your four moves wisely.
Five voters, three needed. Open with a number.`);
  pool('meet.friendly', `The founder has spoken for you.
The founder rang the chair ahead of time.
The founder has put in a good word.
The founder asked the board to hear you out.
The founder is sitting at the back, nodding.
The founder vouched for you at breakfast.`);
  pool('meet.desperate', `The board is desperate.
The directors know the lenders are at the door.
Nobody here has slept much.
The board needs a buyer and everyone knows it.
The directors are tired and short of options.
The room is quiet in the way of people who are running out of time.`);
  pool('meet.open', `You open at {pct} over the market: {px} a share.
Your opening is {pct} above the market, at {px} a share.
You table {px} a share, {pct} over where it trades.
The number you give them is {px} a share. That is {pct} above the market.
You offer {px} a share, a premium of {pct}.
Your opening offer: {px} a share, {pct} over the market.
You name {px} a share, which is {pct} over the market.`);
  pool('meet.open2', `The directors shuffle their papers.
Nobody speaks for a moment.
One director writes the number down twice.
The chair looks at the others and says nothing.
A pen taps against the table.
Somebody coughs. Somebody else checks the time.
The directors look at each other, and then at you.`);
  pool('meet.good', `{name} leans in. "Now that is a position."
{name} sits up straighter. "That I can work with."
{name} puts down the pen. "Go on."
{name} nods, and this time means it.
{name} looks relieved. "At last, someone who listens."
{name} smiles for the first time. "That is the right answer."`);
  pool('meet.ok', `{name} nods slowly.
{name} makes a note.
{name} weighs it and says nothing yet.
{name} tilts a hand from side to side. "Perhaps."
{name} listens politely.
{name} writes one word and underlines it.`);
  pool('meet.flat', `{name} gives nothing away.
{name} looks at the ceiling.
{name} might not have heard you.
{name} folds their hands and waits for you to continue.
{name} stares at the table.
{name} keeps a perfectly still face.`);
  pool('meet.bad', `{name} frowns. That landed badly.
{name} sits back and crosses their arms.
{name} makes a small, unhappy sound.
{name} says, "I hope you did not mean that."
{name} pushes the folder away.
{name} glances at the chair. The look says plenty.`);
  pool('meet.argue', `You tell {name}: {arg}.
You say to {name}: {arg}.
To {name}, you put it this way: {arg}.
You turn to {name} and say: {arg}.
{name} gets the same line from you: {arg}.
You lean toward {name}: {arg}.`);
  pool('meet.raise', `You raise the offer to {px} a share. Pens move.
The offer goes up to {px} a share. The directors take notes.
You lift your price to {px} a share. A few heads turn.
{px} a share is the new figure. The room stirs.
You sweeten the offer to {px} a share. That gets attention.
Your new price is {px} a share. Someone whistles softly.`);
  pool('meet.leave', `You gather your papers and leave.
You thank the chair and walk out.
You stand, nod to the room, and go.
You decide you have heard enough and leave the table.
You close your folder and leave without a vote.
You excuse yourself and go.`);
  pool('meet.vote', `The vote: {votes}.
The chair calls it. {votes}.
Hands go up, or they do not. {votes}.
Ballots in. {votes}.
The count: {votes}.
The result: {votes}.`);
  pool('meet.won', `The board backs you {yes} to {no}.
{yes} to {no}: the board is yours.
It carries, {yes} to {no}.
The chair reads the count: {yes} for, {no} against. You are in.
{yes} votes for you and {no} against. The room empties slowly.
You win the room {yes} to {no}.`);
  pool('meet.lost', `Only {yes} of 5 votes. The board will not hear you for six months.
{yes} of 5: not enough. Come back in six months.
You get {yes} of the five. The door closes for six months.
Short by {short}. The board will not receive you again for six months.
The count is {yes} of 5. The chair thanks you coldly. Six months.
{yes} votes. You needed three. The board will not talk to you for six months.`);
  pool('meet.leftNoOffer', `You leave before making an offer.
You walk out without naming a price.
You leave the table before the offer is on it.
You decide not to bid and leave the room.
No price named. You gather your things and go.
You step back from the table without an offer.`);
  pool('meet.listen', `{name} ({role}) says what matters: {care}.
{name}, the {role}, tells you plainly: {care}.
{name} ({role}) lays it out on the table: {care}.
{name}, sitting as {role}, speaks first: {care}.
As {role}, {name} cares about one thing: {care}.
Asked directly, {name} ({role}) says: {care}.
{name} ({role}) leans back. "What I care about is {care}."
{name}, the {role}, wants one thing above the rest: {care}.
{name} ({role}) puts it simply: {care}.`);

  // ---------- duels ----------
  pool('duel.open', `{rival} stands at {px} a share. The room is quiet.
{rival} has the floor at {px} a share. Nobody else speaks.
The bid on the table is {rival}'s, at {px} a share.
{rival} sets the pace at {px} a share and waits.
{px} a share is {rival}'s number. It is your move.
{rival} opens at {px} a share and folds both hands.
{rival} is ahead at {px} a share. The clock starts.
{rival} is first with {px} a share. The others wait.
{px} a share is already on the table from {rival}.
{rival} has started at {px} a share. Your turn comes soon.`);
  pool('duel.bid', `You bid {px}.
You answer at {px}.
You put {px} on the table.
Your bid: {px}.
You come back at {px}.
{px} is your number.
You raise to {px}.
A bid of {px}.
You make it {px}.
{px}, you say.
You push the bid to {px}.
Your number is now {px}.
You top it with {px}.
You say {px} and wait.
You offer {px}.
Another step: {px}.
{px}, and you lean back.
You nudge it up to {px}.
You say {px} evenly.
Your hand goes up: {px}.`);
  pool('duel.final', `You bid {px}: "last and best".
You say "last and best" and name {px}.
{px}, and you say it will not go higher.
You put {px} on the table and call it your best offer.
You offer {px}, final, and hold their eye.
"This is my best," you say, and name {px}.
{px} is your last and best. You say so out loud.`);
  pool('duel.bluff', `You bid {px} and say it is your last word.
You name {px} and tell them it is final.
{px}. "That is as far as I go," you say.
You put {px} down and say there is nothing more.
{px}, and you tell them you are finished.
You say {px} is final, whatever the truth is.
You announce {px} as your last word.`);
  pool('duel.counter', `{rival} counters at {px}.
{rival} answers at {px}.
{rival} comes back with {px}.
Back comes {px} from {rival}.
{rival} lifts the bid to {px}.
{rival} says {px} and sits back.
The answer from {rival} is {px}.
{rival} goes to {px}.
{rival} takes it to {px}.
{rival} bids {px}.
{rival} does not hesitate: {px}.
{rival} replies with {px}.
{px} comes back from {rival}.
{rival} raises again, to {px}.
{rival} sees that and offers {px}.
{rival} nods and says {px}.
{rival} writes {px} on the pad.
{rival} will pay {px}.
{rival} says "{px}" without looking up.
{rival} matches and adds: {px}.`);
  pool('duel.walk', `You walk away.
You push your chair back and leave.
You decide it is not worth it and go.
You say "enough" and walk out.
You stand up. The bid stays where it is.
You leave {rival} to it.
You step away from the table.`);
  pool('duel.probe', `Your adviser hears that {rival} tops out near {px}. He has been wrong before.
A contact says {rival} stops around {px}. The contact is not always right.
Word from the corridor: {rival} will not go much past {px}.
Your adviser guesses {rival}'s limit at {px}. It is a guess.
Someone close to {rival} puts the ceiling near {px}. Treat it as a rumour.
Your adviser comes back with {px} as {rival}'s ceiling. He charges for it either way.`);
  pool('duel.callbluff', `{rival} calls the bluff. Word will get around.
{rival} smiles and raises anyway. So much for your last word.
{rival} does not blink. The bluff is called and the room notices.
{rival} laughs once, quietly, and keeps bidding.
"Last word?" {rival} says. "Of course." The bid goes up.
{rival} reads you correctly. Word of this will travel.`);
  pool('tell.kest.strong', `Kest answers before you finish speaking.
Kest does not look at his phone. He is not bothered.
Kest smiles and orders another coffee.
Kest says "Is that all?" before the sentence ends.
Kest leans back as if the chair were his.
Kest hums to himself.`);
  pool('tell.kest.weak', `Kest steps out to take a call. He is gone a while.
Kest checks his watch twice.
Kest finishes his coffee slowly and says nothing.
Kest rubs his jaw, which he never does.
Kest asks for the figure to be repeated.
Kest says "We shall see" in a quieter voice.`);
  pool('tell.hale.strong', `Hale-Okoro does not look at her notes.
Hale-Okoro answers without a pause. The model has already run.
Hale-Okoro closes the folder and keeps her hands on it.
Hale-Okoro says one word: "Higher." She means it.
Hale-Okoro turns a page she did not need to turn.
Hale-Okoro looks bored. That is a bad sign for you.`);
  pool('tell.hale.weak', `Hale-Okoro checks her notes twice before she answers.
Hale-Okoro takes a long moment to reply.
Hale-Okoro runs a number on the side of her page.
Hale-Okoro frowns at the figure, then at you.
Hale-Okoro asks her adviser a short question.
Hale-Okoro says "Hm", which for her is a good deal.`);
  pool('tell.lind.strong', `The brothers agree for once. It takes them no time.
Both brothers nod at the same moment.
The brothers answer in the same breath: "Higher!"
Neither brother argues. That is unusual and worrying.
The brothers shake hands under the table.
One brother says "Yes" and the other says "Yes, exactly".`);
  pool('tell.lind.weak', `The brothers argue in low voices before they reply.
One brother says "No" and the other says "Maybe".
The brothers go quiet and look at their shoes.
A sharp whisper passes between the brothers.
One brother checks the other's arithmetic aloud.
The brothers have to be asked twice.`);
  pool('fold.kest', `Kest shrugs and pushes his chair back.
Kest laughs and holds his palms up. "Yours."
Kest looks at the ceiling and lets it go. "Another day, friend."
Kest raises his glass to you and walks.
"I have bigger fish," Kest says, and goes.
Kest stands, straightens his cuffs, and leaves it to you.`);
  pool('fold.hale', `Hale-Okoro closes her folder. "Not at that number."
Hale-Okoro says "Above my ceiling", and leaves the figure there.
Hale-Okoro stands. "The model does not support it."
Hale-Okoro nods once, as if confirming a forecast, and goes.
"No," Hale-Okoro says. "Congratulations, or condolences. We will see."
Hale-Okoro slides her papers into her bag and is gone.`);
  pool('fold.lind', `One brother wins the argument. They walk.
The brothers lose the argument with each other and so with you.
Both brothers shout "Enough!" and leave in different directions.
The brothers confer, sigh, and throw up their hands.
"Too rich!" one brother says. "Much too rich!" says the other.
The brothers go off arguing about who was supposed to stop.`);
  pool('duel.late', `The clock runs out.
The time is up and the bidding stops.
The last round ends with no further move.
The chair calls time. That is all.
There is no more time. The bidding is closed.
The final bell goes. The bid stands as it is.`);

  // ---------- cards ----------
  pool('priya.scan', `Priya: "Three names that look cheap against what they earn, and where you could afford control. Pick one and I will arrange a meeting with the board."
Priya: "I have three companies worth a look. All of them cheap on earnings, all within your means. Choose one and I will make the call."
Priya: "Three candidates. Each trades below what it earns and each is within reach. Name one and I will set up the room."
Priya: "The screen turned up three that could be yours. They are cheap and they are the right size. Which one?"
Priya: "I narrowed it to three. Good earnings, low prices, affordable control. Pick and I will get you in front of the board."
Priya: "Here are three you can actually afford to run. Pick one and I will open the door."
Priya: "Three on the shortlist this month. Each is cheap for what it earns. Tell me which and I will book the board."`);
  pool('tape.down', `Desk chatter says buyers are leaving and lenders are tightening. Economists will not say so for months.
The desk hears it from three sides: buyers thinning, lenders nervous. The official view is months away.
Traders are quiet and bankers are guarded. The desk thinks the tide has turned. Economists will agree later.
Chatter on the floor: orders are drying up and loans are harder to get. Nobody official will admit it yet.
The desk smells a turn. Buyers have stopped answering. The economists are still optimistic.
Lenders at the desk are cancelling lunches. That has meant trouble before.`);
  pool('tape.up', `Desk chatter says money is coming back. Economists will not say so for months.
The desk hears buyers returning and lenders loosening. The official view is months away.
Orders are picking up and bankers are taking calls again. The economists have not noticed.
Chatter on the floor: bids are coming back and loans are easier. Nobody official will say it yet.
The desk smells a turn upward. Economists will agree later.
Lenders at the desk are booking lunches again. That has meant good news before.`);
  pool('launch.text', `The growth programme has produced a product. Ship now and take the variance, or polish it for six months.
The product is ready, more or less. Launch now and take your chances, or spend six months making it safe.
Your growth programme has something to show. Ship it as it is, or wait half a year and ship a better one.
The team says it is ready. The team always says that. Launch now, or give it six more months.
There is a product on the bench. You can ship today, with a fair chance of a flop, or polish for six months.
The programme has delivered. Release it raw and risk it, or hold it back and refine.`);
  pool('staff.text', `The cost cuts have a price. Two plant heads have handed in notices. A retention deal costs {cost}.
After the cuts, two senior managers have resigned. Keeping them would cost {cost}.
Two plant heads want to leave. A retention package of {cost} might keep them.
The cuts have left a mark: two managers are walking. A bonus of {cost} could stop them.
Two of the people who run the plants have given notice. {cost} would persuade them to stay.
The managers are restless after the cuts. A retention deal at {cost} would settle two of them.`);
  pool('buyer.text', `The buyer says the division was oversold. They want {cost} back.
The buyer of your division is claiming it was misdescribed. They want {cost} returned.
Lawyers for the buyer allege the division was oversold. The demand is {cost}.
The buyer is unhappy. They say the division did not match the sales book and ask {cost} back.
The buyer says you sold them less than you promised. The claim is {cost}.
A letter from the buyer's lawyers: the division was oversold, and {cost} is the bill.`);
  pool('lenders.text', `You loaded {co} with debt. Conditions have turned and the lenders want a meeting. Debt is {debt}.
The lenders at {co} are calling. You added the debt, and now the market has shifted. It stands at {debt}.
{co} borrowed to pay you, and the lenders now want to talk. The debt is {debt}.
The loan you put on {co} is coming due for review. Debt: {debt}. The lenders are uneasy.
The lenders of {co} ask for you by name. The debt is {debt}, and the market is against you.
Conditions have changed since the debt went onto {co}. It is {debt} now, and the lenders want answers.`);
  pool('res.repay', `You repay {amt}.
{amt} goes back to the bank.
You send {amt} to Quist.
You pay down the loan by {amt}.
{amt} is repaid.
You clear {amt} of the loan.`);
  pool('res.ride', `You ride it.
You let it stand.
You decide to wait.
You hold your nerve.
You leave it for now.
You do nothing and hope.`);
  pool('res.pass', `You pass.
You let it go by.
You decline.
Not this one.
You put it aside.
You say no.`);
  pool('res.hold', `You hold.
You change nothing.
You keep to the plan.
You stay where you are.
You leave things as they are.
You wait.`);
  pool('res.letgo', `You let it go.
You let them have it.
You step aside.
You do not contest it.
You leave the field to them.
You let the deal close.
You watch the deal close without you.
You tell them to go ahead.
You let the other side have this one.
You do not stand in the way.`);
  pool('res.sellRepay', `You sell down {name} and repay with {amt}.
You trim {name} and use {amt} to cut the loan.
{name} is sold down and {amt} goes to the bank.
You sell part of {name} and send {amt} to Quist.
You reduce {name} and repay {amt} from the proceeds.
Some of {name} goes and {amt} pays off loan.`);
  pool('res.deploy', `You deploy {amt} into the cheapest three.
{amt} goes into the three cheapest names.
You put {amt} to work across the three cheapest stocks.
You spread {amt} over the cheapest three.
{amt} is invested in the three lowest-priced names.
You buy the cheapest three with {amt}.`);
  pool('res.defend', `You raise {amt} and repay what you can.
Selling a quarter of your listed stock raises {amt}. The loan is paid down.
{amt} comes in from selling listed holdings, and the loan shrinks.
You trim your listed book and raise {amt} to repay the bank.
You sell down for {amt} and clear debt with it.
The desk raises {amt} for you and you repay what you can.`);
  pool('res.tip', `You put {amt} into {name}. Now wait for the claim to play out.
{amt} goes into {name}. The clock on the claim is running.
You buy {amt} of {name} and wait to see if the tip is true.
You commit {amt} to {name}. Only time will say if the broker was right.
{amt} of {name} is yours. The claim has a few months to prove itself.
You back the tip with {amt} in {name}. Now it is a waiting game.
You put {amt} behind the tip on {name} and wait.
{amt} is placed in {name}. Now the claim has to prove itself.`);
  pool('res.retain', `Retention paid: {amt}. The plants keep their heads.
You pay {amt} and the managers stay.
{amt} buys the plant heads another few years.
You settle the retention for {amt}. The notices are withdrawn.
The managers take {amt} and stay at their desks.
Retention costs {amt}. The two resignations are torn up.`);
  pool('res.letleave', `They walk. Margins slip and the shares dip.
The managers go, and the margins go with them.
You let them leave. The plants feel it within weeks.
Two plant heads leave. The shares slide.
Without them, margins soften. The shares dip on the news.
The managers walk out, and the shares drop a little.`);
  pool('res.settle', `You settle for {amt}.
You pay the claim: {amt}.
{amt} goes to the buyer and the matter closes.
You agree to {amt}. The lawyers shake hands.
The buyer gets {amt}. The case ends.
You settle at {amt} and move on.`);
  pool('res.rival.sell', `You sell into the offer for {amt}.
You tender your shares and receive {amt}.
Your stake goes to the bidder for {amt}.
You take the offer: {amt} for your shares.
You accept their price. {amt} is yours.
Your shares are sold into the bid for {amt}.
The rival takes your block and you are paid {amt}.
Your whole holding goes across for {amt}.
You hand over the stake and bank {amt}.
The cheque for your shares is {amt}.
You are out of it, {amt} richer.
You sell the block to the bidder: {amt}.
A clean exit at {amt}.
You let the stake go for {amt}.
The stake is gone and {amt} is in your account.
You close the position against their offer: {amt}.`);
  pool('res.bank.talk', `You put him off.
You tell Quist you will call him back.
You decline the call politely.
You say not now.
You let Quist wait.
You say it is not the right time.`);
  pool('res.scan.pass', `Priya nods. "Next time."
Priya shrugs. "I will bring more next month."
Priya: "No problem. There are always more."
Priya makes a note and leaves.
Priya: "Understood. I will keep looking."
Priya closes her folder. "Another time."`);
  pool('res.review.hold', `You leave {co} alone. A steady hand.
{co} stays as it is. You trust the managers.
You make no changes at {co}.
You tell the board of {co} to carry on.
{co} is left to run itself for now.
You let {co} be. The board is relieved.
You decide {co} is best left alone this year.
No changes at {co}. The board is told to keep going.`);
  pool('res.review.cut', `Costs cut at {co}. Margin should climb over the year. Watch for who leaves.
{co} takes the knife. The margin will improve, and some of the staff may not stay.
You cut costs at {co}. The numbers will get better. The mood will not.
The cost programme at {co} begins. Expect a better margin and some resignations.
At {co} the cuts begin. Savings come soon. So do the departures.
You order cuts at {co}. Margins should rise within the year.
You tell the board of {co} to cut. Margins will rise, and so will the number of empty desks.
Costs fall at {co}. Some of the people who knew how to run it will not stay.`);
  pool('res.review.invest', `{co} commits to growth. In about nine months it will need your call on a launch.
You back {co} with growth capital. A launch decision follows in about nine months.
{co} gets the money to expand. Expect to decide on a launch in nine months.
Capital goes into {co}. A product decision comes in around nine months.
You invest in {co}. A launch call is due in nine months or so.
{co} is funded for growth. Watch for a launch in about nine months.
{co} gets the green light for expansion. A launch decision is due in about nine months.
You fund the growth plan at {co}. Nine months from now it will ask you about a launch.`);
  pool('res.review.sell', `{co} sells a division for {amt}. Revenue falls a quarter; debt falls with it.
A division of {co} is sold for {amt}. Revenue drops by a quarter and debt shrinks.
{co} sheds a division and raises {amt}. It is smaller and less indebted.
You sell a division of {co} for {amt}. The company is leaner by a quarter.
{amt} comes in from the division sale at {co}. Debt is down. So is revenue.
{co} disposes of a division for {amt}. A quarter of revenue goes with it.
{co} sells off a division for {amt}. It is smaller, and it owes less.
A quarter of {co} is sold for {amt}. The debt shrinks with it.`);
  pool('res.hit', `A hit. {co} jumps 10% and growth steps up.
The launch succeeds. {co} gains 10% and grows faster.
It sells. {co} is up 10% and the outlook improves.
A real success. {co} climbs 10% on the news.
The product lands well. {co} jumps and growth picks up.
Customers take to it. {co} gains 10%.`);
  pool('res.flop', `A flop. {co} slips 6%.
The launch falls flat. {co} loses 6%.
It does not sell. {co} drops 6% and the mood sours.
The product misses. {co} falls 6%.
Poor reviews. {co} slides 6%.
The market shrugs. {co} is down 6%.`);
  pool('res.polish', `You polish for six months. Small, safe lift.
You hold the product back and refine it. A modest gain follows.
Six more months of testing. The lift is small and safe.
You delay and polish. Nothing dramatic, but nothing broken.
The extra half-year makes the product safer. The gain is small.
You wait, polish, and ship a small safe improvement.`);
  pool('review.text', `Yearly review of {co} ({sec}). Margin {margin}, debt {debt}, cash {cash}. The board wants a direction. Each choice comes back later.
The {co} board asks for your steer. It is a {sec} company with a {margin} margin, {debt} of debt and {cash} in the bank. Whatever you pick comes back later.
Review time at {co}. {sec}, margin {margin}, debt {debt}, cash {cash}. The directors want to know which way you want it to run.
{co} is up for its yearly look: margin {margin}, debt {debt}, cash {cash}. Pick a direction and live with it. The choice returns in a few months.
The managers of {co} have the numbers ready: {margin} margin, {debt} debt, {cash} cash. They need a direction from you. Every choice has a sequel.
Another year at {co}, a {sec} business. Margin {margin}, debt {debt}, cash {cash}. The board waits for your decision, and the decision has consequences.
{co} sends its annual review. Margin {margin}, debt {debt}, cash {cash}. Tell the board what you want, and expect to hear about it again.
The yearly review for {co} lands on your desk: {sec}, margin {margin}, debt {debt}, cash {cash}. Choose carefully. What you pick will come back.`);
  pool('res.sold', `A buyer pays {px} a share for {co}. {amt} lands in your account.
{co} is sold at {px} a share. {amt} reaches you.
The buyer takes {co} at {px} a share, and you receive {amt}.
You close the sale of {co}: {px} a share, {amt} to you.
{co} goes at {px} a share. Your proceeds: {amt}.
A clean exit from {co}: {px} a share, {amt} paid out.
Papers signed on {co}. {px} a share, {amt} in your account.
The sale of {co} completes at {px} a share. You are paid {amt}.`);
  pool('res.recap', `{co} borrows {amt} and pays it out as a special dividend. Your share is {mine}.
You load {co} with {amt} of new debt and take {mine} as your share of the dividend.
{co} raises {amt} in debt and pays it out. {mine} comes to you.
A special dividend from {co}, funded by {amt} of fresh debt. Your share is {mine}.
{co} takes on {amt} of debt and distributes it. You receive {mine}.
{amt} of new borrowing at {co} becomes a dividend. {mine} is yours.
{co} is loaded with {amt} of new debt, and {mine} lands with you as a dividend.
The board of {co} pays out {amt} borrowed money. Your share: {mine}.`);

  // ---------- the game's own voice for small moments ----------
  pool('res.tipwin', `{broker} was right about {co}. It is up {pct} since the tip.
{co} moved as {broker} said. Up {pct} since the tip.
{broker} called it: {co} is {pct} higher.
The tip from {broker} on {co} came good. Up {pct}.
{co} is up {pct} since {broker} flagged it. The call was right.
{broker} had it right. {co} has gained {pct}.
{co} is up {pct} since {broker} flagged it.
{broker} was right: {co} gained {pct}.`);
  pool('res.tiphalf', `{broker} was half right about {co}. Up a little.
{co} moved a bit in the direction {broker} said. Half a win.
{broker} was partly right on {co}. A small gain.
{co} edged up. {broker} gets half credit.
Not what {broker} promised, but {co} is slightly higher.
{co} rose a little. {broker} was half right.`);
  pool('res.tipbad', `{broker} was wrong about {co}. It is down since the tip.
{co} fell. {broker} was wrong.
The tip from {broker} on {co} was bad. The shares are down.
{broker} missed on {co}. It has dropped since.
{co} slid after {broker}'s tip. The call was wrong.
{broker} was wrong: {co} is lower.`);
  pool('res.lenders.ignore', `Lenders tighten. {co} drops 10%.
The lenders squeeze {co}. The shares lose 10%.
You ignore the lenders and {co} pays for it: down 10%.
{co} is marked down 10% as the lenders lose patience.
The lenders turn the screws at {co}. The price falls 10%.
Ignoring them costs you 10% at {co}.
{co} slides 10% when the lenders tighten.`);
  pool('meet.rivalhears', `{rival} hears the board turned you down.
Word reaches {rival} that the board said no.
{rival} learns the board has rejected you.
{rival} is told the directors turned you away.
The news that the board refused you is on its way to {rival}.
{rival} is pleased to hear the board gave you nothing.`);
  pool('pay.open.later', `Your cash alone will not cover this, so the offer opens on deferred terms: half now, the rest plus {fee} in {months} months. Miss it and you break your word and lose shares.
The cash on hand cannot pay in full. You start on deferred terms: half now, half plus {fee} in {months} months, and a broken word if you miss it.
Paying everything now is out of reach. The sellers will take half now and the rest plus {fee} in {months} months. Fail to pay and you lose shares and your word.
You are short for a full cash price. The offer begins on half-now terms. The balance, plus {fee}, falls due in {months} months or the sellers take shares back.
Not enough cash for a clean deal. You open with half down, and the rest, plus {fee}, is due in {months} months. Missing it costs you shares and your name.
The sellers will wait for half. Pay half now and the rest plus {fee} in {months} months, or lose shares and break your word.`);
  pool('pay.open.favour', `Your cash alone will not cover this, so {name} stands behind you for {share} of the price. You owe it back plus {fee} in {months} months, and the favour is spent.
You are short, and {name} steps in for {share}. Repay with {fee} on top in {months} months, or {name} stops speaking to you.
With cash short, {name} backs {share} of the deal. The bill, plus {fee}, comes due in {months} months, and the favour is gone.
{name} covers {share} of the price because your cash will not. You owe the money plus {fee} in {months} months. A favour is a loan with a memory.
You take the offer with {name} behind you for {share}. It must be repaid plus {fee} in {months} months, or the friendship ends.
{name} agrees to carry {share}. Repay the sum plus {fee} in {months} months. This spends some of the trust.`);
  pool('res.lapse', `You let "{title}" lapse.
"{title}" ran out of time.
You did not answer "{title}" and it lapsed.
Time ran out on "{title}".
"{title}" lapses unanswered.
No answer came for "{title}". It lapsed.`);


  // ---------- branching arcs, dynamic macro, modifiers, and sinks ----------
  pool('macro.warn.crunch', `Quist sends a one-line memo: credit committees are pulling back lines across the street.
Credit spreads are widening quietly. Marrick tells you to check your debt before the lenders do.
Two syndicates pulled their term sheets this week. Borrowing room is about to shrink.
Aldane Bank is reviewing leveraged accounts early. Cash is about to matter more than growth.
Lenders are asking for fresh valuations before rolling credit. The easy cycle is ending.
Credit officers are cutting limits quietly ahead of next quarter.`);
  pool('macro.warn.rate_spike', `The central bank signals sharper rate hikes ahead. Debt service is about to bite.
Bond yields jump twice in a week. Quist warns that floating lines will reset higher.
Rate-sensitive stocks are wobbling as money tightens. Marrick notes the cost of carry.
Bankers are repricing every facility on the street. Borrowers with thin margins will feel it first.
Policy rates are moving up fast. Leverage that looked clever last year is turning expensive.
Short rates are climbing fast and every floating loan is resetting up.`);
  pool('macro.warn.sector_bust', `Order books in {sec} are thinning fast. Analysts cut forecasts across the sector.
Margins in {sec} are cracking under excess capacity. A sector slump is building.
Distributors in {sec} report stalled orders. Prices have not caught up to the slowdown yet.
Marrick circles three {sec} names on the tape: "When a sector turns, the weak balance sheets go first."
Credit desks are marking down {sec} collateral ahead of next quarter's numbers.
Suppliers in {sec} report cancelled shipments across the board.`);
  pool('macro.warn.liquidity_freeze', `Refinancing desks have gone quiet. Spreads on corporate paper just jumped.
Nobody wants to underwrite new debt this month. Quist says the refinancing window is closing.
Secondary markets are thin and bid-ask spreads are wide. Liquidity is draining out of the tape.
Two mid-sized funds failed to roll their facilities. Cash on hand is the only sure buyer.
Marrick leaves a clipping on your desk: refinancing walls are hitting levered funds this quarter.
Debt desks are sitting on their hands until credit spreads settle.`);

  pool('macro.hit.crunch', `Credit stops across the market. LTV limits compress and over-leveraged rivals scramble for cash.
Banks shut the lending window. Borrowing limits fall sharply and weak funds begin forced sales.
The credit crunch arrives in full. Lenders cut facilities and leveraged roll-ups start cracking.
Credit dries up overnight. Collateral haircuts widen and every leveraged balance sheet is tested.
Lending freezes across the street. Funds with cash have the table to themselves.
The credit market locks up and every leveraged buyer pulls back.`);
  pool('macro.hit.rate_spike', `Policy rates surge. Borrowing costs jump and bank covenants tighten across every facility.
The tightening cycle bites hard. Floating rates climb and rate-sensitive holdings reprice lower.
Interest costs spike across the market. Quist's committee tightens terms on all active lines.
Money turns expensive overnight. High-leverage balance sheets bleed cash into debt service.
Rates break higher. Debt that looked cheap now drags on every leveraged company.
Borrowing costs jump sharply as the tightening cycle takes hold.`);
  pool('macro.hit.sector_bust', `Contagion hits {sec}. Sector revenues stall and margins compress across every name in the group.
The {sec} slump arrives. Earnings estimates drop and lenders mark down {sec} collateral.
{sec} enters a sharp downturn. Weak operators face distress while cash buyers circle.
A sector bust sweeps through {sec}. Growth slows and margins narrow for the next year.
Demand in {sec} drops sharply. Companies in the sector face a long stretch of margin pressure.
Earnings across {sec} slide as the downturn settles in.`);
  pool('macro.hit.liquidity_freeze', `A refinancing wall hits the market. Credit spreads blow out and bank terms tighten sharply.
Liquidity freezes across credit desks. Refinancing costs surge and distressed sellers appear.
The refinancing window slams shut. Spreads widen and Quist tightens every covenant on the book.
Funding dries up for leveraged buyers. Distressed blocks hit the tape at steep discounts.
Market liquidity vanishes. Cash buyers name their price while levered funds scramble.
Refinancing stops cold and cash buyers control the tape.`);

  pool('arc.kest.raid1', `Aurelio Kest has quietly built a stake in {co} and is shopping a hostile bid to minority holders.
Kest's brokers are calling shareholders of {co}. He wants to force you into a bidding war or a split.
Word hits the tape that Kest is circling {co}. He smells either a cheap buyout or a chance to make you overpay.
Kest sends a polite note: he likes {co} almost as much as you do, and his financing is lined up.
Aurelio Kest opens a bear raid on {co}, testing whether you will defend it or take a quick exit.
Kest sends his brokers into {co} to test your resolve and your wallet.`);
  pool('arc.kest.raid2', `Kest calls after the dust settles on {co}. He wants to know whether this is a truce or a feud.
The press is still writing about {co}. Kest offers a private meeting to divide the next sector.
Kest sends a single line about {co}: "Expensive lesson, or useful partnership. Your choice."
After the clash over {co}, Kest tests whether you will share a future syndicate or stay rivals.
Kest's desk reaches out following {co}. He respects a hard counter, and remembers a soft one.
Kest writes after {co} closes, asking whether you want peace or another fight.`);

  pool('arc.hale.accum1', `Verity Hale-Okoro has been quietly buying {co} below the disclosure threshold. Her model says it is mispriced.
Hale Quant's filings show a growing toe-hold in {co}. She is building toward a pre-emptive tender.
Hale-Okoro is accumulating {co} in small blocks. Move first, offer a joint bid, or let her set the price.
Market makers flag steady institutional buying in {co} , it traces straight back to Hale Quant.
Hale-Okoro tells you plainly at a conference: her model likes {co}, and she intends to own it.
Hale Quant is quietly building a position in {co} before the street notices.`);
  pool('arc.hale.accum2', `Hale-Okoro's model has repriced {co} and its peers. She asks if you want to compare notes or compete.
After the move on {co}, Hale Quant adjusts its weights. Verity offers a clean terms sheet or a clean break.
Hale-Okoro sends a two-page memo on {co}. She wastes no words: cooperate on pricing, or race her to the tape.
The {co} trade put you on Hale Quant's radar. Verity proposes a formal rule of engagement.
Hale-Okoro reviews the numbers from {co} and offers either a structured co-bid or open competition.
Hale-Okoro sends a brief note after {co}: cooperate on the numbers or compete.`);
  pool('arc.hale.quant2', `Hale-Okoro follows up on her earlier offer with a data-sharing proposal on mid-cap valuations.
Verity Hale-Okoro offers to share sector screening signals in exchange for a standstill on her core targets.
Hale Quant proposes a narrow research swap: her pricing discipline for your boardroom intelligence.
Hale-Okoro checks in with a calm offer , trade valuation notes, or keep your books closed.
Verity suggests a quiet pact on research: she values predictability above almost everything.
Hale Quant offers a quiet data swap in return for clear lines on core targets.`);

  pool('arc.lind.split1', `The Lindqvist brothers are fighting in public over {co}. Henrik wants to lever it; Soren wants to sell.
A rift has opened between the Lindqvist brothers over {co}. One brother calls asking you to back his side.
The Lindqvists cannot agree on {co}. You can back a boardroom bid, buy the cast-off stake, or stay out.
Henrik and Soren Lindqvist are splitting their holdings, starting with {co}. Both want your capital on their side.
The brothers' partnership is fracturing around {co}. A messy split means a discounted entry if you move now.
The Lindqvist brothers are openly feuding over {co}, and both want a backer.`);
  pool('arc.lind.split2', `The losing Lindqvist brother calls after the {co} split, loud and looking for a new backer.
With {co} settled, the Lindqvist brothers are no longer bidding as one desk. One offers an alliance.
Word from Stockholm: the {co} split left hard feelings. Soren asks if you want first look at their next sale.
Following the {co} breakup, the Lindqvists' bankers are trimming their lines. One brother wants to deal.
The brothers' split over {co} reshapes their fund. You can keep the door open or close it cleanly.
The split over {co} leaves the brothers running two separate, smaller books.`);
  pool('arc.lind.after', `In the wreckage of the Lindqvists' roll-up, lenders are auctioning off their remaining positions.
The Lindqvist workout drags on. Their creditors offer you a clean look at the leftover assets.
After the Lindqvist bust, their former brokers are looking for a steadier buyer on the street.
The brothers are rebuilding smaller. One last settlement offer lands on your desk from their workout.
The Lindqvist collapse left cheap paper across the market. You can pick through it or walk past.
Creditors from the Lindqvist workout send one last sheet of leftover assets.`);

  pool('arc.quist.review', `Teodor Quist summons you for an unscheduled credit committee review of your facility.
Aldane Bank's credit committee is reviewing your track record on leverage, promises, and repayment.
Quist lays your file on the mahogany table: "The committee wants to know how much room you actually deserve."
Your annual facility review with Quist arrives early. Your past conduct sets the tone before you speak.
Quist asks for a formal meeting on your borrowing line. Clean accounts earn room; bruised ones pay more.
Aldane Bank calls your file in for a formal review of leverage and covenants.`);
  pool('arc.quist.terms', `Quist delivers the committee's verdict: either a preferred credit line or tighter covenants for the next stretch.
Aldane Bank's ruling is in. Quist slides a single sheet across the desk with your revised terms.
Quist's committee has voted on your facility. Your reputation and payment history decided the margin.
Teodor Quist closes the review with a clear offer , lock in the new line, or keep your debt small.
The bank's decision lands on your desk. Quist reminds you that terms are earned before you need them.
Quist hands over the committee ruling on your borrowing line.`);

  pool('arc.farrow.tip', `Nell Farrow calls off the record: she has a draft on a rival's shaky debt and wants a quote.
Farrow meets you for coffee with an unprinted story on street leverage. Feed it, stay neutral, or shut it down.
The Ledger is running a piece on aggressive raiders. Farrow asks if you want to steer the angle off the record.
Nell Farrow offers a trade: background colour on your rivals in exchange for a fair hearing on your own fund.
Farrow has a tip about covenant breaches at a competing desk. Your comment could move the tape , and draw heat.
Farrow asks for background on a rival fund whose debt is starting to creak.`);

  pool('sink.compliance', `Annual fund compliance, audit, and regulatory filing fees come due: {amt}.
Legal, audit, and competition-filing overhead for a fund of your size: {amt}.
Your counsel submits the annual regulatory and compliance bill: {amt}.
Audit and regulatory overhead scales with the fund: {amt} is paid from cash.
Compliance and reporting costs for the year total {amt}.
Annual compliance, legal, and audit charges settle at {amt}.`);
  pool('sink.defence', `Rivals are large enough to circle your controlled companies. Advisers offer a {amt} defensive retainer for twelve months.
With competing funds growing, your bankers propose a {amt} standstill and defence retainer to deter hostile bids.
Your legal team recommends a {amt} defensive advisory retainer while rivals are active in your sectors.
Hostile desks are sizing up your holdings. A {amt} defence retainer keeps them at bay for a year; refusing invites bids.
Advisers warn that a fund your size draws raiders. Pay {amt} for a twelve-month defence shield, or save the cash and fight.
Your advisers propose a {amt} defensive retainer to deter rival bids for a year.`);

  pool('sink.defence.quist', `Big funds draw hostile bids. A retainer buys twelve months of calm.
Once your name is on the tape, rivals test your fences. A retainer keeps them back.
Advisers are cheaper than a hostile fight. Twelve months of cover is worth the cheque.
Competing desks are watching your holdings. Pay for the shield or prepare to bid.
A standstill retainer is dull insurance , until the week a rival calls.
Quist reminds you that a visible fund draws raiders unless you pay for cover.`);
  pool('sink.defence.paid', `You pay {amt} for a twelve-month defensive shield.
{amt} goes to your advisers. Hostile desks look elsewhere for the year.
You wire {amt} for defensive counsel. Your holdings are quieter for twelve months.
The {amt} retainer is signed. Competing bidders back off for the year.
You settle the {amt} defence bill. Twelve months of breathing room.
You wire {amt} for twelve months of defensive advisory cover.`);
  pool('knight.text', `The founder of {co} calls: "{rival} is circling us. I would rather sell to someone who will keep the lights on. Talk to my board before they do."
The chair of {co} reaches out quietly: "{rival} has been calling our shareholders. Come meet the board before it turns hostile."
An urgent call from {co}'s chief executive: "{rival} wants to break us up. If you can put a clean offer together, the board will listen."
{co}'s founder sends word through a mutual banker: "{rival} is building a stake. We want a steadier owner on the table."
Word from {co}'s boardroom: "{rival} is preparing a raid. They asked if you will step in as a white knight."
The family behind {co} asks for a private meeting: "{rival} is sniffing around. Talk to our directors before they make a move."`);
  if (typeof module !== 'undefined' && module.exports) module.exports = V; else root.DealVoices = V;
})(typeof window !== 'undefined' ? window : globalThis);
