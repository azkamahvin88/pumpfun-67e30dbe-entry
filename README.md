# Surge-Window Harvester — strict surge and near-graduation entries, proven-crowd accumulation, slice harvests

[![make.fun · u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe](https://make.fun/badge/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe)
[![rank](https://make.fun/badge/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe/azkamahvin88/pumpfun-67e30dbe-entry/rank.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe)
[![reward](https://make.fun/badge/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe/azkamahvin88/pumpfun-67e30dbe-entry/reward.svg)](https://make.fun/bounty/u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe?utm_source=github&utm_medium=readme&utm_campaign=u-hamsyh-pump-fun-paper-sprint-sharpest-6h-67e30dbe)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## About

A pump.fun paper-replay trading bot for the 6-hour sprint. It trades only
the two setups that measured positive forward expectancy on the dev window
after fees: strict explosive launches (real reserve >= 38 SOL inside the
first 200 slots, buy-heavy flow, still near the high) and near-graduation
coins (real reserve >= 55 SOL, >= 120 distinct buyers), where the
per-reply buy cap (1% of real reserve) is largest. Entries are single
cap-sized buys; scale comes from multi-reply accumulation, but only once
the crowd has proven itself (>= 120 distinct buyers and >= 55 SOL
reserve, price near its peak) — blind pyramid adds into strength measured
negative in every fresh-window test. Position targets are a fraction of
current equity (wins compound), capped in SOL, and idle cash raises the
target instead of lowering the entry bar. Exits harvest in slices at
+20% / +60% / +150% with a wide -30% stop, a 20% trailing exit, and fast
stall/distribution exits, because most pump.fun coins are dead a few
thousand slots after they peak. A small probe lane paces the 20-coin
guardrail, and a drawdown brake scales size down after losses. See
`STUDY.md` for the measurements (grade-local dev: +7.63 SOL, 9.8% max
drawdown, 210 fills over 44 coins, guardrails compliant).

## Layout

- `main.ts` — entry point; runs the strategy through the kit SDK.
- `strategy.ts` — the strategy (deterministic, no network).
- `vendor/makefun-bot.ts` — the kit's official SDK, vendored byte for byte.
- `STUDY.md` — field study, measurements, candidates, results.

MIT licensed.
