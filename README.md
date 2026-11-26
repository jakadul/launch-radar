# launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jakadul/launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jakadul/launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Launch Radar** ranks the protocols in a sealed DefiLlama snapshot that record no token yet by what a
token would be worth if their record stayed as it is, and gives each one a costed, timed farm plan.

- **Launch value**: a ridge fit of ln(market cap) on the snapshot's 94 priced tokens. It starts from a
  flat multiple and keeps a term (size curve, category offset, 7-day growth, days tracked, chain count)
  only when it lowers the held-out miss on both blind tests, leave-one-out and walk-forward.
- **Token odds**: a logistic fit over 614 protocols of how often peers with the same days tracked,
  7-day growth and TVL carry a token, scored by Brier against the base rate.
- **Implied value** = launch value × token odds, with a P25–P75 range from the held-out misses and a
  rank range across it. The page shows how often the stated ranges actually hold.
- **Farm plans**: 7 steps per protocol, each with a cost and a time, on the cheapest chain it runs on;
  the expected drop is the protocol's farmers' pool shared by dollar-days, and the verdict
  (FARM / MARGINAL / SKIP) is net of gas and bridge fees.
- **Accounting**: every one of the snapshot's 758 protocols falls in exactly one group (ranked,
  records a token, or set aside as a wrapped, staked, bridged or exchange product), and the page
  re-fits the model in the browser and checks all 198 rows against `board.json`.

`dashboard/core/model.js` and `dashboard/core/farm.js` are the one copy of the model and the plans:
`main.ts` runs them to write `board.json`, and the page runs them again on the same snapshot.
No protocol is named anywhere in the code.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
# screenshots (Python Playwright): python3 tools/shoot.py out screenshots
```

Node 22.18 or later, standard library only. Open `out/dashboard/index.html` in a browser: no network.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
