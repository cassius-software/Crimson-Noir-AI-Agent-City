# Homes you use: the design and the research behind it

This is why the furniture in a home does something, why the second furniture collection has the sizes and prices it
has, and what the evidence for each choice is and is not. `MANUAL.md` ("Using what stands in your home") says how to
use it. The implementation:

- `src/02_Define_The_Rules/homeUse.ts`: what each furniture line is for, and which piece a look picks. Pure.
- `src/02_Define_The_Rules/homeLayout.ts`: the nineteen lines' shapes, and where a piece may stand.
- `src/07_Execute_Actions/homeView.ts` and `engine.ts`: an owned room's pieces as a look meets them, and the E key.
- `src/07_Execute_Actions/homeUseHost.ts` and `HomeUsePrompt.tsx`: what each use opens, and the prompt that names it.

## What was asked

The owner asked (26 December 2026) for more customization of indoor spaces and real estate, "more especially related to
practical use", with research behind it, and for everything to stay inside Ontario law.

Before this change nothing in a home could be used. A player could furnish a room, post agents at its workstations and
rest from a card, but a desk or a bed only took up floor.

## How the research was done, and its limits

Six fields were searched: rooms as a place to work from, housing in games, the psychology of interiors, presence in a
headset, real dimensions, and fair pricing. A second pass then tried to refute each finding against the saved text of
its source, and only what survived is used here. Three limits are worth knowing:

- Most sources were read as their published abstract, record or an open copy, not always as the full paper. A finding
  that could be confirmed only by its title is not cited as a finding.
- Nearly every study tested real rooms or older software. None tested furniture as a control in a city like this one.
  Where a rule rests on carrying a finding over, it says so.
- Furniture sizes marked "usual" below are trade norms the checkers could not confirm in an opened source.

The legal side is the separate report on Ontario law; this page only keeps its rules for homes.

## The decisions

**1. A room is a flat map of commands, not a walk.** Any useful piece in view works from where you stand: look at it
and press E, or tap the prompt. In a controlled test, a flat map with every command in a fixed place beat menus for
people who knew it (1.57 s against 2.11 s and 2.40 s) and cost newcomers nothing [1]. Depth added no speed over a flat
layout (6.77 s against 5.98 s, not a significant difference), though people liked it more [2]. So the gain is in fixed
places, and walking to them would only spend it.

**2. One line, one use, everywhere.** A bed is rest in every home and on every device, and a line's use never changes
once it has shipped. Commands tied to objects in a real room were learned in sets of 48 and still recalled after a
week, and a mapping somebody else chose worked as well as one's own [3].

| Piece | What it does |
|---|---|
| Bed, sofa | rest (the home's comfort sets what a rest gives) |
| Console station | opens the console |
| Executive desk | your progress |
| Bookcase | the lessons |
| Wall display | the team at work |
| Server rack | this machine's hardware |
| Armoire | the wardrobe |
| Holographic city table | the next home you own |

**3. Three cues, never the place alone.** A useful piece has its own silhouette, and the prompt names both the piece
and what it does. Location is a weaker key than a name, and it gets worse as a set grows [4]; asked to rank what
helped them, people put the picture and the label above the place [5].

**4. Furniture reminds; it never gates.** Everything a piece opens is also in the menu, at the console or on the home's
card, so nobody has to own, find or walk to a thing to reach a function. A working week inside a headset cost people
about a third more effort than a desk did [6], so no function depends on one either.

**5. Nothing moves by itself.** No automatic tidying, no reordering, no grade for a neat or a messy room. Fixed places
are what is learned [7]; people who arranged their own office and then had it rearranged lost part of what arranging
it had given them [8]; and the claim that disorder makes people creative failed when it was tested again [9].

**6. The basics come first.** The second collection is the everyday pieces a home was missing. The bed, the table and
the lamp ask level 1 and cost 150 credits together, which is what a new operator starts with, so a first home can be
furnished in the first minute. Being able to customize raised motivation and the wish to play again over about ten
hours of play in one small study [10]; that is a reason to offer it early, not a promise about anyone.

**7. Nothing owned is ever taken back.** No upkeep, rent, decay, expiry, daily visit, countdown or draw. A well-known
early online world let houses decay when their owners stayed away, and its designer recorded that players resist any
rule that takes things away [11]. Playing by appointment is catalogued as a dark pattern [12], and players describe
such rewards as a chore or a fear of missing out as often as fun [13].

**8. Real sizes.** Heights are a real piece's, because a seat or a counter at the wrong height is what reads as fake;
only a width or a depth is trimmed to whole cells of 0.778 m. In a headset distances read short whatever one builds
(68 to 82 percent of the true distance, by measure and device) [14], so rooms are built true and not stretched to
compensate.

| Piece | Footprint, cells (m) | Height, m | Basis |
|---|---|---|---|
| Oak platform bed | 2 x 3 (1.56 x 2.33) | 0.58 top, 1.10 headboard | usual two-person size |
| Mirrored oak armoire | 2 x 1 | 2.10 | usual |
| Galley kitchen counter | 3 x 1 | 0.91 worktop | kitchen planning guideline [15] |
| Limestone kitchen island | 2 x 1 | 0.91 | the same |
| Oak dining table and bench | 3 x 2 | 0.76 table, 0.45 bench | the same (0.61 m a diner) |
| Daylight floor lamp | 1 x 1 | 1.75 | usual |
| Wall display and credenza | 3 x 1 | screen centred at 1.40 | usual |
| Quiet server rack | 1 x 2 | 2.00 | a full rack is 2.04 m tall |
| Jade plant in a stone planter | 1 x 1 | 1.50 | chosen |
| Wool lounge armchair | 1 x 1 | 0.42 seat, 0.85 back | usual |

A free cell is at least 0.758 m wide. People walk through an opening without turning their shoulders from about 1.3
times shoulder width [16], so one free cell serves a shoulder width up to 58 cm. It is still narrower than a real
barrier-free door, so nothing here is called accessible or built to code.

## What the product does not claim

- No furniture, colour, light, plant or ceiling changes how well anyone, or any agent, works. Red and blue rooms do not
  make people careful or creative: the claim failed a direct replication [17] and red's effect on tests vanishes once
  publication bias is corrected for [18]. Curves are liked in objects but not measurably in rooms [19]. A picture of
  nature lifts mood far less than nature does [20].
- No furniture is faster than the console until it has been measured here. That is a test to run, not a line to print.
- Homes, deeds and furniture are parts of the game. They have no cash value, cannot be sold on or cashed out, and are
  never described as an investment.

## References

1. Scarr, Cockburn, Gutwin, Bunt (2012). Improving command selection with CommandMaps. CHI '12, 257-266.
   doi:10.1145/2207676.2207713. 18 people; one laboratory.
2. Cockburn, McKenzie (2001). 3D or not 3D? Evaluating the effect of the third dimension in a document management
   system. CHI 2001. 28 people; their 2002 study of 69 people agrees.
3. Perrault, Lecolinet, Bourse, Zhao, Guiard (2015). Physical loci: leveraging spatial, object and semantic memory for
   command selection. CHI 2015, 299-308. A real room; one paper.
4. Jones, Dumais (1986). The spatial metaphor for user interfaces: experimental tests of reference by location versus
   name. ACM Trans. Office Information Systems 4(1), 42-63. doi:10.1145/5401.5405.
5. Czerwinski, van Dantzich, Robertson, Hoffman (1999). The contribution of thumbnail image, mouse-over text and spatial
   location memory to web page retrieval in 3D. INTERACT '99. 9 people.
6. Biener and others (2022). Quantifying the effects of working in VR for one week. IEEE TVCG. arXiv:2206.03189. 16 of
   18 people finished; task load 46.5 against 34.4.
7. Scarr, Cockburn, Gutwin (2012). Supporting and exploiting spatial memory in user interfaces. Foundations and Trends
   in Human-Computer Interaction 6(1), 1-84. doi:10.1561/1100000046. A review.
8. Knight, Haslam (2010). The relative merits of lean, enriched, and empowered offices. J. Experimental Psychology:
   Applied 16(2), 158-172. Read as its abstract; no independent repeat was found.
9. Manzi, Durmysheva, Pinegar, Rogers, Ramos (2019). Workspace disorder does not influence creativity and executive
   functions. Frontiers in Psychology 9, 2662. doi:10.3389/fpsyg.2018.02662. 100 people.
10. Turkay, Adinolf (2015). Cyberpsychology 9(3), article 2. doi:10.5817/CP2015-3-2. 66 people; one study.
11. Simpson (1999). The in-game economics of a persistent online world. Read as archived at gwern.net. A designer's
    account of one game.
12. Zagal, Björk, Lewis (2013). Dark patterns in the design of games. Foundations of Digital Games 2013.
13. Daily quests or daily pests? The benefits and pitfalls of engagement rewards in games (2022). Proc. ACM on
    Human-Computer Interaction 6. 178 people; read as its abstract.
14. Creem-Regehr, Stefanucci, Bodenheimer (2022). Perceiving distance in virtual reality. Phil. Trans. R. Soc. B 378,
    20210456. doi:10.1098/rstb.2021.0456. Kelly, Doty, Ambourn, Cherep (2022). Frontiers in Virtual Reality 3, 850471.
    doi:10.3389/frvir.2022.850471. 93 people.
15. National Kitchen and Bath Association. Kitchen planning guidelines. A trade guideline, not a code.
16. Warren, Whang (1987), as reported by Stefanucci, Geuss (2009). Perception 38(12), 1782-1795. doi:10.1068/p6437.
17. Steele (2014). Psychonomic Bulletin & Review 21, 771-776. doi:10.3758/s13423-013-0548-3. 263 people.
18. Gnambs (2020). Psychonomic Bulletin & Review 27, 1374-1382. doi:10.3758/s13423-020-01772-1. 67 effects.
19. Chuquichambi and others (2022). Annals of the New York Academy of Sciences 1518(1), 151-165.
    doi:10.1111/nyas.14919. 61 studies; for rooms g = -0.04.
20. Browning and others (2020). Frontiers in Psychology 11, 2200. doi:10.3389/fpsyg.2020.02200. Six studies.
