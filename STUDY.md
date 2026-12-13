# Study notes — Pump.fun Paper Sprint (67e30dbe), fresh builder entry

Date: 2026-12-13. Competition `u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe`,
$2 pot, 8 paid places, free, closes 2026-12-14T14:30Z. Harness
`pumpfun-replay/v2`: 10 SOL paper, final = 6h of pump.fun data recorded after
entries close, ranked by net PnL after fees, paid places only PnL > 0.
Guardrails: round trip >= 0.01 SOL on >= 20 coins, max drawdown <= 50%.
Caps: 5 open positions, buy <= 1% of a coin's real SOL reserve per reply,
2-slot latency, ~1.25% curve fee/side + 0.000105 SOL tx/order, 2% failed tx.

## Field study (dev leaderboard, source withheld, 535 entries)

Visible leaders: #1 speed "Surge-Window Harvester, Crowd-Dip Entries"
+28.75 SOL (377 fills, 49 mints, DD 12.8%); #2 zz-j "Estuary" +25.59
(639/116); #3 teguezz "Earned-Ceiling Tournament" +24.33 (432/46, DD 39%);
#4 zhfz "Broad-demand ladder: idle-cash reinvest" +20.32 (437/38);
#5 shafiqkamal early-accumulation +16.32 (1049/163); #7 halcyon1803
"Breadth Tournament: 90-buyer demand, pyramid to 3 SOL, split exits" +9.46;
#9 golden-panda-69 "Crowd-Confirmed Pyramid Rider" +6.80;
#10 rapid-sparrow +6.40 (203/64, DD 8.7%). Winning patterns named by titles:
breadth/holder-growth selectivity, profit-gated pyramid scaling, partial
harvest/split exits, stall rotation, idle-cash reinvest, crowd-dip entries.
A previous in-house tiny-strict entry measured dev -0.064 SOL — far below
field scale; its posture was not repeated.

## Dev data measurements (kit dataset: 128,058 events, 1,222 mints, 24h, ~403k slots)

- 35/1,222 mints completed (graduation at 85 SOL real reserve). Median mint:
  14 trades, 7 buyers, max real reserve 4.6 SOL. Most coins die.
- Completers are mostly instant launches: real reserve 30+ SOL within
  <20 slots, <10 trades, buy share ~1.0. At real >= 30 / age <= 60 /
  share >= 0.95 / trades <= 25: n=21, forward max mean 2.17x, 29% complete.
- First-touch scan (entry at first trade >= signal+2 slots, gross):
  surge-strict (real>=20, age<=50, share>=0.93, trades<=20) n=38,
  TP+40%/SL-10%/400 slots mean +10.7%, win 39%. Near-graduation
  (real>=55, buyers>=60, price >= 0.8x peak) n=20, TP+20%/SL-10% mean +6.5%.
  Breadth-90, velocity, flow-burst and crowd-dip configs: mean roughly
  -2%..+3% gross — at or below the ~2.5% round-trip fee load.
- Median price 2,000 slots after a breadth crossing is ~0.6x entry: holds
  must be short, exits mechanical.

## Candidates tested in the local simulator (full dev, sequential iterations)

1. Broad surge (real>=4, age<=90) + pyramid to 3.2 SOL: **-9.97**, DD 100%.
2. Tight surge (real>=18-30) + pyramid: -7.31..-9.97. Adds fill at worse
   prices than the tranche before; averaging into the top is the killer.
3. Flow-burst lane (buy >= 4 SOL/100 slots, sell <= 1, young): -9.97
   (98 mints). Dip-after-burst variant: -8.79. Breadth-90/120 lane with
   re-entry: -0.91..-5.05. All rejected.
4. Surge-strict single cap-sized buy, TP+20% / SL-10%: -0.11..+0.08
   depending on threshold (real>=30: +0.06; share>=0.97: +0.08).
5. Profit-gated pyramid adds at every size tested (addMinMult 1.05-2.2,
   posCap 1.0-4): always worse than no adds (-0.22..-3.83 vs 0.00).
   Kept only as a tiny mechanism (5% of cap, only above 2.2x).
6. Chosen: surge (real 28-70, age<=50, share>=0.93, trades<=20) +
   near-graduation lane (real>=55, buyers>=60, >=0.8x peak), single
   cap-sized entries (0.28-0.85 SOL), harvest ladder +20%/+60%/+150%
   (sell 50%/50%/100%), -10% stop, 20% trail, stall/distribution exits,
   1,200-slot max hold, 20k-slot per-coin cooldown, DD size brake,
   probe lane pacing the 20-coin guardrail.

## Results (chosen config)

- Local simulator, full dev: **-0.245 SOL**, 138 fills, 47 mints, DD 11.4%.
- Simulator 6h slices (100,800 slots): +0.09 / -0.00 / -0.93 / +0.41 SOL,
  20-25 mints each, DD 1-10%. 54k-slot slices: -0.52..+0.41, 15-16 mints
  (guardrail would rely on probe pacing if the final window were that
  short in slots; at the dev slot rate 6h is ~100k slots).
- **grade-local (official kit, process driver): -0.056 SOL, DD 9.6%,
  129 fills, 45 mints, 45 round trips, guardrails compliant, L1 reproduced.**

Stated plainly: dev PnL is around zero, far below the visible dev leaders
(+6.4..+28.8). Every broader/aggressive variant measured here lost much
more; the chosen point is the least-bad region found, not a proven edge,
and it is not a knife-edge (neighbouring thresholds/exits move dev by
~0.1-0.3 SOL, not sign-flipping cliffs). The final-window bet is variance:
selective surge/graduation entries with convex harvests, DD kept near 10%
so a good 6h window can finish well above zero while a bad one stays
guardrail-compliant.

## Iteration round 2 (same day, fresh builder)

The round-1 result (-0.056) sat far below the field, so four hypotheses
were tested in the local simulator plus a fresh-window validation built
for this round: seven overlapping 100,800-slot (~6h) windows containing
only mints created inside the window, mimicking the final window's fresh
universe (raw time slices are contaminated by pre-existing coins whose
age/peak/buyer history resets). Objective: full-dev PnL and fresh-window
mean/min together.

1. **Entry/exit retune first.** Surge threshold 28 -> 38 SOL reserve,
   age 50 -> 200 slots, buy-share 0.93 -> 0.85, graduation buyers
   60 -> 120, stop -10% -> -30% (tight stops whipsaw under 2-slot
   latency), max hold 1,200 -> 340 slots, smaller/slower guardrail
   probes (0.03 SOL, pace over 75k slots). No-adds baseline: sim full
   +1.81 SOL, fresh-window mean +0.41, min -0.15 (round 1: -0.24 full,
   window mean -0.17).
2. **Compounding sizing + blind multi-reply accumulation: rejected.**
   Target = fraction of equity with adds every reply into strength
   (price near peak, buy-heavy flow) raised full-dev PnL (+2.0..+3.6)
   but pushed fresh-window mean to ~0 or negative with min -1.2..-2.6:
   full-window compounding flatters it; in a fresh 6h it is variance
   without mean. Same verdict for adds gated on profit multiple,
   post-harvest adds, winner-dip adds, reserve-growth adds and
   near-completion adds.
3. **Proven-crowd accumulation: the scale that is safe.** Adds allowed
   only once a held coin shows >= 120 distinct buyers and >= 55 SOL
   real reserve (price near peak, recent buy share >= ~0.5, position
   not underwater), building over replies toward an equity-fraction
   target (30% of equity, grad lane x1.3, idle-cash x1.3, cap 4 SOL,
   earned-ceiling bump once up 25%/50%). This raised both full and
   fresh-window results at every size tested, and the parameter region
   is broad (add-buyers 100-180, add-reserve 45-60, add-share 0.42-0.6,
   cap 2.8-4.2 all keep window mean >= +1.0).
4. **Breadth / crowd-dip / flow lanes: still rejected.** Breadth-60/90/120,
   crowd-dip (peak reserve >= 42, retrace 62-86%, flow back on top) and
   flow-burst entries all lowered window mean when added; dip lane code
   is kept but switched off. Slower runner exits (wide trail, late
   harvest, 450-slot hold) also measured worse than the +20/+60/+150
   slice harvest with 20% trail.

## Results (round-2 config)

- Local simulator, full dev: **+6.29 SOL**, DD 13%, 231 fills.
- Fresh 6h windows (7, created-in-window mints only): mean **+1.50 SOL**,
  min -0.14, values 0.45 / -0.14 / 0.85 / 2.31 / 1.51 / 3.01 / 2.50,
  22-27 mints each (guardrail pace OK).
- **grade-local (official kit, process driver): +7.633 SOL, DD 9.8%,
  210 fills, 44 coins, 44 round trips, win rate 56.8%, guardrails
  compliant, L1 reproduced.** Top 3 coins made 51% of gains; without
  them +3.39 SOL. At 2x fees still +5.69 SOL.

Honest caveats: dev PnL is still below the visible leaders (+6.4 at #10
to +28.8 at #1) and half the gains come from 3 coins, so the final 6h
result depends on whether the window deals proven-crowd runners. The
fresh-window distribution (6 of 7 positive, worst -0.14) is the reason
for the chosen scale: it buys upper-tail exposure while the measured
downside stays small and drawdown stays near 10%, far inside the 50%
guardrail.
