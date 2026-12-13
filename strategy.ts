// Surge-Window Harvester, crowd-dip entries — a pump.fun paper-replay bot.
//
// Thesis (measured on the kit dev window, see STUDY.md): the only lanes
// with positive expectancy after the ~1.25%/side curve fee are (1) the
// strictest explosive launches — real SOL reserve past ~38 SOL inside the
// first ~200 slots on near-pure buy flow — and (2) near-graduation coins
// (real reserve >= 55 SOL, >= 120 distinct buyers, still near their high),
// where the per-reply buy cap (1% of real reserve) is largest and
// completion is a live outcome. Broader breadth/flow momentum and the
// crowd-dip lane measured negative and stay off. Scale is where the money
// is, but only in one place: blind pyramid adds into strength lost in
// every fresh-window test, while accumulation adds gated on a proven
// crowd (>= 120 distinct buyers and >= 55 SOL reserve, price near its
// peak, flow not collapsing) raised both the full-window and the
// fresh-6h-window mean. So entries are single cap-sized buys, and a
// position may only build toward its target — a fraction of current
// equity, so wins compound, capped in SOL — once the crowd has proven
// itself; idle cash raises the target instead of lowering the entry bar.
// Exits harvest in slices (+20% / +60% / +150%), with a wide -30% stop
// (tight stops whipsaw under 2-slot latency; the harvest and trail do
// the protecting), a 20% trail, stall/distribution exits and a 340-slot
// hard time exit: these coins are usually dead a few thousand slots
// later, so the trade is a sprint and slots rotate fast. When all five
// slots are full, a clearly stronger candidate can evict the weakest
// stalled position (tournament rotation). A small probe lane banks the
// 20-coin round-trip guardrail when pace lags. Everything is
// deterministic; no network, no clock reads beyond the batch slot the
// harness hands us.

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

export interface Params {
  // surge lane: explosive launch, still near its high
  surgeRealMin: number;      // SOL real reserve to trigger
  surgeRealMax: number;      // above this the move is mostly spent
  surgeAgeMax: number;       // slots since creation
  surgeShareMin: number;     // buy share of last 40 trades
  surgeVelMin: number;       // reserve gained in last 100 slots (0 = off)
  // near-graduation lane: big reserve (big per-reply cap), proven crowd
  gradRealMin: number;
  gradBuyersMin: number;
  gradFromPeakMin: number;
  // crowd-dip lane: proven demand, retraced, flow back on top
  dipPeakRealMin: number;    // peak real reserve the coin once reached
  dipBuyersMin: number;
  dipFromPeakMin: number;    // price vs peak price, lower bound
  dipFromPeakMax: number;    // ... and upper bound (a dip, not the top)
  dipRealMin: number;        // reserve still large enough for a real cap
  // sizing: target position cost as a fraction of equity, per lane scaled
  targetFrac: number;        // of equity, surge lane
  gradTargetMult: number;    // near-graduation positions may be this much bigger
  dipTargetMult: number;     // dip positions this much smaller
  targetCapSol: number;      // absolute ceiling on target cost, SOL
  earnedMult1: number;       // target multiplier once position is up >= 25%
  earnedMult2: number;       // ... and once up >= 50%
  idleCashFrac: number;      // cash/equity above this counts as idle
  idleTargetMult: number;    // target multiplier while cash is idle
  addEverySlots: number;     // min slots between accumulation adds
  addMinMult: number;        // adds require position value/cost at least this
  addFromPeakMin: number;    // adds require price at least this vs position peak
  addShareMin: number;       // adds require buy share of last 30 trades
  addGate: number;           // 0 any, 1 grad only, 2 after harvest, 3 winner-dip, 4 reserve grew, 5 near completion, 6 proven crowd
  addBuyersMin: number;      // gate 6: distinct buyers needed before adds
  addRealMin: number;        // gate 6: real reserve needed before adds
  maxExposureFrac: number;   // of equity, across all positions (cost basis)
  distShare: number;         // distribution exit: buy share at most this ...
  distFromPeak: number;      // ... and price at most this vs peak
  probeStake: number;        // SOL per guardrail probe
  paceSlots: number;         // slots by which 22 round trips should be banked
  rotationScoreMin: number;  // candidate score needed to evict a stalled position
  // exits
  harvest: [number, number][]; // [multiple of cost, fraction of tokens to sell]
  trailDrop: number;         // exit all if price falls this far from peak
  stopLoss: number;          // exit all below this multiple of cost
  stallSlots: number;        // no new peak for this long ...
  stallDrop: number;         // ... and down this much from peak -> exit
  maxHoldSlots: number;      // hard time exit
  cooldownSlots: number;     // no re-entry on a coin for this long after exit
  buySlippageBps: number;    // tight: refuse to chase a price that ran away
  sellSlippageBps: number;   // wide: exits must go through
}

export const DEFAULT_PARAMS: Params = {
  surgeRealMin: 38,
  surgeRealMax: 75,
  surgeAgeMax: 200,
  surgeShareMin: 0.85,
  surgeVelMin: 0,
  gradRealMin: 55,
  gradBuyersMin: 120,
  gradFromPeakMin: 0.8,
  dipPeakRealMin: 999, // dip lane off until it earns its place in-sim
  dipBuyersMin: 80,
  dipFromPeakMin: 0.62,
  dipFromPeakMax: 0.86,
  dipRealMin: 16,
  targetFrac: 0.3,
  gradTargetMult: 1.3,
  dipTargetMult: 0.7,
  targetCapSol: 4,
  earnedMult1: 1.15,
  earnedMult2: 1.3,
  idleCashFrac: 0.6,
  idleTargetMult: 1.3,
  addEverySlots: 0,
  addMinMult: 0.96,
  addFromPeakMin: 0.93,
  addShareMin: 0.48,
  addGate: 6, // proven-crowd accumulation only (see STUDY.md)
  addBuyersMin: 120,
  addRealMin: 55,
  maxExposureFrac: 0.9,
  distShare: 0.3,
  distFromPeak: 0.8,
  probeStake: 0.03,
  paceSlots: 75000,
  rotationScoreMin: 110,
  harvest: [[1.2, 0.5], [1.6, 0.5], [2.5, 1]],
  trailDrop: 0.2,
  stopLoss: 0.7,
  stallSlots: 220,
  stallDrop: 0.12,
  maxHoldSlots: 340,
  cooldownSlots: 10000,
  buySlippageBps: 500,
  sellSlippageBps: 3000,
};

type Lane = 'surge' | 'grad' | 'dip' | 'probe';

interface MintTrack {
  firstSlot: number;
  buyers: Set<string>;
  recent: { slot: number; buy: boolean; sol: number; user: string }[];
  rHist: { slot: number; real: number }[];
  peakPrice: number;
  peakReal: number;
  price: number;
  real: number;
  trades: number;
  complete: boolean;
}

interface PosTrack {
  entrySlot: number;
  entryReal: number;
  peakPrice: number;
  peakSlot: number;
  lastAddSlot: number;
  harvestStage: number;
  lane: Lane;
  adds: number;
}

const SOL = 1e9;

export function createStrategy(p: Params = DEFAULT_PARAMS) {
  const mints = new Map<string, MintTrack>();
  const pos = new Map<string, PosTrack>();
  const entered = new Set<string>();   // mints with a filled buy >= 0.01 SOL
  const exited = new Set<string>();    // mints with a filled sell
  const cooldownUntil = new Map<string, number>();
  let startSlot = -1;
  let equityPeak = 10;

  function track(mint: string, slot: number): MintTrack {
    let t = mints.get(mint);
    if (!t) {
      t = { firstSlot: slot, buyers: new Set(), recent: [], rHist: [], peakPrice: 0, peakReal: 0, price: 0, real: 0, trades: 0, complete: false };
      mints.set(mint, t);
    }
    return t;
  }

  function recentShare(t: MintTrack, n: number): number {
    const r = t.recent.slice(-n);
    if (!r.length) return 0;
    return r.filter(x => x.buy).length / r.length;
  }

  // buy/sell SOL inside the last `window` slots
  function flow(t: MintTrack, slot: number, window: number): [number, number] {
    let buy = 0, sell = 0;
    for (let i = t.recent.length - 1; i >= 0; i--) {
      const x = t.recent[i];
      if (x.slot <= slot - window) break;
      if (x.buy) buy += x.sol; else sell += x.sol;
    }
    return [buy, sell];
  }

  // reserve gained over the last 100 slots (surge velocity)
  function vel100(t: MintTrack, slot: number): number {
    for (let i = t.rHist.length - 1; i >= 0; i--) {
      if (t.rHist[i].slot <= slot - 100) return t.real - t.rHist[i].real;
    }
    return t.real; // younger than the window: all of it is velocity
  }

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const slot = batch.slot;
      if (startSlot < 0) startSlot = slot;
      const orders: OrderInput[] = [];
      const touched = new Set<string>();

      // --- ingest events -------------------------------------------------
      for (const e of batch.events) {
        const t = track(e.mint, e.slot);
        touched.add(e.mint);
        if (e.event === 'TradeEvent') {
          const vq = Number(e.virtual_quote_reserves);
          const vt = Number(e.virtual_token_reserves);
          t.price = vt > 0 ? vq / vt : t.price;
          t.real = Number(e.real_quote_reserves) / SOL;
          t.trades++;
          if (t.price > t.peakPrice) t.peakPrice = t.price;
          if (t.real > t.peakReal) t.peakReal = t.real;
          if (e.is_buy) t.buyers.add(e.user);
          t.recent.push({ slot: e.slot, buy: e.is_buy, sol: Number(e.sol_amount) / SOL, user: e.user });
          if (t.recent.length > 400) t.recent.splice(0, t.recent.length - 400);
          t.rHist.push({ slot: e.slot, real: t.real });
          if (t.rHist.length > 600) t.rHist.splice(0, t.rHist.length - 600);
        } else if (e.event === 'CompleteEvent') {
          t.complete = true;
        } else if (e.event === 'CreateEvent') {
          t.firstSlot = e.slot;
          const vq = Number(e.virtual_quote_reserves);
          const vt = Number(e.virtual_token_reserves);
          if (vt > 0) { t.price = vq / vt; t.peakPrice = Math.max(t.peakPrice, t.price); }
        }
      }
      for (const f of batch.fills) {
        if (f.status !== 'filled') continue;
        if (f.side === 'buy' && Number(f.quote_lamports) >= 0.01 * SOL) entered.add(f.mint);
        if (f.side === 'sell') exited.add(f.mint);
      }
      // refresh held curves from state (marks keep reserves current)
      for (const mint of state.positions.keys()) {
        const curve = state.curves.get(mint);
        if (!curve) continue;
        const t = track(mint, slot);
        const vt = Number(curve.virtual_token_reserves);
        if (vt > 0) t.price = Number(curve.virtual_quote_reserves) / vt;
        t.real = Number(curve.real_quote_reserves) / SOL;
        if (curve.complete) t.complete = true;
      }

      const cash = Number(state.freeCashLamports()) / SOL;
      let exposure = 0;   // cost basis of open positions, SOL
      let posValue = 0;
      for (const [mint, h] of state.positions) {
        exposure += Number(h.cost_lamports) / SOL;
        const t = mints.get(mint);
        if (t) posValue += (Number(h.token_amount) * t.price) / SOL;
      }
      const equity = Number(state.cash) / SOL + posValue;
      if (equity > equityPeak) equityPeak = equity;
      const drawdown = equityPeak > 0 ? 1 - equity / equityPeak : 0;
      const sizeScale = drawdown > 0.35 ? 0.35 : drawdown > 0.2 ? 0.6 : 1;
      const idle = equity > 0 && cash / equity > p.idleCashFrac;

      const pendingMints = new Set<string>();
      for (const pend of state.pending.values()) pendingMints.add(pend.order.mint);

      // target cost for a lane, compounding with equity, earned ceilings
      // applied by the caller once the position's multiple is known
      function laneTarget(lane: Lane): number {
        const mult = lane === 'grad' ? p.gradTargetMult : lane === 'dip' ? p.dipTargetMult : 1;
        let target = equity * p.targetFrac * mult * sizeScale;
        if (idle) target *= p.idleTargetMult;
        return Math.min(target, p.targetCapSol * sizeScale);
      }

      // --- exits & harvest ------------------------------------------------
      const selling = new Set<string>();
      for (const [mint, h] of state.positions) {
        const t = mints.get(mint);
        if (!t || t.complete) continue;
        let pt = pos.get(mint);
        if (!pt) { // position appeared without our bookkeeping (fill race)
          pt = { entrySlot: slot, entryReal: t.real, peakPrice: t.price, peakSlot: slot, lastAddSlot: slot, harvestStage: 0, lane: 'surge', adds: 0 };
          pos.set(mint, pt);
        }
        if (t.price > pt.peakPrice) { pt.peakPrice = t.price; pt.peakSlot = slot; }
        const cost = Number(h.cost_lamports) / SOL;
        const value = (Number(h.token_amount) * t.price) / SOL;
        const mult = cost > 0 ? value / cost : 1;
        const fromPeak = pt.peakPrice > 0 ? t.price / pt.peakPrice : 1;
        const held = slot - pt.entrySlot;
        const share = recentShare(t, 40);

        let sellFrac = 0;
        if (mult <= p.stopLoss) sellFrac = 1;
        else if (fromPeak <= 1 - p.trailDrop && mult > 0.9) sellFrac = 1;
        else if (slot - pt.peakSlot >= p.stallSlots && fromPeak <= 1 - p.stallDrop) sellFrac = 1;
        else if (held >= p.maxHoldSlots) sellFrac = 1;
        else if (share <= p.distShare && t.recent.length >= 30 && fromPeak <= p.distFromPeak) sellFrac = 1; // distribution
        else if (pt.harvestStage < p.harvest.length && mult >= p.harvest[pt.harvestStage][0]) {
          sellFrac = p.harvest[pt.harvestStage][1];
          pt.harvestStage++;
        }
        if (sellFrac > 0 && !pendingMints.has(mint)) {
          const tokens = sellFrac >= 1 ? h.token_amount : (h.token_amount * BigInt(Math.round(sellFrac * 1000))) / 1000n;
          if (tokens > 0n) {
            orders.push({ side: 'sell', mint, token_amount: tokens, max_slippage_bps: p.sellSlippageBps });
            selling.add(mint);
            if (sellFrac >= 1) cooldownUntil.set(mint, slot + p.cooldownSlots);
          }
        }
      }
      // drop bookkeeping for closed positions
      for (const mint of [...pos.keys()]) if (!state.positions.has(mint)) pos.delete(mint);

      // --- accumulation adds: build toward the earned target -------------
      // The buy cap is per reply, not per position, so a position in a
      // big-reserve coin is built over several replies — but only while
      // the coin keeps earning it: price near its peak, buy-heavy flow,
      // position not underwater. Winners raise their own ceiling.
      for (const [mint, h] of state.positions) {
        if (selling.has(mint)) continue;
        const t = mints.get(mint); const pt = pos.get(mint);
        if (!t || !pt || t.complete || pt.lane === 'probe') continue;
        if (slot - pt.lastAddSlot < p.addEverySlots) continue;
        let pendingBuy = 0;
        for (const pend of state.pending.values())
          if (pend.order.mint === mint && pend.order.side === 'buy') pendingBuy += Number(pend.order.quote_lamports) / SOL;
        const filledCost = Number(h.cost_lamports) / SOL;
        const cost = filledCost + pendingBuy;
        const value = (Number(h.token_amount) * t.price) / SOL;
        const mult = filledCost > 0 ? value / filledCost : 1;
        let target = laneTarget(pt.lane);
        if (mult >= 1.5) target *= p.earnedMult2;
        else if (mult >= 1.25) target *= p.earnedMult1;
        target = Math.min(target, p.targetCapSol * Math.max(p.earnedMult2, 1) * sizeScale);
        if (cost >= target) continue;
        if (p.addGate === 1 && pt.lane !== 'grad') continue;
        if (p.addGate === 2 && pt.harvestStage === 0) continue;
        if (p.addGate === 4 && t.real < pt.entryReal + 15) continue;
        if (p.addGate === 5 && t.real < 65) continue;
        if (p.addGate === 6 && !(t.buyers.size >= p.addBuyersMin && t.real >= p.addRealMin)) continue;
        if (mult < p.addMinMult) continue;
        const posFromPeak = pt.peakPrice > 0 ? t.price / pt.peakPrice : 1;
        if (p.addGate === 3) {
          // buy the dip of a proven winner, not the strength of a hope:
          // position already up, price retraced off its peak but holding
          if (mult < 1.1 || posFromPeak < 0.82 || posFromPeak > 0.94) continue;
        } else if (posFromPeak < p.addFromPeakMin) continue;
        if (recentShare(t, 30) < p.addShareMin) continue;
        if (exposure >= equity * p.maxExposureFrac) continue;
        const cap = Number(state.maxBuyLamports(mint)) / SOL;
        const want = Math.min(cap, target - cost, cash * 0.5);
        if (want < 0.02) continue;
        orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(want * SOL)), max_slippage_bps: p.buySlippageBps });
        pt.lastAddSlot = slot; pt.adds++;
        exposure += want;
      }

      // --- new entries -----------------------------------------------------
      const openCount = state.committedPositionCount();
      const roundTrips = [...entered].filter(m => exited.has(m)).length;
      const elapsed = slot - startSlot;
      // guardrail pacing: 20 round trips inside the final window; assume
      // the short end (~54k slots) so probes start early enough, and aim
      // to be done by ~60% of a 100k-slot window
      const paceNeeded = 22 * Math.min(1, elapsed / p.paceSlots);
      const behindPace = roundTrips + openCount < paceNeeded;
      const desperate = elapsed > 45000 && roundTrips + openCount < 20;

      type Cand = { mint: string; score: number; lane: Lane };
      const cands: Cand[] = [];
      for (const mint of touched) {
        if (state.positions.has(mint) || pendingMints.has(mint)) continue;
        const t = mints.get(mint)!;
        if (t.complete || t.price <= 0) continue;
        if ((cooldownUntil.get(mint) ?? 0) > slot) continue;
        const age = slot - t.firstSlot;
        const share = recentShare(t, 40);
        const fromPeak = t.peakPrice > 0 ? t.price / t.peakPrice : 1;
        // surge lane: explosive launch, still near its high
        if (age <= p.surgeAgeMax && t.real >= p.surgeRealMin && t.real <= p.surgeRealMax
            && share >= p.surgeShareMin && fromPeak >= 0.85
            && (p.surgeVelMin <= 0 || vel100(t, slot) >= p.surgeVelMin)) {
          cands.push({ mint, lane: 'surge', score: 100 + t.real + vel100(t, slot) + share * 10 });
          continue;
        }
        // near-graduation lane
        if (t.real >= p.gradRealMin && t.buyers.size >= p.gradBuyersMin && fromPeak >= p.gradFromPeakMin) {
          cands.push({ mint, lane: 'grad', score: 90 + t.buyers.size / 10 + share * 10 });
          continue;
        }
        // crowd-dip lane: proven peak demand, retraced, buyers back on top
        if (t.peakReal >= p.dipPeakRealMin && t.buyers.size >= p.dipBuyersMin
            && t.real >= p.dipRealMin && fromPeak >= p.dipFromPeakMin && fromPeak <= p.dipFromPeakMax) {
          const [b30, s30] = flow(t, slot, 30);
          if (b30 > s30 * 1.5 && share >= 0.6) {
            cands.push({ mint, lane: 'dip', score: 70 + t.buyers.size / 10 + share * 10 });
            continue;
          }
        }
        // probe lane: only to bank the guardrail when behind pace
        if ((behindPace || desperate) && t.real >= 2 && t.real <= 45
            && share >= (desperate ? 0.5 : 0.65) && fromPeak >= 0.8 && age <= 4000) {
          cands.push({ mint, lane: 'probe', score: 10 + share * 5 });
        }
      }
      cands.sort((a, b) => b.score - a.score);

      // tournament rotation: all slots full but a strong candidate is
      // waiting — evict the weakest stalled position to free a slot
      let slotsFree = 5 - openCount;
      if (slotsFree <= 0 && cands.length && cands[0].lane !== 'probe' && cands[0].score >= p.rotationScoreMin) {
        let weakest: string | null = null; let weakestMult = 1.02;
        for (const [mint, h] of state.positions) {
          const pt = pos.get(mint); const t = mints.get(mint);
          if (!pt || !t || selling.has(mint) || pendingMints.has(mint)) continue;
          if (slot - pt.entrySlot < 120 || slot - pt.peakSlot < 100) continue;
          const cost = Number(h.cost_lamports) / SOL;
          const mult = cost > 0 ? (Number(h.token_amount) * t.price) / SOL / cost : 1;
          if (mult < weakestMult) { weakestMult = mult; weakest = mint; }
        }
        if (weakest) {
          const h = state.positions.get(weakest)!;
          orders.push({ side: 'sell', mint: weakest, token_amount: h.token_amount, max_slippage_bps: p.sellSlippageBps });
          selling.add(weakest);
          cooldownUntil.set(weakest, slot + p.cooldownSlots);
          slotsFree = 1; // the slot frees when the sell fills; candidate may
          // still be there next batch, and the buy below only fires if the
          // harness counts the pending sell as freeing capacity — it does
          // not, so hold the candidate by not buying this batch
          slotsFree = 0;
        }
      }

      if (slotsFree > 0 && orders.length < 12) {
        for (const c of cands) {
          if (slotsFree <= 0 || orders.length >= 12) break;
          const t = mints.get(c.mint)!;
          const cap = Number(state.maxBuyLamports(c.mint)) / SOL;
          const stake = c.lane === 'probe' ? p.probeStake : laneTarget(c.lane);
          const want = Math.min(cap, stake, cash * 0.45);
          if (want < 0.015) continue;
          if (exposure + want > equity * p.maxExposureFrac && c.lane !== 'probe') continue;
          orders.push({ side: 'buy', mint: c.mint, quote_lamports: BigInt(Math.floor(want * SOL)), max_slippage_bps: p.buySlippageBps });
          pos.set(c.mint, { entrySlot: slot, entryReal: t.real, peakPrice: t.price, peakSlot: slot, lastAddSlot: slot, harvestStage: 0, lane: c.lane, adds: 0 });
          exposure += want;
          slotsFree--;
        }
      }

      return orders.slice(0, 16);
    },
  };
}
