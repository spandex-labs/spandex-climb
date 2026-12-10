# How the app reads your rides

What the history and ride screens show, how it is worked out, and how far to trust it.
None of it is medical advice. The studies were read (December 2026) as abstracts and
search summaries, not in full: check the originals before relying on a number.

## Solid arithmetic

- **Best power for a duration**: the highest average over that many seconds in a row.
  A pause ends an effort. It shows what you *did*, which may be less than you *could*:
  riders' training bests tend to lie below their racing bests [1]. Records are kept for
  5 seconds and 1, 5, 20 and 60 minutes.
- **Work** (kJ) is power times time. **Load Points, Effort Factor and Weighted Power**
  are worked out from power and your FTP, and are only as right as the FTP.
- **Evenness** is Weighted Power over average power.
- **Time in zones** and **how hard you ride** count seconds of power: easy up to 75 % of
  FTP, moderate to 105 %, hard above. Laboratories place these borders by breath or blood
  instead, so the shares are approximate. Rests between intervals count as easy.

## Useful estimates

- **Critical power and reserve**: the line power = CP + W′ / time, fitted to your best 2
  to 20 minutes. The model is well established for hard efforts [2], but needs all-out
  ones. The app shows nothing unless at least three points, spread from 5 minutes or less
  to 12 or more, lie close to the line (standard error within 5 %) and the reserve is
  between 5 and 40 kJ. The margin shown is twice the standard error. Bests from one ride
  overlap, so the real uncertainty is larger.
- **FTP tests**: the 20 minute and lactate-based answers agree well on average, but can
  differ widely for one person [3]. Critical power tends to come out a little higher [4].
- **Energy**: taking the body as 24 % efficient, about one kilocalorie for each
  kilojoule. Close for a group, but about 11 % off for individuals [5].

## Read with care

- **Heart drift**: how much power per heartbeat fell from the first half of a steady
  stretch to the second, leaving out the first 10 minutes. Drift goes along with losing
  threshold power during long rides [6]. The 5 % line is coaching custom, not a tested
  limit. Only steady rides count: 30 minutes or more, Weighted Power within 5 % of the
  average, halves within 10 % of each other, and heart rate for 95 % of the time.
- **Watts per heartbeat**: Weighted Power over average heart rate, for rides of 20 minutes
  or more at an Effort Factor of 0.50 to 0.80. Useful only against your own similar rides.
  Heat, sleep, caffeine and illness move it.
- **VO2max, roughly**: 16.6 + 8.87 × W/kg over your best five minutes. The formula came
  from 46 road cyclists; an independent check on 49 found it 6.6 ml/kg/min too low on
  average [7].

## Left out on purpose

- Scores of sameness and strain of training: the early study had 25 athletes and used how
  hard sessions *felt*, which the app does not ask [8].
- The ratio of recent to long-term load (see `training-science.md`).
- A live reading of the reserve left during a ride: how fast it refills differs too much
  from person to person.
- Recovery times and illness warnings. The app cannot know.

## Sources

1. [Power profiles of professional under-23 cyclists, training and racing](https://pubmed.ncbi.nlm.nih.gov/33348618/)
2. Poole et al. 2016. [Critical power: an important fatigue threshold](https://pmc.ncbi.nlm.nih.gov/articles/PMC5070974)
3. Borszcz et al. 2018. [Functional threshold power: validity of the concept](https://kar.kent.ac.uk/69657)
4. Karsten et al. 2021. [Critical power and a 20 minute test compared](https://www.frontiersin.org/articles/10.3389/fphys.2020.613151/full)
5. 2013. [Energy expenditure of cycling: power meter estimates](https://pubmed.ncbi.nlm.nih.gov/23470312/)
6. Kilding, Maunder and others 2025, [Decoupling and durability in trained cyclists](https://openrepository.aut.ac.nz/items/8e2279d5-f66d-48a7-9c0b-28140c4d6a8f)
7. Sitko et al. 2022, [Five-minute power-based test](https://lida.sport-iat.de/ta/Record/4073413?lng=en); Borszcz et al. 2024, [cross-validation](https://read.qxmd.com/read/38569579/is-the-5-minute-time-trial-cycling-test-a-valid-predictor-of-maximal-oxygen-uptake-an-external-cross-validation-study)
8. Foster 1998. [Monitoring training with reference to overtraining](https://lida.sport-iat.de/ta/Record/4001707?lng=en)
