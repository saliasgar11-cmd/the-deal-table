/* The Deal Table: voices. What the eight people say, in their own words, and how the game remembers what you did.
   Pure data and helpers: no DOM, no randomness. A line is picked by how often it has been used in THIS game (kept in the saved state
   as desk.said), so the same line does not show twice while a fresh one remains, and a save/load replay picks the same lines.
   Pools are written so each character sounds different:
     Marrick  short, dry, a ledger-keeper     Quist     formal, committees and covenants
     Kest     smug and friendly, calls you friend   Hale-Okoro  models and percentages
     Lindqvists  two brothers, exclamations   Farrow    a reporter: on the record, what she can stand up
     Abara    a regulator: for the record     Brannock  blunt, steel and the mill floor */
(function (root) {
  'use strict';
  const CH_NAMES = ['Small Change', 'The Boom', 'The Crunch', 'The Hostile Years', 'Last Deal'];
  const NAMES = { marrick: 'Marrick', quist: 'Quist', kest: 'Kest', hale: 'Hale-Okoro', lind: 'The Lindqvists', farrow: 'Farrow', abara: 'Abara', brannock: 'Brannock' };
  const P = {};

  // ---------- what each person says about what you did (kind: layoff, broken, kept, margin, outbid, bluff) ----------
  P['marrick.layoff'] = [
    'You cut people at {co} in {ch}. I told you to count them. Did you count them?',
    '{co}, {ch}. Payroll down, margin up. The margin is on paper. The people are real.',
    'I heard about {co}. A cut is a tool. Use it once and you are careful. Use it often and you stop looking.',
    'Cutting at {co} was legal and quick. Quick is not the same as right.',
    'Somebody\'s plan for the year ended at {co} in {ch}. Remember that when you sign the next one.',
    'That is {n} cuts now. The first was at {co}. I am not asking you to stop. I am asking you to notice.'];
  P['marrick.broken'] = [
    'You gave your word at {co} in {ch} and took it back. People keep a list. I am a witness on it.',
    'I did not teach you that. A promise at {co} was cheap to make and dear to break.',
    '{co}. {ch}. Your word was the one thing you had that nobody could buy, and you spent it.',
    'Word travels. Everyone I know has heard about {co}. Nobody has said it to your face yet.',
    'Fix it if you can, at {co}. If you cannot, do not make the next promise so easily.',
    'I will not lecture. I will only say the {co} story is the one they tell about you now.'];
  P['marrick.kept'] = [
    'You kept your word at {co}. It cost you something, I hope. That is how I know it counted.',
    '{co}, {ch}. You did what you said. It is rarer than money and it lasts longer.',
    'People noticed {co}. A kept promise is the cheapest advertising there is.',
    'Good. {co} is the kind of thing I wish I could take credit for.',
    'You are building a name. {co} was a brick.',
    'I watched {co} from the side. You were tempted. You stayed. Keep that.'];
  P['marrick.margin'] = [
    'The bank sold your shares in {ch}. It happens to everyone once. It should not happen twice.',
    'A margin call is the market telling you the loan was bigger than your nerve.',
    'I was called once, in my second year. I still check the loan before I check the weather.',
    'They sold you out in {ch}. Do not borrow against the next boom the way you borrowed against that one.',
    'You paid for that lesson. Keep the receipt.',
    'Quist did not enjoy it. He never does. But he did it, and he will do it again.'];
  P['marrick.outbid'] = [
    'You lost {co} to {who} in {ch}. Losing a bid is cheap. Winning one at the wrong price is not.',
    '{who} took {co}. Let him have it. Ask what he paid.',
    'Walking away from {co} is a skill. Being walked past is a lesson.',
    'You lost {co} in {ch}. Do the post-mortem. Do not do the revenge.',
    '{who} has {co} now. One deal. There are a thousand others.',
    'I lost more than you have to people like {who}. I am still here. So are you.'];

  P['quist.margin'] = [
    'My desk sold your shares in {ch}. My committee has not forgotten and neither have I.',
    'The forced sale in {ch} is in your file. It sits above the rate sheet.',
    'I do not enjoy a margin call. I enjoy even less explaining to the committee why I did not make one sooner.',
    'After {ch}, I need your loan to sit well below the limit. Call it a premium for history.',
    'Clients who are called once are called twice about one time in three.',
    'Covenants exist because of afternoons like the one in {ch}. I wrote this one with that afternoon in mind.'];
  P['quist.kept'] = [
    'You paid on the date at {co}. I record that. My committee reads that column first.',
    '{co} was settled when due. I would like to say it surprised me.',
    'Your payments are early. In my business, early is the highest form of affection.',
    'The file says you kept your word at {co}. The file is rarely that kind.',
    'A client who keeps his word at {co} is worth a quarter point to me. Take it.',
    'I have lent to men who gave me their hearts and nothing back. You give me what you owe. I prefer it.'];
  P['quist.broken'] = [
    'You broke your word at {co} in {ch}. Debt is a promise. I price promises.',
    'Others tell me about {co}. I add four tenths of a point and a footnote.',
    'I am a simple man. A man who breaks one promise has a price for the next. It is higher now.',
    'At {co}, you walked from what you signed. I read it twice to be sure.',
    'Trust is the only collateral I cannot repossess. You mortgaged yours at {co}.',
    'The rate is what it is because of {co}. I would rather be wrong about you. Prove me wrong.'];
  P['quist.layoff'] = [
    'I read about {co}. Layoffs and leverage together make a committee nervous.',
    'Cutting at {co} improves the margin. It does not improve the covenant.',
    'A company that sheds staff quickly sheds goodwill slowly. I lend against the second.',
    '{co} in {ch}: noted. I will ask about staff when we next discuss debt.',
    'I do not judge a cut. I note whether the debt outlives the payroll.',
    'You cut at {co}. The numbers are better. The people who lend to men like you are less sure.'];

  P['kest.bluff'] = [
    'You bluffed me over {co} in {ch}. I laughed for a day. Then I wrote it down.',
    'You bluffed me last time with "final" and it was not. I will not make that mistake twice, friend.',
    '{co}. You bluffed that it was your last word. I have a long memory for last words.',
    'You bluffed on {co}, and a bluff is a loan against your credibility. I came to collect.',
    'You have bluffed me {n} times. I started counting at {co}. You were good at it, once.',
    'You bluffed me once. Everyone bluffs. Few get caught at it twice. Want to try again?'];
  P['kest.outbid'] = [
    'I took {co} from you in {ch}. You were close. Close is what people tell the loser.',
    'You lost {co}. Do not feel bad. I would have taken it from anyone.',
    '{co} is mine. I would have sold you a piece, for a price. You never asked.',
    'Another one for me: {co}. At this rate you are my best employee.',
    'Lose {co} once, you learn. Lose it twice, you lend me your pen.',
    'I enjoyed {co}. I do not enjoy many deals. Thanks for the game.'];
  P['kest.layoff'] = [
    'I heard you cut {co}. Good. Somebody in this town has a spine.',
    'Cutting {co} was right. You did it too slowly. I would have done it in a week.',
    'People call it brutal. I call it arithmetic. You are learning arithmetic.',
    '{co}, {ch}: that is how a grown-up does business.',
    'Do not let anyone make you feel bad about {co}. They would not have kept the jobs either.',
    'You and I are more alike than you admit. {co} proves it.'];
  P['kest.kept'] = [
    'You kept your word at {co}. A charming habit. Also a weakness I can use.',
    'Still keeping promises, friend? {co}. They will not thank you.',
    'It costs a lot to be the honest one. {co} cost you. I was watching.',
    'I admire {co}, the way one admires a man who buys a very slow boat.',
    'Honest to the end. {co} will look lovely on your headstone.',
    'A kept promise is a lever, friend. I wondered when you would notice yours.'];

  P['hale.bluff'] = [
    'You bluffed me {n} times. My model puts the next at fifty-eight percent. I price it in.',
    'At {co} in {ch} you bluffed that a bid was final and it was not. I adjusted your credibility downward.',
    'You bluffed at {co}. A bluff has an expected value. Against me, yours was negative.',
    'I tracked {co}. You bluffed, and your "last word" was followed by a further bid. Every time.',
    'You bluffed at {co}. It gave me a data point. Thank you for the data.',
    'A bluff works until it does not. You bluffed at {co}, and that is how I know where the line sits for you.'];
  P['hale.outbid'] = [
    'I took {co} from you in {ch}. The model gave you thirty-one percent. You did not do badly.',
    '{co}: my price was below your ceiling. You stopped early. That cost you.',
    'You were outbid at {co}. The gap was under six percent. I would have walked.',
    '{co} was a fair loss. I do not say that to be kind.',
    'Of the companies we have both bid for, {co} was the one where you came nearest.',
    'Every contest I win gives me better priors on you. {co} was no exception.'];
  P['hale.broken'] = [
    'You broke your word at {co}. My model has no term for regret. It has a term for default.',
    'A broken promise at {co} moves your reliability from the seventieth percentile to the thirtieth.',
    'I do not judge. I price. {co} raised your price.',
    'After {co}, I assign a forty percent chance that your next promise is also revised.',
    'In {ch} you changed terms after signing. I record it as a feature of you, not a deviation.',
    'I had you at ninety percent for honouring commitments. {co} made it fifty. I will update again.'];
  P['hale.kept'] = [
    'You kept your word at {co}. The model gave that thirty percent. I was surprised.',
    'A kept promise at {co} is a data point toward reliability. I am updating upwards.',
    '{co}: delivered as promised. It is unusual enough that I wrote it in my notes.',
    'I give {co} more weight than a hundred press releases.',
    'After {co}, I would trade with you at a narrower spread. That is high praise from me.',
    'You paid what you owed at {co}. The market rewards that, slowly. I reward it faster.'];

  P['lind.kept'] = [
    'You kept your word at {co}! Brother, he kept his word! We will remember it!',
    '{co}! A man who pays what he owes! We send herring at Christmas for less!',
    'You are a gentleman! We told everyone about {co}! Everyone said we were lying!',
    'Everyone cheats us! You did not, at {co}! Let us shake hands again!',
    'A promise kept at {co}! We want that in our contract with you! In writing!',
    'Brother, write it down! {co}! The only honest man in the harbour!'];
  P['lind.broken'] = [
    'You broke your word at {co}! We cried! Both of us! At the same time!',
    '{co}! We trusted you! We told our banker! He laughed!',
    'How could you, at {co}? We would not do that! Well, once! But not to you!',
    'Brother, he did it again at {co}! He broke it! We should send a letter!',
    '{co}! We kept the letter you signed! It is in a frame! The frame is angry!',
    'We forgive you! No we do not! Yes we do! Give us a month!'];
  P['lind.margin'] = [
    'The bank sold your shares in {ch}! It happened to us too! Join the club!',
    'A margin call! Brother, he had a margin call! We have had four!',
    'Do not borrow against the harbour, friend! The tide goes out! We know!',
    '{ch} was bad for you! It was bad for us! At least you did not have a yacht!',
    'We lost a truck firm in {ch}! You lost shares! Same thing, different colour!',
    'The bank is a bad friend! A very good bank, but a bad friend!'];
  P['lind.outbid'] = [
    'You lost {co}! We would have lent you the money! You never asked!',
    '{co} went to {who}! We saw it! We shouted at the television!',
    'Somebody always buys the thing you wanted! {co}! Next time ring us first!',
    'Brother, {co} was close! So close! We counted on our fingers!',
    '{co}! Not your day! Ours neither! Tomorrow we buy a truck firm!',
    'A loss at {co}! Have a herring! It cures most things!'];

  P['farrow.layoff'] = [
    'You cut {co} in {ch}. I have the numbers. I would like the reasons, on the record.',
    '{co}: payroll down, margin up. I have the first number. You can give me the second.',
    'I wrote about {co}. I wrote what I could prove. It was enough.',
    'Layoffs at {co} make a short story. The long story is what you do afterwards.',
    'A cut is news once. A pattern is a profile. You have {n}.',
    'I do not mind that you cut. I mind when a cut is described as a favour.'];
  P['farrow.broken'] = [
    'You broke your word at {co}. I have the quotes from before and after. I will print them side by side.',
    '{co}, {ch}. A promise, then a reversal. I print what I can stand up. This stands.',
    'People tell me about {co}. I check, and then I do not need their names.',
    'The documents on {co} are clear. The best defence is a good explanation. Have you one?',
    'I did not set out to write about {co}. You wrote it for me.',
    'A broken promise is the most readable thing in business. {co} is on page three.'];
  P['farrow.kept'] = [
    'You kept your word at {co}. It is not a story. It will be a paragraph.',
    '{co}: you did what you said you would. I put it in. That never happens to a villain.',
    'I called {co} to check your account. They confirmed it. I printed it.',
    'Good news is hard to print. {co} was easy. It had a number and a name.',
    'I wrote that you keep your word, citing {co}. I rarely write that sentence.',
    'Readers like {co}. They never write in to say so. I do.'];
  P['farrow.bluff'] = [
    'A rival told me you bluffed at {co}. He was wrong about the figure and right about the move.',
    'You have bluffed {n} times. I am not printing it. I am just counting.',
    '{co}: a source says you called a bid final. It was not. I will not run it. Yet.',
    'Bluffing is legal. It is also the one thing every rival will tell me about.',
    'My notes say you bluffed over {co}. My notes also say you were good.',
    'If I write about {co}, I need a second source. I have one. Care to comment?'];

  P['abara.layoff'] = [
    'My office has noted the reductions at {co} in {ch}. We review labour effects in sectors you hold.',
    'The employment impact at {co} is not within my remit. The concentration it allowed is.',
    'Cuts at {co} followed your purchase by months. I note the order.',
    'I do not regulate payrolls. I regulate patterns. {co} adds to one.',
    'Where staff fall after an acquisition, I ask whether competition rose or fell. At {co}, it fell.',
    'The cuts at {co} are your decision. The filing that followed is mine to read.'];
  P['abara.broken'] = [
    'You made a commitment at {co} and withdrew it. This office relies on commitments made to boards.',
    'A voluntary undertaking at {co} was not honoured. I will weigh that in any later review.',
    '{co}, {ch}. Your statement and your conduct disagreed. I read both.',
    'I extend latitude to those who keep their word. {co} was the end of that latitude.',
    'A promise given to a board is a representation to a regulator. {co}.',
    'In {ch} you changed course at {co}. The record will show the date.'];
  P['abara.kept'] = [
    'Your undertaking at {co} was honoured. My office records that in your file.',
    '{co}: commitments met. This office is pleased to note it.',
    'A kept undertaking is cheaper than a defended one. {co} is the example I give.',
    'I cite {co} when asked what good conduct looks like. I name no one. People guess.',
    'You did what you said at {co}. I have a short list of people of whom that is true.',
    'Compliance at {co} was complete. I have no further questions. This is rare.'];
  P['abara.margin'] = [
    'A forced sale such as the one in {ch} moves shares to the bank. I review where the shares go next.',
    'My staff noted the margin call in {ch}. Distress is a market fact, not a violation.',
    'Highly geared holders concern me in sectors under review. {ch} suggested you were one.',
    'I do not regulate your borrowing. I regulate what it could buy.',
    'After {ch}, I asked whether the forced sale changed who controls what. It did not. Noted.',
    'Leverage that fails is a private matter. Leverage that succeeds is mine.'];

  P['brannock.layoff'] = [
    'You cut at {co}. I saw the notice go up. I stood on my own floor and thought of you.',
    'Men like you say "rightsizing". At {co}, a man named Abel lost his bench. That is the word.',
    '{co}, {ch}. I do not read your spreadsheet. I read the faces at the gate.',
    'Cut by a fifth, they say. A fifth of a town.',
    'You talk about {n} cuts like weather. I knew every name at my mill.',
    'The mill will outlast your cuts at {co}. Whether you outlast the memory is another matter.'];
  P['brannock.broken'] = [
    'You broke your word at {co}. It is the only currency I take.',
    '{co}. I heard. Everyone in the trade heard. A promise is a weld. You cracked yours.',
    'I do not need an apology for {co}. I need the people back.',
    'You have to work with your hands to know what a promise weighs. {co} was light.',
    'Do not call me about {co}. Call the families.',
    'I wrote to the paper about {co}. I did not think they would print all of it.'];
  P['brannock.kept'] = [
    'You kept your word at {co}. I did not think a man in a suit would.',
    '{co}, {ch}: you did what you said. The floor noticed. They do not say so.',
    'A weld holds or it does not. Your word at {co} held.',
    'I told my board you would, and they laughed. {co} proved me right. I enjoyed it.',
    'Keep doing it and I will keep saying it. {co}, I mean.',
    'I have no use for fine words. {co} was a plain deed. Thank you.'];
  P['brannock.margin'] = [
    'I heard the bank sold you out in {ch}. I have been there. Borrow less and sleep more.',
    'A margin call: the bank takes your steel when the price drops. I have seen it twice.',
    'The bank sold you in {ch}. At least you were selling shares, not a mill.',
    'Debt is a hammer. In {ch} it hit your thumb.',
    'A loan is a chain. You felt it in {ch}.',
    'I do not lend and I do not borrow. It is why I am still standing.'];

  // which events each person reacts to, strongest first
  const REACTS = {
    marrick: ['broken', 'layoff', 'margin', 'outbid', 'kept'], quist: ['broken', 'margin', 'layoff', 'kept'], kest: ['bluff', 'outbid', 'layoff', 'kept'],
    hale: ['bluff', 'broken', 'outbid', 'kept'], lind: ['broken', 'margin', 'outbid', 'kept'], farrow: ['broken', 'layoff', 'bluff', 'kept'],
    abara: ['broken', 'layoff', 'margin', 'kept'], brannock: ['broken', 'layoff', 'margin', 'kept'],
  };
  // kinds tied to one rival: only that rival reacts to them
  const OWNED = { bluff: 1, outbid: 1 };

  // ---------- who stands where: one sentence about your best and worst relationship ----------
  P['standing.best'] = [
    '{name} is in your corner.', '{name} would take your call at midnight.', 'If you needed a reference, {name} would give one.',
    'The person who thinks best of you is {name}.', '{name} still speaks well of you.', 'Your most reliable friend in this town is {name}.'];
  P['standing.worst'] = [
    '{name} would not cross the street for you.', '{name} has stopped returning your calls.', 'The person who thinks least of you is {name}.',
    '{name} keeps a file on you and has added to it.', 'Your hardest critic is {name}.', '{name} is waiting for you to slip.'];
  P['standing.none'] = [
    'Nobody owes you anything and nobody is angry at you. That will change.', 'You have no friends and no enemies yet. Only acquaintances.',
    'Everyone in town is still making up their mind about you.', 'The cast has not picked a side. They are watching.',
    'You are a blank page to most of them.', 'No one is for you or against you. The next chapter will decide that.'];

  // ---------- consequence lines that close a chapter: what that chapter's biggest choice changed ----------
  P['cons.layoff'] = [
    'The cuts at {co} are why labour reps now ask about you before they ask about the price.',
    'Because you cut {co}, the next board will start a vote or two behind.',
    'Everyone at the {co} gate knows your name. So will the next boards.',
    'The payroll at {co} is lighter, and so is your standing with anyone who works for a living.',
    'You saved the margin at {co}. You paid for it in goodwill that boards will remember.',
    'The cuts at {co} will follow you into every room where jobs matter.'];
  P['cons.broken'] = [
    'The broken promise at {co} now sits in every bank file and board minute.',
    'You took back your word at {co}. The next promise you make will be worth less.',
    'Because of {co}, Quist prices your debt higher and directors listen less.',
    'Your word at {co} did not hold. Expect fewer people to take the next one.',
    '{co} is the story they tell about you. It is not a flattering one.',
    'The promise you broke at {co} costs you at the bank and at the table.'];
  P['cons.kept'] = [
    'The promise you kept at {co} will be the first thing the next board hears about you.',
    'Because you kept your word at {co}, directors start a little warmer.',
    'Your word held at {co}. Quist and the boards both noticed.',
    '{co} gave you a name worth having. Spend it carefully.',
    'You kept faith at {co}. It will be repaid in votes you cannot yet count.',
    'The kept promise at {co} is now part of your record. It travels ahead of you.'];
  P['cons.margin'] = [
    'The margin call means Quist offers less, tighter and dearer from here.',
    'Because the bank sold your shares, every facility from now on comes with a tighter covenant.',
    'The forced sale is in your file. Quist will mention it in every meeting.',
    'You were sold out once. The bank will not forget it and will not let you forget it.',
    'The margin call cost you shares and a point on every loan after.',
    'Lenders now read your loan book with the margin call open beside it.'];
  P['cons.outbid'] = [
    '{who} now owns {co} and a head start on what comes next.',
    'Losing {co} to {who} leaves you one company short and your rival one company stronger.',
    '{who} has {co}. Expect to meet at the next table sooner than you like.',
    'The loss of {co} fed {who}, and {who} will bid with more confidence.',
    '{co} went to {who}. The price was a lesson, and you will pay for it again at the next duel.',
    '{who} took {co} from under you. People remember who won and who watched.'];
  P['cons.bluff'] = [
    'Your bluff at {co} is in {who}\'s notes. Expect harder bids against you.',
    'Because you bluffed {who}, the next duel starts with {who} on guard.',
    '{who} will raise sooner after the bluff over {co}.',
    'You bluffed at {co}. The room remembers it, and {who} most of all.',
    'The bluff at {co} bought you a win and cost you a rival\'s trust.',
    '{who} now reads your last words as an opening offer.'];
  P['cons.none'] = [
    'You leave this chapter with nothing to hide and little to defend. The next one will give you both.',
    'No one was angry with you this chapter. That will not last.',
    'A quiet chapter. The next will ask more of you.',
    'You made no enemies and no promises. It is a start, and it is not a plan.',
    'Nobody owes you and you owe nobody. Enjoy it.',
    'The record is clean because there was little on it. Add to it.'];

  // ---------- picking ----------
  const hashStr = k => { let h = 7; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 100003; return h; };
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m));
  // the least-used line in a pool; ties go to the next one after a point that depends on the key and the month
  function pick(s, key, vars) {
    const arr = P[key]; if (!arr) throw new Error('no line pool called ' + key);
    const d = s.desk, said = d.said || (d.said = {}), cnt = said[key] || (said[key] = arr.map(() => 0));
    while (cnt.length < arr.length) cnt.push(0);
    let min = Infinity; for (let i = 0; i < arr.length; i++) if (cnt[i] < min) min = cnt[i];
    const off = (s.t * 7 + hashStr(key)) % arr.length;
    for (let j = 0; j < arr.length; j++) { const i = (off + j) % arr.length; if (cnt[i] === min) { cnt[i]++; return fill(arr[i], vars); } }
    return fill(arr[0], vars);
  }
  // two pieces joined into one line: the pair is never repeated while an unused pair remains
  function pick2(s, ka, kb, vars) {
    const A = P[ka], B = P[kb]; if (!A || !B) throw new Error('no line pool called ' + (A ? kb : ka));
    const d = s.desk, said = d.said || (d.said = {}), pairs = said[ka + '|' + kb] || (said[ka + '|' + kb] = []);
    const ca = said[ka] || (said[ka] = A.map(() => 0)), cb = said[kb] || (said[kb] = B.map(() => 0));
    const order = (cnt, n, key) => { const off = (s.t * 7 + hashStr(key)) % n, idx = []; for (let j = 0; j < n; j++) idx.push((off + j) % n); return idx.sort((x, y) => (cnt[x] - cnt[y]) || (idx.indexOf(x) - idx.indexOf(y))); };
    const ia = order(ca, A.length, ka)[0];
    const ib = order(cb, B.length, kb).find(j => pairs.indexOf(ia * 100 + j) < 0);
    const jb = ib == null ? order(cb, B.length, kb)[0] : ib;
    ca[ia]++; cb[jb]++; pairs.push(ia * 100 + jb);
    return fill(A[ia], vars) + ' ' + fill(B[jb], vars);
  }
  const has = key => !!P[key];

  // ---------- memory of what you did ----------
  function record(s, ev) { // ev: { k, co, who?, chapter? }
    const d = s.desk; d.ev = d.ev || [];
    ev.t = s.t; ev.ch = ev.ch == null ? Math.min(4, Math.floor(s.t / 24)) : ev.ch;
    if (d.chMeta && d.chMeta[ev.ch] && d.chMeta[ev.ch].title) ev.chTitle = d.chMeta[ev.ch].title;
    d.ev.push(ev); if (d.ev.length > 80) d.ev.shift();
    return ev;
  }
  const chapRef = ev => 'chapter ' + (ev.ch + 1);
  const count = (s, k, who) => (s.desk.ev || []).filter(e => e.k === k && (!who || e.who === who)).length;
  function varsOf(s, ev, who) {
    const chT = (ev && ev.chTitle) || (s && s.desk && s.desk.chMeta && s.desk.chMeta[ev.ch] && s.desk.chMeta[ev.ch].title) || CH_NAMES[ev.ch];
    return { co: ev.co || 'a company', ch: chapRef(ev, s), title: chT, n: count(s, ev.k, OWNED[ev.k] ? ev.who : null), who: ev.who ? NAMES[ev.who] || ev.who : 'a rival', yr: 1 + Math.floor(ev.t / 12) };
  }
  // The most recent thing you did that this person cares about, in their voice. Never reuses a reference more than twice.
  function reactLine(s, who, opt) {
    const d = s.desk, evs = d.ev || [], kinds = (opt && opt.kinds) || REACTS[who], used = d.refd || (d.refd = {});
    let best = null;
    for (const k of kinds) {
      if (!P[who + '.' + k]) continue;
      for (let i = evs.length - 1; i >= 0; i--) {
        const e = evs[i]; if (e.k !== k) continue;
        if (OWNED[k] && who !== 'marrick' && who !== 'farrow' && e.who !== who) continue;
        if ((used[who + ':' + k + ':' + e.t] || 0) >= 2) continue;
        if (opt && opt.since != null && e.t < opt.since) break;
        if (!best || e.t > best.t) best = e;
        break;
      }
    }
    if (!best) return null;
    const key = who + ':' + best.k + ':' + best.t; used[key] = (used[key] || 0) + 1;
    return NAMES[who] + ': "' + pick(s, who + '.' + best.k, varsOf(s, best, who)) + '"';
  }
  // the one event of a chapter that weighs most, for the closing consequence line
  const WEIGHT = { broken: 6, margin: 5, layoff: 4, outbid: 3, bluff: 2, kept: 4 };
  function consequence(s, ch) {
    const evs = (s.desk.ev || []).filter(e => e.ch === ch && WEIGHT[e.k]);
    if (!evs.length) return pick(s, 'cons.none');
    evs.sort((a, b) => (WEIGHT[b.k] - WEIGHT[a.k]) || (b.t - a.t));
    return pick(s, 'cons.' + evs[0].k, varsOf(s, evs[0]));
  }
  function standing(s, names, rel) {
    const keys = Object.keys(rel); let hi = keys[0], lo = keys[0];
    keys.forEach(k => { if (rel[k] > rel[hi]) hi = k; if (rel[k] < rel[lo]) lo = k; });
    const parts = [];
    if (rel[hi] >= 2) parts.push(pick(s, 'standing.best', { name: names[hi] }));
    if (rel[lo] <= -2 && lo !== hi) parts.push(pick(s, 'standing.worst', { name: names[lo] }));
    return parts.length ? parts.join(' ') : pick(s, 'standing.none');
  }

  const api = { P, pick, pick2, has, record, react: reactLine, consequence, standing, fill, CH_NAMES, NAMES, REACTS, chapRef, count };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DealVoices = api;
})(typeof window !== 'undefined' ? window : globalThis);
