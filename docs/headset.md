# The headset mode: the evidence it rests on

`MANUAL.md` ("Headsets (WebXR)") says how to use the headset mode and what it does. This page says why it does it that
way: the question behind each choice, the studies read, what the code does with them, and what nobody knows yet.

**The mode is experimental and has not been run on a physical headset.** Nothing below says that it is comfortable or
safe. The studies tried other programs on other hardware; a default taken from one is a place to start, not a result
about this city.

How the sources were read (26 December 2026). Each one listed at the end was opened that day: the paper or its record
with the abstract. Where only an abstract was read the list says so. Findings that were only remembered, or seen in a
search result, are left out. "Proposal" means a number of ours that no study fixes. "The platform guidance" is a
headset platform's published advice to developers: practice, not a measurement.

## 1. What makes a place feel like one

Being there has two parts that fail differently (Slater 2009; Slater et al. 2022). *Place illusion* is the sense of
being somewhere: it comes from the view answering the head and the body exactly as the world would, it breaks on a
hitch, and it comes back. *Plausibility* is the sense that what happens is really happening: it comes from a world
that answers the person in it, and once it has failed it does not form again.

| Question | What was read | What the city does |
|---|---|---|
| What buys the most presence? | Across 83 studies tracking, stereo and field of view mattered significantly more than image or sound quality (Cummings and Bailenson 2016, abstract) | The head's pose reaches the camera untouched: nothing smooths, scales, delays or limits it, on foot or at the wheel (`head.ts`) |
| Does walking with one's own legs matter? | People who walked, really or in place, reported more presence than people who pushed a button to fly (Usoh et al. 1999, n = 33) | A wearer who steps through their own room walks in the city: the body comes after the head from 25 cm away and stops under it within 6 cm, and the view does not move for it (`HeadRig.follow`; the distances are proposals) |
| What breaks plausibility? | A world that does not answer, and people who repeat themselves (Slater et al. 2022) | A press that asks for what a headset cannot show is told so: a shop's and a home's card, the on-screen keys, a talk with a passer-by. A door says that there is none in reach, or why it stays shut, and a question an agent asks can be answered inside. A press that means nothing where the wearer is (a handbrake on foot) still does nothing and says nothing |
| Is a drawn body always better than none? | People restored the virtual body first in 81.2% of choices (Skarbez et al. 2017, n = 21, preprint). But one that tapped out of time with its wearer lowered presence and ownership (Steed et al. 2016, n = 59; its authors call the evidence tentative) | No hands or controllers are drawn yet, and none may be until they can stand where the real ones are |
| Does touch add anything? | An 80 ms pulse in the hand at each contact, with the sight of it, raised rated presence (Gibbs, Gillies and Pan 2022, n = 23, partial eta squared .38); a plainly unrealistic pulse still helped (Cooper et al. 2018, n = 17) | Short pulses for contacts, doors, refusals, pings, snap turns and the menu (`xrHaptics.ts`). None is stronger than 0.8 of full or longer than 120 ms. That a pulse eases sickness was found in no study read, so nothing says it does |
| And sound? | A soundscape raised rated presence from about 44 to about 70 of 100 (Kern and Ellermeier 2020) | The city's sound already comes from where things are, heard from the head's own place; the headset uses it as it is |

## 2. Sickness

About one person in six left headset experiments early because they felt ill (Saredakis et al. 2020: a mean of 15.6%
over 46 experiments), and in 30 minutes of travel through a virtual city, at 3 to 59 m/s, nausea was significant after
10 minutes and still rising at 30 (So, Lo and Ho 2001, n = 96). So comfort is a set of choices the wearer can reach at
any moment, not one setting that suits everyone: in one study 9 people of 25 were sicker with the method that was
gentler on average (Clifton and Palmisano 2020, abstract).

| Question | What was read | What the city does |
|---|---|---|
| Turn smoothly or in snaps? | Snaps scored 29.8 against 48.1 on the Simulator Sickness Questionnaire (Farmani and Teather 2020, n = 28 between subjects, p = .026). The study snapped by 22.5 degrees with a short fade and dropped 30 and 45 in piloting; the platform guidance offers 30, 45 and 90 | The body turns in snaps only: 30 degrees at first, 15, 22.5 or 45 by choice. There is no smooth turn on anything a wearer can hold: a pad, a mouse and a finger on the page's screen turn them in the same snaps. The fade is a choice, off until chosen, because section 5 allows one a second and a quick turn is several snaps |
| How fast on foot? | Nausea rose with speed from 3 to 10 m/s and then levelled off (So, Lo and Ho 2001; the slowest speed tried was 3.3 m/s) | 1.4 m/s walking and 2.8 running at first (the platform guidance's figures), where the flat page has 2.0 and 5.2 |
| Ease into a walk, or start at once? | Steady motion gave significantly less sickness than motion that kept changing (Bonato et al. 2008, abstract) | The stick sets the pace at once, up to a walk or a run: the headset mode adds no ramp at either end |
| What about a view that jumps? | The platform guidance asks for a quick fade; no trial of one was read | A seat, a recentre and a teleport are hidden behind black: 120 ms, then clear over 250 ms (proposals). Section 5 allows one a second, so of two jumps in the same second the second shows |
| Kerbs, bumps, a rolling chassis? | An independent visual background lowered reported sickness in a driving simulator (Duh, Parker and Furness 2004, abstract); of three aids only a horizon fixed to the earth helped, modestly (Hemmerich, Keshavarz and Hecht 2020, n = 22); the platform guidance is against vertical motion the wearer did not start | The driver's view stays level whatever the chassis does, there is no head bob and no shake, and kerbs are eased unless the wearer switches that off |
| Is the driver spared, as in a real car? | On a screen yes: 15.4% of drivers against 69.2% of passengers fell ill (Dong, Yoshida and Stoffregen 2011, preprint). In a headset it is not settled: drivers were sicker than passengers in one study (Venkatakrishnan et al. 2020, abstract); in another the total scores did not differ and nausea was higher when riding (p = .025), but 43 of its 75 people sat at monitors and only 32 wore a headset (Gabes and Mühlberger 2024) | Nothing claims that driving is the easy part. The notice says to sit down to drive and to stop at the first sign |
| Does narrowing the view help? | On foot it did in three studies (Fernandes and Feiner 2016, press release only, n = 30; Teixeira and Palmisano 2021, abstract, n = 40; Al Zayer et al. 2021, abstract, n = 28). In a racing game it did not, and people missed more of what was there (Shi et al. 2021, n = 32) | It is not built |
| How long at a time? | See above: ill after 10 minutes, worse at 30. Being ill became rarer over ten sessions however far apart they were (Howarth and Hodder 2008, abstract, n = 70) | A reminder after 30 minutes, then every 30, that the wearer can move or switch off. The mode pays nothing for a longer session |

## 3. Height and scale

People judge how far away things are by the eye height their own body has, standing or sitting. With the virtual eye
50 cm under it, a distance judged 4.04 m was judged 5.23 m, about 29% longer; 50 cm above, about 22% shorter; and for
people who sat, with the view 50 cm above their own eyes, about 19% shorter (Leyrer et al. 2015, five experiments, n
from 19 to 54). So a wearer on their feet keeps their own height.

For a wearer in a chair the city makes a choice that this study counts against. With the posture on Automatic, a head
under 1.35 m when it is captured (a proposal) is taken for a seated person's and lifted to the body's own eye height.
The reason is another one: the city's people stand, and whoever sits would look up at all of them; and the platform
guidance is against taking a seated person's height above the floor as it is. The price may be the study's last figure,
distances judged too short. `Standing` in the menu gives a seated wearer their own height back, and settles a guess that
was wrong. Which of the two people in chairs would choose here, nobody has asked them. Sitting or standing made no
difference to sickness in the one comparison read, and standing raised presence (Clifton and Palmisano 2020).

## 4. Words in the city

A pixel has no size in a headset; an angle has. One dmm is one millimetre seen from a metre away, about 0.057 degrees.

| Question | What was read | What the city does |
|---|---|---|
| How large? | Fluent reading needs an x-height of about 0.2 to 2 degrees (Legge and Bigelow 2011). Wearers who set their own size chose 16 to 18 dmm for sentences and 27 to 32 for labels, and a contrast of at least 7 to 1 (Kojic et al. 2020, n = 22) | 24 dmm for text and 32 for captions, with two larger steps up to 40 and 60 that follow the page's caption size; light letters on a backing that is all but opaque |
| How far away? | What is read stands best near the distance the lenses focus at (Shibata et al. 2011); the platform guidance keeps it a metre away or more | The plate 1.6 m from the eye on foot, about a metre at the wheel; the menu 1.3 m |
| Fixed to the head, or to the place? | Fixed to the head a paragraph had the most errors, the highest workload and the lowest preference of six placements (Rzayev et al. 2021, n = 18, no significance tests). For subtitles in 360 degree video the one that went with the head did best, because it was easy to find (Brown et al. 2018, read through a mirror) | The plate stands still while it can be read where it is, and comes round once the head has turned 30 degrees from it (a proposal). It sits 17 degrees under eye level, where the eyes rest |
| What do people who do not hear need? | A pulse to draw attention and a picture to say what it was, and not too many captions at once (Jain et al. 2021, 11 people) | Up to three captions with where each sound came from, on the plate; `Alerts only` keeps the pulses that ask to be noticed |

## 5. The flash rule

Flashing light and patterns can cause seizures in up to about 1 person in 4,000, most often between 11 and 20 (Fisher
et al. 2022). The web's own rule allows no more than three flashes in any second, a flash being a pair of opposing
changes of a tenth or more in relative luminance, unless the flashing area is small (WCAG 2.2, criteria 2.3.1 and
2.3.2). What counts as small there is worked out for a screen seen from a distance, so for what this mode draws the
exception is not used. Its own rule is stricter: **no place in the view is made another picture more than three times
in any second** by anything that this mode draws, turns or moves, however small the place is; and nothing pulses in a
saturated red, which the brand's crimson is.

Three changes are one and a half flashes. The dip to black over a jump of the view comes on top: two more changes, once
a second at most. So the most that one place is given in a second is five changes, two and a half flashes, where the
web's rule allows three.

Every row of the menu has a clock that remembers its last three changes (`xrMenu.ts` `XrPace`), and all that is round
the menu has one between them (`xrWearer.ts`): the words, the speed, the light of the city, every turn and every jump of
the view. A place the words have just left is the city's again, so clocks of their own would add up there. A clock is
asked before something else is drawn, and what may not be drawn yet is drawn later: the rule delays what a hand asked
for and does not lose it. What comes in one frame is one change.

| What changes | How it is held |
|---|---|
| A row of the menu: its light, its words, the menu as it comes, goes or turns its page | A clock for every row. A stick held on moves the light after 500 ms and then every 340 ms, and a push that comes too soon is made as soon as it may be. A gaze has to rest on a row for 130 ms, so a head that trembles, or only passes over the rows, lights nothing (`XR_MENU`). A menu that was put away takes no press from that moment, and leaves the picture within a second |
| The words on the plate, and the speed at the wheel | The city's facts are read just under twice a second (`WEARER.readMs`), and the words always leave one of the second's changes to the wearer's hand. So the stick is answered in the next frame however much the city has to say, and what is said or asked shows at once, within half a second, or with the next turn |
| The plate, for a system that asks for less motion | It jumps after the head instead of gliding, and each jump counts as new words do |
| The light of the whole city, as the clock is put on or back | Whether a hand, a script or a typed command asks: hours that come faster than the light may change are paid in one change. It counts as a turn does |
| A turn by stick, pinch, pad, mouse or finger | A snap makes every point of the view another one, so there are three in any second and a third of a second between two. The turns of quicker flicks are owed, and made together in the next |
| A jump of the view: a seat, a recentre, wherever a room or a program puts the body | Hidden by black, once a second at most (`XR_FADE.minGapMs`). One that black cannot hide counts as a turn does, and until it may be made the wearer stays where they were and only their own head moves the view (`head.ts` `mayJump`). A car's door that is pressed again and again waits its turn |
| Rain mode | Not drawn in a headset: a single point of it was counted flashing up to six times in a second (below) |

What the rule does not hold:

- The wearer's own head, and the plate that glides after it. Looking round at night sweeps lit windows and lamps over
  the eyes, as it does in a street.
- What walking and driving pass. Along a street of the start city the lamps stand in pairs 20 m apart, so about one pair
  passes every two seconds at the limit of 40 km/h. A body that a room pushes along by less than half a metre at a time
  is walking, to this mode.
- The city's own signals, which are small in the view: a service vehicle's amber beacon flashes twice a second and an
  aircraft's light just under that.

**What was counted.** On 27 December 2026 this project counted flashes, from the web's definition, in pictures of the
built page: 512 by 384 points at the lowest quality, thirty a second, worked out for the wider angle of a headset. It
is a yardstick of our own and no certified test, and no headset took part. The web's limit is 25% of any ten-degree
patch of the view. For a viewer who stands still, rain mode reached 5.9% of the worst patch at the most streams any
tier draws, so it stays under that limit; the rule above is stricter, and that is why the rain is left out here. A
smooth turn went far over it, with the rain or without: 81% of the worst patch at 23 degrees a second, 98 to 100% at
69. What flashes in a turn is the plain city, its windows, shop fronts and lamps, by day as by night. That is one more
reason to turn in snaps.

The clocks are held by tests that press, turn, look about and send news all at once, for minutes of the city's time,
while a script sets the clock and a room moves the wearer in every frame (`xrWearer.test.ts`, `xrCity.test.ts`). Nobody
has measured the picture that an eye gets in a headset, and the rule lowers a risk without ending it: the notice says to
stop when sight or awareness changes.

## 6. What is measured of a person

A headset measures how a person moves, and with that much else about them. So the mode asks a browser for as little as
it can (`webgpu`, and a floor where there is one: no hand joints, no outline of the room), uses what it gets inside
the frame, and keeps nothing: no pose and no height is stored or sent. What is kept between visits is nine choices from
fixed lists. Two paths would have carried a wearer's own movements further, and they are kept from it: in a shared room
and during a recording the body stands where the sticks left it instead of coming after the wearer's steps, and a
recording's rows hold the body's eye instead of the camera's (`engine.ts` `bodyOnRecord`).

One thing that is worked out from the head does go that way. A walk by stick or pinch goes where the wearer looks, so in
a shared room, or in a recording, the way somebody walks shows the way they faced, as it does from a flat screen. The
notice says so (`HEADSET_NOTICE.reads` and the line under it), and the comment beside those lines says what must change
if the code ever does.

## 7. What has been checked, and what has not

Checked in Node, on every change: the arithmetic of the head rig (a captured wearer, their own steps, a wall, a seat,
a lost pose), the fade and the clocks of the flash rule, the controllers of the public registry in every shape, the menu
and the plate, the words of the notice; and the city's own frame, run with a made-up wearer, controllers and pad: every
row of the menu does what it says, a question is answered, doors, turns, pulses and words come when they should
(`xrCity.test.ts`). Checked in a browser with an emulated headset, on every change: that a session starts only from the
notice, asks for no more than it uses, draws two eyes that differ as two eyes do, answers the sticks and the head, and
gives the flat page back.

Not checked by anything here: a real headset, its lenses, tracking, timing and controllers; the frame rate and its
hitches, which matter to how a wearer feels (Stauffert, Niebling and Latoschik 2020: even an occasional spike of
latency contributes to sickness); whether the words can be read; whether the pulses are felt; and how anybody feels in
it.

**How to find out.** A first run by one person with a headset can answer the plain questions: does it start, is the
world upright and the right size, can the plate be read, does the menu open, does taking the headset off end it. What
it does to people needs people. The usual method is the Simulator Sickness Questionnaire before and after and one
spoken number from 0 to 20 every minute (Keshavarz and Hecht 2011, abstract), on a fixed route: five minutes on foot
and five at the wheel, each setting compared within the same people on different days. The studies above used 20 to 40
people for a comparison; fewer will not tell an effect from noise. Taking part has to be free and informed, anyone may
stop at any moment, and at a university it is a matter for the research ethics board first.

## 8. Left out, on purpose

- **Smooth turning**: sections 2 and 5.
- **A narrowed view while moving**: section 2. The evidence for it on foot is fair, so this is the first thing to
  settle next.
- **Rain mode in a headset**: section 5.
- **Teleporting instead of walking**: gentler on average and worse for 9 people of 25 (section 2), and a city is there
  to be walked.
- **Anything that pays for time spent in the headset**: section 2.

## Sources

- Al Zayer, M., Adhanom, I. B., MacNeilage, P., Folmer, E. (2021). Field-of-view restriction to reduce VR sickness
  does not impede spatial learning in women. *ACM Transactions on Applied Perception* 18(2). doi:10.1145/3448304.
  Abstract.
- Bonato, F., Bubka, A., Palmisano, S., Phillip, D., Moreno, G. (2008). Vection change exacerbates simulator sickness
  in virtual environments. *Presence* 17(3), 283-292. Abstract.
- Brown, A., Turner, J., Patterson, J., Schmitz, A., Armstrong, M., Glancy, M. (2018). Exploring subtitle behaviour
  for 360 degree video. White Paper WHP 330. Read through a mirror of its page.
- Clifton, J., Palmisano, S. (2020). Effects of steering locomotion and teleporting on cybersickness and presence in
  HMD-based virtual reality. *Virtual Reality* 24, 453-468. doi:10.1007/s10055-019-00407-8. Abstract.
- Cooper, N., Milella, F., Pinto, C., Cant, I., White, M., Meyer, G. (2018). The effects of substitute multisensory
  feedback on task performance and the sense of presence in a virtual reality environment. *PLoS ONE* 13(2), e0191846.
  doi:10.1371/journal.pone.0191846.
- Cummings, J. J., Bailenson, J. N. (2016). How immersive is enough? A meta-analysis of the effect of immersive
  technology on user presence. *Media Psychology*. doi:10.1080/15213269.2015.1015740. Abstract.
- Dong, X., Yoshida, K., Stoffregen, T. A. (2011). Control of a virtual vehicle influences postural activity and
  motion sickness. *Journal of Experimental Psychology: Applied*. Preprint.
- Duh, H. B.-L., Parker, D. E., Furness, T. A. (2004). An independent visual background reduced simulator sickness in
  a driving simulator. *Presence* 13(5), 578-588. Abstract.
- Farmani, Y., Teather, R. J. (2020). Evaluating discrete viewpoint control to reduce cybersickness in virtual
  reality. *Virtual Reality*. doi:10.1007/s10055-020-00425-x. Author's copy.
- Fernandes, A. S., Feiner, S. K. (2016). Combating VR sickness through subtle dynamic field-of-view modification.
  *IEEE Symposium on 3D User Interfaces*. Press release only.
- Fisher, R. S., and others (2022). Visually sensitive seizures: an updated review by the Epilepsy Foundation.
  *Epilepsia* 63, 739-768. doi:10.1111/epi.17175.
- Gabes, M., Mühlberger, A. (2024). Driving simulation: the effects of interactivity and presentation setting.
  *Frontiers in Virtual Reality* 5, 1484739. doi:10.3389/frvir.2024.1484739.
- Gibbs, J. K., Gillies, M., Pan, X. (2022). A comparison of the effects of haptic and visual feedback on presence in
  virtual reality. *International Journal of Human-Computer Studies* 157, 102717. doi:10.1016/j.ijhcs.2021.102717.
- Hemmerich, W., Keshavarz, B., Hecht, H. (2020). Visually induced motion sickness on the horizon. *Frontiers in
  Virtual Reality* 1, 582095. doi:10.3389/frvir.2020.582095.
- Howarth, P. A., Hodder, S. G. (2008). Characteristics of habituation to motion in a virtual environment. *Displays*
  29(2), 117-123. Abstract.
- Jain, D., Junuzovic, S., Ofek, E., Sinclair, M., Porter, J. R., Yoon, C., Machanavajhala, S., Morris, M. R. (2021).
  Towards sound accessibility in virtual reality. *ICMI '21*. doi:10.1145/3462244.3479946.
- Kern, A. C., Ellermeier, W. (2020). Audio in VR: effects of a soundscape and movement-triggered step sounds on
  presence. *Frontiers in Robotics and AI* 7, 20. doi:10.3389/frobt.2020.00020.
- Keshavarz, B., Hecht, H. (2011). Validating an efficient method to quantify motion sickness. *Human Factors* 53(4),
  415-426. doi:10.1177/0018720811403736. Abstract.
- Kojic, T., Ali, D., Greinacher, R., Möller, S., Voigt-Antons, J.-N. (2020). User experience of reading in virtual
  reality: finding values for text distance, size and contrast. arXiv:2004.01545.
- Legge, G. E., Bigelow, C. A. (2011). Does print size matter for reading? A review of findings from vision science
  and typography. *Journal of Vision* 11(5), 8. doi:10.1167/11.5.8.
- Leyrer, M., Linkenauger, S. A., Bülthoff, H. H., Mohler, B. J. (2015). The importance of postural cues for
  determining eye height in immersive virtual reality. *PLoS ONE*. doi:10.1371/journal.pone.0127000.
- Rzayev, R., Ugnivenko, P., Graf, S., Schwind, V., Henze, N. (2021). Reading in VR: the effect of text presentation
  type and location. *CHI '21*. doi:10.1145/3411764.3445606.
- Saredakis, D., Szpak, A., Birckhead, B., Keage, H. A. D., Rizzo, A., Loetscher, T. (2020). Factors associated with
  virtual reality sickness in head-mounted displays: a systematic review and meta-analysis. *Frontiers in Human
  Neuroscience* 14, 96. doi:10.3389/fnhum.2020.00096.
- Shi, R., Liang, H.-N., Wu, Y., Yu, D., Xu, W. (2021). Virtual reality sickness mitigation methods: a comparative
  study in a racing game. *Proceedings of the ACM on Computer Graphics and Interactive Techniques* 4(1).
  doi:10.1145/3451255.
- Shibata, T., Kim, J., Hoffman, D. M., Banks, M. S. (2011). The zone of comfort: predicting visual discomfort with
  stereo displays. *Journal of Vision* 11(8), 11. doi:10.1167/11.8.11.
- Skarbez, R., Neyret, S., Brooks, F. P., Slater, M., Whitton, M. C. (2017). A psychophysical experiment regarding
  components of the plausibility illusion. *IEEE Transactions on Visualization and Computer Graphics*. Preprint.
- Slater, M. (2009). Place illusion and plausibility can lead to realistic behaviour in immersive virtual
  environments. *Philosophical Transactions of the Royal Society B* 364, 3549-3557. doi:10.1098/rstb.2009.0138.
  Abstract.
- Slater, M., Banakou, D., Beacco, A., Gallego, J., Macia-Varela, F., Oliva, R. (2022). A separate reality: an update
  on place illusion and plausibility in virtual reality. *Frontiers in Virtual Reality* 3, 914392.
  doi:10.3389/frvir.2022.914392.
- So, R. H. Y., Lo, W. T., Ho, A. T. K. (2001). Effects of navigation speed on motion sickness caused by an immersive
  virtual environment. *Human Factors* 43(3), 452-461.
- Stauffert, J.-P., Niebling, F., Latoschik, M. E. (2020). Latency and cybersickness: impact, causes, and measures. A
  review. *Frontiers in Virtual Reality* 1, 582204. doi:10.3389/frvir.2020.582204.
- Steed, A., Friston, S., Murcia López, M., Drummond, J., Pan, Y., Swapp, D. (2016). An "in the wild" experiment on
  presence and embodiment using consumer virtual reality equipment. *IEEE Transactions on Visualization and Computer
  Graphics* 22(4), 1406-1414. doi:10.1109/TVCG.2016.2518135.
- Teixeira, J., Palmisano, S. (2021). Effects of dynamic field-of-view restriction on cybersickness and presence in
  HMD-based virtual reality. *Virtual Reality*. doi:10.1007/s10055-020-00466-2. Abstract.
- Usoh, M., Arthur, K., Whitton, M. C., Bastos, R., Steed, A., Slater, M., Brooks, F. P. (1999). Walking >
  walking-in-place > flying, in virtual environments. *SIGGRAPH 99*, 359-364.
- Venkatakrishnan, R., and others (2020). Comparative evaluation of the effects of motion control on cybersickness in
  immersive virtual environments. *IEEE VR 2020*, 672-681. Abstract.
- World Wide Web Consortium. *Web Content Accessibility Guidelines (WCAG) 2.2*, success criteria 2.3.1 and 2.3.2 and
  the definition of the flash thresholds.
