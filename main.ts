// Surge-Window Harvester: strict surge / near-graduation entries,
// proven-crowd multi-reply accumulation, slice harvests, fast stall exits.
// Strategy lives in strategy.ts; the wire shim is the kit's official SDK,
// vendored byte for byte under vendor/.
import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
