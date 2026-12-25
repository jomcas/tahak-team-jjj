# Turn-back time: the pace and where it comes from

Checked 25 December 2026. No hiking guide has approved this. It comes from published sources, so the app must always call it **Tahak's estimate**, never an official cut-off.

## The rule

```
turn back by = sunset - 60 min - time to come down, rounded down to 15 min
```

**Time to come down** is `trails.descent_minutes`. When a pack has none (Batulao, Pulag and Ulap today), use the way-down length at **1.4 km/h**.

`descent_minutes` is worked out per Trail from 30 m heights, in steps of about 100 m:

1. Speed = Tobler's hiking function x 0.6 (his off-path factor) x 50/60 (ten minutes' rest every hour).
2. Never faster than 1.4 km/h. That is the same formula on a steady 15 degree slope.
3. When the mountain has one mapped Trail and a published time to the summit, never less than half the longest published time.

## Sources

| Used for | Source | What it says |
|---|---|---|
| Speed by slope | [Tobler's hiking function](https://en.wikipedia.org/wiki/Tobler%27s_hiking_function) | `6e^(-3.5 * abs(slope + 0.05))` km/h; x 3/5 off path |
| Need for caution downhill | [Wood et al., arXiv 2303.16065](https://ar5iv.labs.arxiv.org/html/2303.16065) | From about 88,000 km of GPS tracks: Naismith's rule overestimates speed when descending. Whole-route errors were 13.5% to 15.5% for every model. |
| Rest | [US National Park Service, Grand Canyon](https://www.nps.gov/grca/planyourvisit/hike-tips.htm) | A ten minute break at least once every hour |
| Half the time up | [Same page](https://www.nps.gov/grca/planyourvisit/hike-tips.htm) | One third of the time down, two thirds up |
| Published times | Pinoy Mountaineer, linked in each pack | Hours to the summit |
| Heights | Copernicus GLO-30 | 30 m height model |

**The 60 minute margin and the 1.4 km/h ceiling are our own choices.** No source found gives a margin. Both are meant to err early. None of these sources measured Philippine trails, rain, mud or night walking.

## Examples, sunset 5:43 PM (Batulao, 9 January 2027)

| Way down | Length | Time down | Turn back by |
|---|---|---|---|
| New Trail | 3,389 m | 2 h 26 min | 2:15 PM |
| Old Trail | 4,177 m | 2 h 59 min | 1:30 PM |

The prototype shows 1:45 PM for the Old Trail. It used a slightly faster pace. Use 1:30 PM.

## In the app

- Work out sunset on the phone from the date and position. It must work with no signal.
- If the time falls before the hiker could reach the summit, or `descent_minutes` is over 6 hours, show "Too long to come down the same day" and no clock time.
- Slower groups, rain and river crossings need more time. Say so next to the number.
