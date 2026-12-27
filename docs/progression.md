# The operator's progression

This is the design of the operator's level, skills, civic credits and purchases (`MANUAL.md`, "The operator's
progression", says how to use them). The implementation is three files:

- `src/02_Define_The_Rules/progression.ts`: the rules, pure (no clock, no storage, no DOM), over one flat record.
- `src/02_Define_The_Rules/grind.ts`: the work that repeats (jobs, the run, marks), pure too, over the same record.
- `src/05_Observe_Environment/progressStore.ts`: the record kept in this browser's local storage.
- `src/07_Execute_Actions/progress.ts`: the page's keeper (rounds, rests, saving, listeners), the console's text,
  which console command earns which skill, what the recruiter's events earn, and the HUD chip's words.

The tests beside them (`progression.test.ts`, `grind.test.ts`, `progressStore.test.ts`, `progress.test.ts`) pin every
number on this page. The mechanics are offered under the ORC License; `NOTICE.md` names the two works they come from (Pathfinder
Player Core and Pathfinder GM Core) and lists what was taken and what was added, and `docs/ip-audit.md` §7 records
what was checked.

## Where it came from

A plan another AI wrote (pasted by Julian on 7 November 2026, "Section 3") asked for a progression in the style of the
Pathfinder Second Edition remaster: six ability modifiers, eight skills with proficiency ranks, levels 1 to 20 at
1,000 XP, a currency paid from a wealth table and a payout table, hero points, resolve, three-action pips, the four
degrees of success, a breadth multiplier for using many skills, and audio, haptic and HUD cues on success. This
product builds that, extending the check rules it already had (`degrees.ts`: the d20, the four degrees, natural 20s
and 1s, fortune, proficiency) rather than adding a second set. What it declined is under "Not built".

## The record

One `Int32Array` of 128 words (512 bytes), over a `SharedArrayBuffer` when the page is cross-origin isolated and an
`ArrayBuffer` otherwise; a `Uint32Array` view of the same buffer reads the masks and the seal. The first fields keep
the indices the plan gave them, so a reader of the plan finds them where it said.

| Word | Field |
|---|---|
| 0-5 | Attribute modifiers, STR DEX CON INT WIS CHA |
| 6-13 | Proficiency ranks of the eight skills (0 untrained to 4 legendary) |
| 14 | Level, 1 to 20 |
| 15 | XP toward the next level, 0 to 999 |
| 16 | Civic credits, 0 to 2,000,000,000 |
| 17 | Hero points, 0 to 3 |
| 18 | Resolve, 0 to the cap |
| 19 | Actions left this round (bits 0-1) and the reaction (bit 2) |
| 20 | Skills used this cycle, one bit each |
| 21 | Misses in a row |
| 22 | Checks in a row that paid at their first roll with no bonus, 0 to 11: the count to the sure bonus (the plan's hidden expectation is not kept) |
| 23 | Skill increases not yet spent |
| 24 | Partial boosts, one bit per attribute |
| 25-26 | The dice's seed and position |
| 27 | Checks made |
| 28-35 | Checks made in each skill |
| 36 | Checks in the current cycle |
| 37-38 | Credits earned and spent, all time |
| 39 | Layout (1) |
| 40 | A rest at home: its item bonus (bits 0-1) and the checks it lasts yet (bits 2-7); 0 for none |
| 41-42 | Bonuses and windfalls paid, and finds made, all time |
| 43-45 | The three jobs: kind + 1 (bits 0-3), size (4-5), its skill (6-8), the skills a range job has counted (9-16); 0 for a board not drawn yet |
| 46-48 | Each job's count toward its goal |
| 49-50 | Jobs done, and jobs drawn (the position of the draw), all time |
| 51 | The run: paying checks in a row, 0 to 10 |
| 63 | Seal (FNV-1a of every other word) |
| 64-127 | 2,048 unlock bits |

A stored record is used only when it has 128 whole words, layout 1, a matching seal and every field in range
(`whyInvalid`); anything else is moved aside under `civic-simulation:progress:set-aside` and a new operator starts.
The seal catches damage and casual hand edits; it is not security, since the record never leaves the device and buys
nothing outside it.

The dice are seeded from the record (its seed mixed with its position), so the same record always rolls the same
next check, and a test can replay any run.

**Two tabs, one record.** Every page of the city in a browser shares the one stored record. A keeper remembers the
text it last read or wrote and looks again before it changes anything (`catchUp`), so what another tab earned or
bought is under its own next check rather than written over by it, and a reset in one tab is a reset in both. The
browser's `storage` event brings the change to the other tab's screen as it is saved, and a tab that comes back into
view looks once more (`followTabs`). After such a change the tab's own last check can no longer be rerolled, since it
was made on a record that has moved on. A record of the same operator with fewer checks is not taken up: only a page
from a build before this could have written one, over a newer one.

## The numbers

**Attributes.** A new operator has +1 in each. Levels 5, 10, 15 and 20 bring four boosts to four different
attributes; a boost at +4 or more counts half (two halves make +1). The boosts go to the attributes behind the skills
used most, so the operator grows into the work they do.

**Skills.**

| Skill | Attribute | Earned at the console | Earned in the city |
|---|---|---|---|
| computers | INT | `noir`, `r0`, `run` | |
| piloting | DEX | | boarding a car with the door key; every 250 m driven with a pedal of your own pressed |
| robotics | STR | `robot spawn`, `urdf`, `demo`, `set`, `arm`, `calibrate`, `mode` | |
| cyber security | WIS | `harness run`, `act gate`, `act log verify`, `swarm audit verify` | |
| swarm command | CHA | `act ok`, `swarm run`, `recruit rally`, `ask`, `ping` | someone recruited arriving (from the reaction) |
| acoustics and voice | CHA | `say`, `sloane say` | a spoken request the recruiter understood; a conversation opened with someone near |
| optics and cinema | WIS | `rain`, `ghost`, `time`, `xr`, `record start` | the clock keys, the rain key, the ghost key when the view shows or goes (the touch menu's items press the same keys), the touch menu's Headset |
| architecture and commerce | INT | `look` (with a change), `car` (with a change or a purchase) | the wardrobe card's first real change of a visit; every 120 m walked or run on your own keys or stick |

Every skill starts trained. A level from 2 brings one skill increase: expert at any level, master from level 7,
legendary from level 15 (Player Core's gates). A skill's modifier is its attribute plus, when trained or better,
twice its rank plus the level.

**Checks.** A d20 plus the modifier against the level-based DC (GM Core: 14 at level 0, 15 at level 1, to 40 at
level 20) eased by 2, the easy adjustment, since city work is routine. A natural 20 raises the degree one step and a
natural 1 lowers it one. With every skill trained at +1, a level 1 operator succeeds on a 9 or better (60%) and
critically fails only on a 1.

**What a check pays.** Fixed, by degree, and printed by `progress table`:

| Degree | XP | Credits | Hero point |
|---|---|---|---|
| Critical failure | 0 | 0 | 0 |
| Failure | 10 | 0 | 0 |
| Success | 40 | the level's payout | 0 |
| Critical success | 80 | 2.5 times the payout | 1 |

The level's payout is the plan's table (150 credits at level 1, 400,000 at level 20), about a thirteenth of the
level's treasure. The treasure by level is GM Core's table at ten credits to the gold piece (1,750 at level 1 to
4,900,000 at level 20); a new operator starts with 150 credits, GM Core's 15 gp of starting wealth. The treasure table
is printed beside the payouts so the scale of a level is visible; nothing is paid from it directly.

**Breadth.** A cycle is 24 checks. Each check's XP and credits are multiplied by how many different skills the cycle
has used so far, counting this one: 1x for one, 1.25x for two, up in quarters to 2.5x for seven, and 3.5x for all
eight (in 256ths, indexed by the count from 0: 256, 256, 320, 384, 448, 512, 576, 640, 896). The check that lights the eighth skill
also gives a resolve (the plan's "overdrive"). The plan's feature-rotation multiplier was this; it rewards using the
whole city rather than repeating one command.

**Pace.** Three actions and a reaction every six seconds (Player Core's round); a check spends one. A skill earns
again only a minute after its last check. Together they keep a scripted loop from turning the console into a credit
mill, without a daily cap or a timer to come back for.

**Bad luck.** After three checks in a row that came out a failure or worse, the next one has fortune: two dice, the
higher kept, said so in the check's lines. This takes the place of the plan's hidden pity counter, and it is visible.

**Hero points.** At most three; at least one at the start of every session; a critical success gives one. One spent
on the last check that was not a critical success (`progress reroll`) rolls it again against the same numbers. The
better result pays: what the first paid stays, and a better second pays the difference. The plan also offered
spending one to make a critical success certain; that was left out for Player Core's reroll.

**Resolve.** The product's own pool: up to 5 plus CON (1 to 10), one more with each level and each overdrive. In
this slice it is shown and kept; what spends it comes with the slices that need it.

**Rest at home.** In a home the operator owns, the home card's Rest tab rests (`homeRest`): a hero point (never past
three), a new round, and an item bonus on the next 30 checks (`REST_CHECKS`). The bonus is the lower of the deed's
step on the item-level ladder of an item's bonus to a skill (+1 from item level 3, +2 from 9, +3 from 17, applied to
the deed's level) and the home's comfort, the different furniture lines standing there now (`comfortOf` over what
the engine draws: +1 from 1 kind, +2 from 3, +3 from 5, this product's own steps). So the Micro-Loft (level 1) rests
with no bonus, the Brownstone and the Timber Loft give up to +1, the Penthouse and the Villa up to +2, and the Estate
and the Sky-Mansion up to +3; a bought home starts bare, and 1, 3 and 5 kinds cost at least 1,100, 4,200 and 9,400
credits. The bonus is added to the modifier after the die is rolled, so the dice stream is unchanged and only the
total and the degree move; a hero point's reroll keeps it and uses none of the 30. Every check while it lasts uses
one: the console's, the city's deeds and the recruiter's events alike; a refused earn does not. Of bonuses of one
type only the highest applies, so a later item bonus joins it through the higher of the two, never a sum, and a rest
is allowed when none lasts or when this home gives more than the one that does. A rest that gave no bonus runs its 30
checks too, so the loft never gives hero points on demand: at most one per 30 checks from resting, plus at most three
upgrades, all under the cap of three. The rest is kept in word 40 (`(checks << 2) | bonus`), which every record
written before it holds as 0 under the same seal, so the layout did not change; an older build ignores the word and
saves it back, and the rest carries on. A new session leaves it; `progress reset --yes` ends it. It is offered exactly
where furnishing is (`furnishRefusal`): in a network room it waits, and a rest already taken keeps applying to checks
made there. Each check line shows it (`12 +5 +1 prepared = 18`), the HUD chip ends with `prepared +1` while it adds to
checks, and `progress` says how much and for how many more checks.

**Surprises** (third slice, the owner's decision of 16 December 2026: "Everything, shown openly"). A check that pays,
a success or a critical success at its first roll, draws from a stream of its own (the record's seed and the dice's
position again, salted, so no die moves and the same record still rolls the same next check):

- **A bonus** on the payout, twice the credits, one time in 8 (32 of 256); **a windfall**, five times, one time in 64
  (4 of 256). The credits only: XP is never multiplied, so the levels keep the pace the tables set. A hero point's
  reroll keeps its first roll's bonus and draws none of its own.
- **The sure bonus.** Word 22 counts the checks in a row that paid at their first roll and had no bonus. After
  eleven, the next one's bonus is certain, and its line says that is why. Only first rolls count: a reroll moves
  nothing here. This is a pity counter, and it is the opposite of a hidden one: `progress` and the progress card say
  how many checks that pay at their first roll are left at any time.
- **A find**, one time in 16 (16 of 256): one line of what the shops sell (`07_Execute_Actions/finds.ts`: every line
  on sale that is worn or placed, never a deed, never the prosthetics atelier's, which nothing locks) that the
  operator does not own and that asks no more than two levels above theirs. Its unlock bit is set in the same record
  and under the same seal as the check, with nothing debited, so the shop's card and the wardrobe show it as owned at
  once. With no such line left, the find is a purse of one success's payout at the operator's level.

Every one of them is said where it happens: the check's own lines at the console (with the odds), the HUD's chip
(`Success in Piloting · Bonus ×2 · +50 XP, +374 credits`, in amber, and `Found: Overcoat in slate` under it), the
phone header's line (`×2 +50 XP, +374 credits`), a screen reader's words, and for a find or a windfall a toast that
says what, from whom and that nothing was paid. `progress table` prints the odds and the rule; `progress` counts the
bonuses and the finds so far and the checks until a bonus is certain. Over time the bonuses add about a fifth
to what checks pay in credits (1/8 at double and 1/64 at five times is +18.75%, and the sure bonus a little more).
Words 22, 41 and 42 were zero in every record written before, so the layout did not change.

**XP.** 1,000 a level; what is left over rolls into the next. At level 20 the XP stops at 999.

## The work that repeats

Fourth slice, December 2026. The owner asked on 26 December for the currency to work more like a video game's grind,
a reward the player learns to expect from a cue, with the research behind it shown and with nothing in it that could
be a legal problem where he lives (Toronto). `grind.ts` adds three things on top of the checks. Each is a count of
what the operator did, and each number is printed before the operator starts on it.

**Jobs.** Three at a time, never two of one kind. A job says what to do, shows its count and a bar, and says what it
pays; done, it pays at once and another kind takes its place.

| Kind | Counts | Short, standard, long |
|---|---|---|
| Drive | metres driven with the throttle held | 1,000, 2,500, 5,000 m |
| Walk | metres walked or run on the operator's own keys or stick | 300, 700, 1,500 m |
| Checks that pay | successes and critical successes, in any skill | 3, 6, 12 |
| Practice | checks made in one named skill, whatever their result | 2, 4, 8 |
| Range | different skills earned in, each counted once | 2, 3, 4 |

A short, a standard or a long job pays 1, 2.5 or 6 times one success's payout at the operator's level when it is done
(150, 375 or 900 credits at level 1) and 40, 100 or 240 XP. The metres are the ones the engine already measures for
the deeds paid by distance, under the same test of whose input moved the avatar or the car (`onTravel`, beside
`distanceDeed`): a script's walk, a teleport, a car rolling with no pedal pressed and a network room's correction
count for nothing. The keeper takes them in whole stretches of 25 m, so the record is saved about once a second at
most while driving and never every frame, and a stretch no job on the board counts is not kept for a later job.

A new operator's first board is fixed: walk 300 m, drive 1,000 m, three checks that pay, all short, so the first
minutes of play finish a job each way the city is played. After that each new job is drawn from the record's own
seed and the count of jobs drawn (half short, a third standard, a sixth long, as `progress table` and the card print
from the rule's own table), so the same record always draws the same next job, and a test can replay it. The new job
is never of a kind that is on the board or that was just finished; the two kinds left are as likely as each other.
Practice and range only ask for skills the operator can reach: Piloting and Commerce, which driving and
walking earn, and any skill used at least once. **Swap** replaces a job with another kind at no cost; the new job is
counted from zero. A record written before this slice holds zeros in these words, and gets its first board when it
is read (`settleBoard`), with nothing else about it changed; a job word no build wrote is redrawn rather than the
whole record set aside.

**The run.** Paying checks in a row. Each one adds 5% credits to the next paying check, up to 50% at ten. A miss
halves the run, rounded down, instead of ending it. A hero point's reroll that turns the miss into a paying check
gives the run back as if the miss had not been. The run's share is paid as its own amount beside the check's
payout (`grant`), so a check's own numbers are what the tables above say and every older test of them holds.

**Marks.** Seven for each skill, at 10, 25, 50, 100, 200, 400 and 800 checks made in it, all time. Reaching one pays
a bounty once: 1, 2, 3, 5, 8, 12 or 20 payouts at the level the operator has then. They are the long goal: a skill
earns once a minute at most, so its last mark is more than thirteen hours of using it, and the card always says how
far the next one is.

**A board that stands still.** The three jobs may all ask for what a player does not do: drives and checks in Piloting,
of someone who only walks. Nothing would tell them, and the work would stop. So the keeper counts the checks in a row
that moved none of the three (`Progress.still`), and at six a toast, and at the console a line under that check, says
once that a job can be swapped for nothing. The count starts again when a job moves or is swapped. Nothing is swapped
for the player, who may be saving a job for later.

### How fast it goes

`progressPace.test.ts` plays the city through the page's own keeper and the distance rule, on a clock of its own. What
its three players do is assumed: a driver keeps the posted limit less a quarter for lights and corners (30 km/h over the
ground), walks and runs at the city's own speeds, and earns by the car's door, a word with someone near, the clock and
an arrival as each comes round. The rules, the dice and the odds are the product's. An hour each of a thousand such
players, over a thousand seeds:

| | Drives and walks | Plays the whole city | Only walks, and swaps when told |
|---|---|---|---|
| The first job is done after | 2 minutes | 2 minutes | 2.5 minutes |
| Something pays, times in the hour | 45 | 57 | 39 |
| Half the waits between are at most | 61 s | 60 s | 61 s |
| Nine in ten are at most | 151 s | 121 s | 180 s |
| The longest wait of a usual hour | 4 minutes | 3 minutes | 4 minutes |
| Jobs done in the hour | 22 | 23 | 9 |
| Level at the end of it | 4 | 6 | 3 |
| Credits from checks / surprises / the run / jobs / marks | 44 / 9 / 6 / 37 / 4 % | 54 / 11 / 7 / 26 / 2 % | 52 / 11 / 7 / 21 / 9 % |

On foot without a swap, nine in ten finished no job at all in their second hour; told, and swapping, half of them
finished six or more. That is what the word above is for.

Half of them had reached level 20 within four hours of the whole city, and within six of driving and walking. From
there the jobs and the marks go on, and the credits pile up faster than the shops and the homes can take them: the
dearest thing for sale is a home at 4.5 million, and a long use for credits is still to be built.

These are simulated players. They show that no stretch of play goes unpaid for long, not that the pace feels right,
which only people can say.

### One rule: counts, never clocks

Everything above moves when the operator does something and waits when they stop. There is no daily reward, no
countdown, no job that runs out, and nothing is taken away for being away: a run of 6 is a run of 6 next month.
`grind.ts` reads no clock at all (a test checks its source for one). Nothing is staked, nothing costs money, and
nothing about a job's pay is left to chance once the job is on the board.

### Why it is built this way

What was read, and what each finding changed in the design:

- **A cue comes to carry the reward it reliably predicts.** Schultz, Dayan and Montague (1997, *Science* 275,
  1593-1599) showed the reward signal moving from the reward itself to the earliest reliable sign of it. So the
  chime is kept honest: it sounds for a paying check and for nothing else, a miss is silent, and the only thing
  that changes it is the run.
- **Feedback helps when it depends on what the player did.** Kao, Ballou, Gerling, Breitsohl and Deterding (2024,
  CHI '24), in a study of 1,699 players, found that feedback tied to success raised the feeling of having an effect,
  competence and curiosity, and that making feedback bigger without that tie lowered them. So nothing here is louder
  or brighter for its own sake. The chime's pitch is the run's count, the bar is the job's count, and the toast
  says the amount.
- **Effort rises as a goal comes near, and visible progress starts it.** Kivetz, Urminsky and Zheng (2006, *Journal
  of Marketing Research* 43, 39-58) measured the goal gradient on reward cards; Nunes and Drèze (2006, *Journal of
  Consumer Research* 32, 504-512) the effect of progress already made. So every job shows a count and a bar, there
  are three short horizons at once and one long one, and the HUD shows the job in hand. Both papers also show that
  a head start that is only apparent speeds people up. That is a trick on the player and is not used: a bar starts
  at zero and shows the true count.
- **A run that breaks through no fault of the player drives people away.** Silverman and Barasch (2023, *Journal of
  Consumer Research* 49, 1095-1117) found that an unbroken, logged streak motivates, a broken one demotivates, more
  so when the person blames themselves, and less so when it can be repaired. So the run is counted in checks and
  not in days, time away cannot break it, a miss halves it instead of ending it, and a hero point can mend it.
- **Rewards that feel controlling cost the wish to play; competence and choice feed it.** Deci, Koestner and Ryan
  (1999, *Psychological Bulletin* 125, 627-668); Ryan, Rigby and Przybylski (2006, *Motivation and Emotion* 30,
  issue 4); Mekler, Brühlmann, Tuch and Opwis (2017, *Computers in Human Behavior* 71, 525-534), who found that
  points and levels raise output without raising the wish to play by themselves. So the jobs ask for what the city
  already offers (driving, walking, using its skills), there are always three to choose between, and a swap is free.
- **Grinding and playing by appointment are named dark patterns.** Zagal, Björk and Lewis (2013, Foundations of
  Digital Games). The appointment is what "counts, never clocks" removes. On grinding: no level, shop line or home is
  locked behind a job, a job pays on top of what its own checks and metres already pay, and the sizes are set so a
  short job is a few minutes of play.
- **How play is motivated matters more than how long it lasts.** Vuorre, Johannes, Magnusson and Przybylski (2022,
  *Royal Society Open Science* 9, 220411) found time spent playing unlikely to affect well-being, and wanting to
  play related to it better than feeling one has to. This is why the devices that make play feel owed (expiry, a
  penalty for absence, a reward for returning on a schedule) are the ones left out.
- **Kept out, from the research on gambling machines.** A near miss shown as almost a win (Clark, Lawrence,
  Astley-Jones and Gray, 2009, *Neuron* 61, 481-490), a loss dressed as a win (Dixon, Harrigan, Sandhu, Collins and
  Fugelsang, 2010, *Addiction* 105, 1819-1824), and chance sold for money (Zendle and Cairns, 2018, *PLoS ONE* 13,
  e0206767). A miss here is said plainly and has no sound, nothing shows how close a roll came as if it had nearly
  paid more, and nothing is sold. Fiorillo, Tobler and Schultz (2003, *Science* 299, 1898-1902) is why an
  uncertain reward pulls harder than a sure one; the grind's own rewards are therefore sure and stated, and the only
  chance in the progression is each check's own die, the draw of the next job and the surprises above, with the odds
  printed and nothing staked.

### The law it was read against

This is not legal advice, and no lawyer has reviewed it. It records what a risk review written by an AI assistant found
for this economy on 26 December 2026 (each source marked as read, seen in a search or recalled) and what the build
does about it. In one line: on the facts below, the review identified no law that requires a change here.

**The facts the answer rests on.** Credits are earned only by playing and spent only inside the simulation. They are
never bought, never cashed out and never moved between players; the record is kept on the device and no network
message carries it; nothing random is sold, and nothing bought with money is needed to take part in anything random,
because nothing is bought with money at all. `progressWiring.test.ts` keeps four of these as tests: the rules read no
clock, the odds are constants drawn from the record's seed, no file of the product takes a payment, and the network
layer imports none of the progression.

- **Gaming.** Criminal Code (R.S.C. 1985, c. C-46), Part VII. Section 206(1) is not one test: paragraphs (a) to (d)
  need no payment by the player, only property disposed of by a mode of chance, and paragraph (f) needs goods
  disposed of by a game of chance, or of mixed chance and skill, that the player pays to enter. The d20 makes every
  check here a game of mixed chance and skill, so "skill" is no shelter. The shelter is that nothing with a value
  outside the simulation is staked, won or disposed of by chance, and nothing can be turned into anything that has
  one. A job on the board, the run and a mark pay fixed, stated amounts; which job comes next, and its size, is
  drawn at random at odds the game prints, with no stake. The surprises are chance with no stake and no prize of that
  kind.
- **Paid chance in games.** *Sutherland v. Electronic Arts Inc.*, 2023 BCSC 372, struck the theory that loot boxes
  bought with money are unlawful gaming and let a deceptive-practices claim over them go on; the action was certified
  as a class action (2024 BCSC 2202, 5 December 2024); and in June 2026 the British Columbia Court of Appeal dismissed
  the appeal and the cross-appeal (*Electronic Arts Inc. v. Sutherland*, 2026 BCCA 245), so the gaming theory stays
  struck and the consumer-protection claims go on. Nothing in it has been proved at a trial. The case is about chance
  sold for money, to consumers in another province; a product sold online answers to the consumer law of wherever its
  buyers are. This product sells no credits and no chances, and prints every odd.
- **Consumer protection.** Ontario's Consumer Protection Act, 2002 (S.O. 2002, c. 30, Sched. A; sections 14, 15 and
  17) forbids false, misleading, deceptive and unconscionable representations in consumer transactions; the federal
  Competition Act's rules on misleading representations apply to public statements with or without a sale. The
  Consumer Protection Act, 2023 (S.O. 2023, c. 23, Sched. 1) was shown as not yet in force on the copy of e-Laws
  that was read, so the 2002 Act governs. There is no purchase of credits or of a chance here. What the law asks of
  the words is that they be true, which is why every number shown is the number the rule uses.
- **Design law.** The Law Commission of Ontario's final report on consumer protection in the digital marketplace
  (2024) recommends prohibiting dark patterns and an age-appropriate design code; a recommendation, not law. The
  patterns a reward system can carry (false urgency, pressure to return, terms held back) are left out here.

**What the build does because of it.**

- *Two standing sentences* on the progress card and at the foot of `progress table` (`CREDITS_TERMS`, `RECORD_TERMS`
  in `progress.ts`), in the manual, and to be carried by any store page: "Credits are points in this simulation. They
  have no cash value and cannot be bought, sold, traded, sent to anyone or exchanged for anything outside it." and
  "Your record is kept on this device and is sent nowhere. A reset at the console erases it for good."
- *A multiplier never without its rule.* Wherever the run is written as a sentence (the card, `progress jobs`,
  `progress table`) it carries the step, the most it adds and what a miss does. The surprises already carry their
  odds on the card, in the table and on the last check's line.
- *Nothing expires and nothing is taken away for being away.* That is what "counts, never clocks" means. The product
  does have two clocks, the six-second round and a skill's one-minute rest; they pace earning, they change no odds,
  and nothing sells their removal.
- *The odds of a surprise do not depend on the player*: not on level, time played, time away, what is owned, or any
  estimate of the person. The one counter that changes them (the paying checks gone without a bonus) is on the card. A
  check's own die follows printed rules: the level, the skill's rank, a rest at home and the second die after three
  misses change its chance, and the level, the degree, the breadth and the run set what it pays (`progress` and
  `progress table`).
- *The way in and the ways out are a closed list.* `progress.test.ts` pins every method of the keeper, so one that
  sold, gave, sent or cashed out credits would fail it until someone read the lines below.
- *Words.* The product's text and anything written about it in public say "credits", "points", "jobs", "bonuses with
  printed odds". They do not say or imply real pay or real assets, and they do not use clinical or casino words for
  the loop; `progress.test.ts` scans the progression's text for both lists.

**The lines that need a lawyer before they are crossed.** Money paid for credits, for a chance or to skip a wait; any
way to turn credits or items into money or to move them between players; a prize with a value outside the simulation;
anything given away to promote the product. Any of these changes the answer above, some of them into territory where
no licence is open to a private developer.

**Before each release:** read https://www.ontario.ca/laws/statute/23c23 again for a proclamation of the 2023 Act, and
check that the two standing sentences are still true of the code.

**How the cases were read, and what is not confirmed.** The risk review read the 2024 decision itself, but for its
last pages, and that decision says what the 2023 one struck; the 2026 decision was read in two law firms' summaries,
because the public copy refuses automated readers. Not confirmed: the full texts of 2023 BCSC 372 and 2026 BCCA 245;
whether the 2023 Act was proclaimed after the copy that was read was stored; the consumer law of other provinces for
sales there. A bill in committee in Ottawa in December 2026 (C-34, on social media and chatbot services) is not law
and names no game reward; it is worth reading again if it passes.

### How it is shown

- **The HUD.** A wide screen's chip has a line under the standing: the job in hand (the one whose count last
  moved; the one nearest its goal before any has) with its count, a thin titanium bar of its share, and `Run 3`
  beside it from two paying checks in a row. A job just done takes that line for four seconds, in white. The chip
  shares the screen's left edge with Sloane's chip and the minimap, so in a window too low for all three (`Hud.tsx`
  `workFold`: under 940 px tall at 200 % text) the line folds away, all of it at once, and a check's own lines take
  its room first. A phone
  has no room for a line, so its header's line gives its place in turn: to what a check paid, then to a job just
  done (`Job done · +150 credits`), then to the job's count while it is moving (`Drive: 1,175 of 2,500 m`), and back
  to the standing once the player stops; the job's bar stands beside the XP's in the same 2 px row, so the header's
  box never changes. A screen reader hears the job and the run in words after the standing.
- **The sound.** A check made on a run plays the same chime one step up a major scale for each check of the run,
  to the octave at seven (`CHIME_LADDER`, the one buffer played faster; never louder), and its caption says so
  (`[chime: Piloting on a run of 3, success]`). A job done or a mark reached has its own figure, two short notes on
  the fifth and a held third on the key note, after the chime of the check that finished it, captioned by what was
  done (`[chime: Job done: Drive 1,000 m]`). A pad taps twice and a phone vibrates twice, as for a critical success.
- **The toast.** A job done or a mark reached is toasted on every screen: what, and what it paid.
- **The console.** `progress jobs` lists the board, the run and the marks; `progress swap <1-3>` swaps a job;
  `progress` has a line for them and `progress table` states every rule above. A check's lines say the run's share,
  a mark and a job done under the check itself.
- **The card.** Under "The progress card" below.

## The city's checks and the cues

**What the city earns.** The engine hands App a deed (`onDeed`) once per press or event, never once per frame:
boarding counts only when player 1 pressed the door key within 1.5 s and the boarding was not a network room's
correction, so a script's or a harness's `interact()` earns nothing; the ghost key counts only when the view actually
showed or went away (a single view, no headset, the post chain on). The setters behind the keys (the ghost view's,
rain mode's and the clock's) and the city knobs an agent's act uses earn nothing, because the console, scripts and
agents share them and the console earns for its own commands. Recruiting earns once, when the person arrives, however
they were asked (the console, a voice, `agent hire`), and from the reaction, since the city chose the moment and the
round's actions stay the operator's; so `recruit <skill>` and `recruit listen` at the console earn nothing themselves.
The wardrobe card calls back on every swatch and slider step, so only its first change of a visit that alters the look
earns; the console's `look` and `car` earn for themselves (the Garage card earns nothing: it spends). The keeper's rests and rounds still decide every one of these.

**Deeds by distance** (`src/02_Define_The_Rules/cityDeeds.ts`). Until the third slice the only deeds a visitor could
do without a keyboard were a car's door and a menu item, so on a phone or a controller playing the city earned next
to nothing. Now 250 m driven earns a Piloting check and 120 m walked or run earns one in Architecture and commerce
(the city seen from its pavements). The engine counts the metres in `received()`, from the audited states, and only
those of player 1's own input: `frame()` reads the controls it built from the keys, the stick and the pedals
(`ownDrive`: forward or back pressed at the wheel; `ownWalk`: a move on foot) before a script's walk takes the feet
over, so a harness's walk, a home card that holds the avatar, a teleport, a room's correction and a car rolling with
no pedal pressed count for nothing. When a deed's distance is covered the engine asks the keeper once (`onDeed` now
answers whether a check was made). A check made starts the count again; one the keeper refused, because the skill
rests or the round has no action left, is asked again 20 m on and never banked, so ten minutes of driving make ten
checks, a minute apart, and stopping makes none arrive later. At the posted limit the drive takes a little over
twenty seconds, the walk a minute and a run under half of one, so the pace is the keeper's and the distance only
makes each check a deed. A conversation opened with someone near earns Acoustics and voice, however it was opened
(the T key, the pad, the chip's tap, a greeting): the engine says so from `setTalkingTo`, the one setter a
conversation names its partner through, once for each person named. The debug hook's stand-in partner is never named
there and earns nothing.

**The cues.** One listener in App cues every success and critical success, the console's and the city's alike,
including a hero-point reroll that climbs to one (a reroll that stayed a success paid nothing and is not cued again):

- a short chime in player 1's ears alone (`audio.ts` `CHIME`: a C5 E5 G5 arpeggio for a success, a C4 C6 G6 chord
  for a critical success, rendered once when the soundscape is built), captioned as text with no place
  (`[chime: Piloting, success]`). It never covers a cue or a ping: at the ear it is quieter than the recruitment cue
  from anyone near enough to be asked over (5 m, through the cue's distance and pan), it waits for a cue or a ping
  still sounding (the console's `ping go` cues the mark first), and one that starts over it fades it out;
- on a controller, one 50 ms tap for a success and two for a critical success on the rumble alone (`hal.ts` `PULSE`),
  only while no guardrail signal holds the motors, the screen is not split and the page is shown; on a phone, a 12 ms
  vibration, or two;
  `haptics off` at the console or `?haptics=0` stills both, and the guardrails' rumble with them (the triggers'
  resistance stays);
- the HUD's progress chip: the level, the XP ('420 of 1,000 XP'), the credits, the hero points and the round's pips
  (◆ left, ◇ spent, ↺ the reaction), and for four seconds after a check which degree, in which skill and what it paid,
  with one soft ring around the chip (warmer for a critical success), at most once a second and none when the system
  asks for reduced motion. On a phone (any compact window) there is no chip: one that came and went in the column
  pushed Sloane's chip down under it, and a phone on its side has no column, so until the third slice the standing
  showed only for those four seconds upright and never in landscape. It is a line of the header panel now
  (`WalletLine`, `data-hint="wallet"`), always on screen: `brief` ('Level 3 · 1,250 credits'), the XP as a thin bar
  under it, and for the four seconds what the check paid in the line's own place, white (amber for a critical
  success), so the header keeps its size and nothing moves. A screen reader reads the chip's full words there too.
  The line's box is a little under the header's status line's (19.75 px to 20.5 px), and while the first walk's strip
  stands in the column under the header (a phone held upright, `data-hud="walk-slot"`) the status line steps aside
  for it (`index.css`, the rule on `data-hud-row`): the header and the strip are all that column may hold beside the
  minimap, and 24 px more left the walk's card no band to stand in on a 360 x 552 page.
  A check the city earns makes no toast, unless it found something or had a windfall (`surpriseToast`): the chip and
  the chime's caption report it. Captions only describe sounds
  that play, so with the sound off (`audio off`, `?audio=0`) the chip alone shows it; `audio 0` silences the city and
  keeps every caption, the chime's too.

The chime is rendered before any check, and the first tap is sent from the listener at once rather than on the next
frame. Whether that meets the plan's under-16 ms budget is not measured, and how the tap and the vibration feel on real
pads and phones is unverified.

## The purchase gate

Every purchase in the city goes through the one record, so the credits and what they bought are saved in the same
write and a purchase never takes the credits without the item, or the other way round.

```ts
import { pageProgress } from './07_Execute_Actions/progress.ts'
import { PURCHASE, PURCHASE_TEXT, UNLOCK_SPACE } from './02_Define_The_Rules/progression.ts'

const p = pageProgress()                         // the page's one keeper
p.canBuy('look', 17, 3, 900)                     // what buying would come to, without buying
p.buy('look', 17, 3, 900)                        // PURCHASE.bought, or why not (nothing changes then)
p.owns('property', 2)                            // true once bought
p.spend(250)                                     // credits for a service, not an unlock
p.subscribe(() => { /* the record changed */ })  // returns an unsubscribe
p.record[16]                                     // credits, read-only by convention; level is p.record[14]
```

- **Spaces.** `look` (indices 0 to 1023: the wardrobe, the dyes and the body art), `property` (0 to 63),
  `furniture` (0 to 511) and `car` (0 to 447: the workshop's parts). An index outside its space is `PURCHASE.invalid`. Each selling thread owns its space and
  numbers its own items in it; an index, once shipped, keeps its meaning, since the bit is what the record remembers.
  The claims so far:

  | Space | Indices | Sold by |
  |---|---|---|
  | `look` | 0-511 and 768-1023 | the customizer (wardrobe, dyes, body art) |
  | `look` | 512-767 | the retail storefronts |
  | `property` | 0-63 (the seven homes are 0-6) | the properties |
  | `furniture` | 0-511 | the furnishing of the properties |
  | `car` | 0-267 (268-447 kept for later parts) | the workshop (`src/07_Execute_Actions/carShop.ts`) |

  A storefront's worn line (`look` 512 + its catalogue id) is also what opens it in the wardrobe: until its bit is
  set, the wardrobe card and the console's `look` lock what the line sells on the player's own look
  (`src/07_Execute_Actions/lookLock.ts`). The customizer's own range has no paid unlocks yet.
- **Arguments.** `buy(space, index, levelReq, price)`: `levelReq` a whole number from 1 to 20, `price` a whole number
  of credits from 0 to 2,000,000,000 (0 is a free unlock).
- **Results.** `PURCHASE.bought` (0), `owned` (1, nothing charged), `level` (2), `credits` (3), `invalid` (4), checked
  in that order after `invalid`; `PURCHASE_TEXT[r]` is the plain words for each.
- **Saving.** The keeper saves after every purchase; a store that refuses (a private window) leaves the purchase in
  the page for the visit.

## The console

`progress` prints the status (level, XP, credits, hero points, resolve, the round's actions, the attributes and the
skills); `progress table` the DC, the payouts, the treasure, the degrees and the breadth bonus; `progress jobs` the
three jobs, the run and the marks; `progress swap <1-3>` swaps a job for another kind; `progress train
<skill>` spends an increase; `progress reroll` a hero point; `progress reset --yes` starts a new operator. A console
command that does something in the city and ran without an error earns a check in its skill, printed under its own
lines, when an action is left and the skill is rested; status lines and lists earn nothing. The status refills the
round's pips on the same six-second clock the HUD chip reads, so the two agree. `haptics [on|off]` switches the
controller's rumble and the phone's vibration. The terminal app (`tty`) has no city and says so.

## The progress card

`07_Execute_Actions/ProgressCard.tsx` is the same information with no console, for a phone and a pad: the standing
(level, XP to the next, credits, hero points, resolve, the round's pips), the three jobs (title, count, a bar, what
each pays, a Swap button named in full for a screen reader, then the run in a sentence and how jobs go), the eight
skills (rank, what earns each, `Ready` or the seconds it still rests, its marks and how far the next is, a Train
button on each that can rise while an increase is unspent), the last
check (the console's lines, less its own hints, a multiple written `×2` as the HUD writes it; a Reroll button while a
hero point may reroll it, else why not), the surprises (the odds, the count to the sure bonus, the bonuses and finds
so far) and what pays. Every line is the keeper's: `progress.ts` `cardOf` returns the card as finished words, so the
component is a view and `progress.test.ts` reads the card whole; the buttons go through `progressBridge`, the
console's own `train` and `reroll`, and a refusal is said on the card's one polite live line, never thrown.

- **Ways in.** The HUD's chip is a button on a wide screen, a phone's whole header panel is one (a clear button over
  the panel, so the target is the panel and not a thin line), and the Menu has a Progress item after Console
  (`04_Connect_Hardware/menuItems.ts`, the one list the touch Menu and the pad's menu both read). The Menu offers
  none under the console, where the card never shows. The item's word comes from the language catalogs
  (`menu.progress` in `src/lang/en/menu.ts`); the card itself, like the HUD, is English for now.
- **With the quiet screen** (`idleFade.ts`). The standing rests with the `status` group, on the wide chip and in a
  phone's header alike, and a fresh check holds the glass that shows it out of the rest (`data-fade` is left off
  while `cue` is set), so a payout is never read at 0.3. A phone's header stays a panel first: at rest its button
  takes no pointer (`index.css`, on the fade's own condition), so a press there wakes the header and the look area
  under it takes the touch, exactly as before the button; lit, a tap opens the card. The waking press lights the
  header as the finger goes down, so a browser may hand that tap's click to the button after all:
  `headerPress.ts` counts a click only when a pointer went down on the button itself (or the click has no pointer
  behind it: a key, a switch, a screen reader). The wide chip is a control like the microphone's pill and is pressed
  at rest as at any other time.
- **One card at a time.** Opening it puts the wardrobe, a shop's card and a home's doorstep card away; the console,
  any of those three opening, or the city halting puts it away. It is drawn only while open (each opening starts
  quiet), never over the veil, the console or a halted city, and it does not go with the H key.
- **Input.** The city's keys and mouse are held under it as under the other cards (`input.suspend`), by an effect
  of its own in `App.tsx` declared after the cards' effect, so in a commit where both run it has the last word; it
  gives every reason the two older sites give and its own. Player 1's pads are borrowed from the game for as long as
  the card reads them (`keysHost.ts` `lend('progress', ...)`, the way the pad's menu borrows them: stillness, and no
  press but the microphone's mute), so the south button presses the card's button and never a car's door. South and
  the d-pad are `padNav.ts` `usePadNav`; east closes, and the menu button too unless one hand is chosen (there it is
  that hand's press or next); a stick scrolls the card. While a proposal's action card waits, the pad is that
  card's. The touch controls stay, as under a shop's card.
- **Focus after a press.** A Train or Reroll button is often gone once it has done its work, and a focus left on
  nothing sends a pad's next south press to the first button (Close). So: a pointer's press (a click with
  `detail` 1 or more) gives the focus back to the card itself; a key's or a pad's press (`detail` 0) keeps it on
  the button while it stands, else moves it to the button now in that place among the same kind (the next skill's
  Train), else to the card. It never moves on to a button that does something else, so a second press can spend a
  second increase but never a hero point. Enter's key repeat is refused on the card's buttons (Space presses on
  release, so it has none).
- **Not shown:** a real pad or phone; a screen reader on the card.

## Not built

- **Anything hidden about a reward.** The first two slices declined the plan's surprise multiplier, its pity counter
  and its drops outright. In December 2026 the owner asked for all of it back, shown openly, and the third slice
  built it that way ("Surprises" above): a bonus, a windfall and a find, each at fixed odds that `progress table`
  prints, with the count to the sure bonus on screen. What stays out is the hidden part of the plan: a multiplier
  scaled by a running expectation of what would surprise this player most (word 22 of its record), a pity counter
  the player cannot read, and odds that shift with how long someone has played or been away.
- **Drop tokens** and any real money: a find is a line of the shops', owned at once, and credits are earned in the
  city and spent in the city, nothing else. Nothing can be bought with money, and no chance is ever paid for.
- **The plan's conditioning vocabulary** stays out of the product's text; a check says what it paid and nothing
  more.
- **From the grind (the fourth slice):** a reward for coming back on a day or at an hour; a job, a run or a bonus
  that runs out; anything lost for being away; a head start on a bar that is not real progress; a paid way to
  finish, skip or reroll a job; a leaderboard; and any chance in what a job, the run or a mark pays. "The work that
  repeats" above says why each is out.
- **From the pasted rest-at-home spec:** a rest at the start or the end of a session (a session
  starts when the page mounts, before the city exists, the avatar always spawns on a sidewalk, and a page has no
  reliable moment when a session ends; a reward at a session's end is also a reason to come back on a timer, which
  "Pace" above rules out); a passive rest on walking in (it would give a hero point for crossing a doorway after every
  reload, and be invisible to anyone who missed a toast); a bonus counted in minutes (a clock would run while the
  page is hidden and break "the same record always rolls the same next check", so the bonus lasts 30 checks); and the
  spec's status-effect wording (the product says "Rest" for the action and "prepared" for the bonus; `NOTICE.md`
  carries the attribution).

## Next

- Done in the second slice: the cues (the chime, the controller's tap and the phone's vibration, the HUD chip) and
  the checks the city itself earns (above).
- Done in the third slice (December 2026, after the progression was found as good as off on a phone): the
  standing always on a phone's screen, and the deeds by distance and the conversation's, so playing the city pays on
  every device.
  The same slice added the surprises (a bonus, a windfall, a find), on the owner's decision.
  And it added the progress card (above): the standing, the skills, Train and Reroll with no console.
- Done in the fourth slice (26 December 2026): the work that repeats (jobs, the run, marks), by counts and never
  by clocks, with its research and the law it was read against written down above.
- Left: an action card's cost in pips. For the grind: jobs for the other things the city offers once their threads
  land (a race, a delivery, a home furnished), in the same five-kinds table; a real phone, pad and headset have not
  shown any of it yet.
