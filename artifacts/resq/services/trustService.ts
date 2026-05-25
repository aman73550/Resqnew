import AsyncStorage from "@react-native-async-storage/async-storage";

const TRUST_KEY = "@resq_trust_score";
const LAST_SOS_KEY = "@resq_last_sos";
const BLOCK_UNTIL_KEY = "@resq_block_until";
const CANCEL_COUNT_KEY = "@resq_cancel_count";

const INITIAL_SCORE = 100;
const CANCEL_PENALTY = 20;
const RAPID_FIRE_PENALTY = 35;
const BLOCK_THRESHOLD = 20;
const RAPID_FIRE_WINDOW_MS = 5 * 60 * 1000;
const BLOCK_DURATION_MS = 60 * 60 * 1000;
export const COOLDOWN_DURATION_MS = 60 * 1000;

interface TrustData {
  score: number;
  lastSosTime: number;
  blockUntil: number;
  cancelCount: number;
}

async function getTrustData(): Promise<TrustData> {
  try {
    const [scoreStr, lastStr, blockStr, cancelStr] = await Promise.all([
      AsyncStorage.getItem(TRUST_KEY),
      AsyncStorage.getItem(LAST_SOS_KEY),
      AsyncStorage.getItem(BLOCK_UNTIL_KEY),
      AsyncStorage.getItem(CANCEL_COUNT_KEY),
    ]);
    return {
      score: scoreStr != null ? parseInt(scoreStr, 10) : INITIAL_SCORE,
      lastSosTime: lastStr != null ? parseInt(lastStr, 10) : 0,
      blockUntil: blockStr != null ? parseInt(blockStr, 10) : 0,
      cancelCount: cancelStr != null ? parseInt(cancelStr, 10) : 0,
    };
  } catch {
    return { score: INITIAL_SCORE, lastSosTime: 0, blockUntil: 0, cancelCount: 0 };
  }
}

export async function canTriggerSOS(): Promise<{
  allowed: boolean;
  reason?: string;
  cooldownUntil?: number;
}> {
  const data = await getTrustData();
  const now = Date.now();

  if (now < data.blockUntil) {
    const minsLeft = Math.ceil((data.blockUntil - now) / 60000);
    return {
      allowed: false,
      reason: `SOS temporarily unavailable. Try again in ${minsLeft} minute${minsLeft !== 1 ? "s" : ""}.`,
      cooldownUntil: data.blockUntil,
    };
  }

  const cooldownUntil = data.lastSosTime + COOLDOWN_DURATION_MS;
  if (now < cooldownUntil) {
    return { allowed: false, reason: "Cooldown active.", cooldownUntil };
  }

  return { allowed: true };
}

export async function recordSOSTrigger(): Promise<void> {
  const data = await getTrustData();
  const now = Date.now();

  let newScore = data.score;
  if (data.lastSosTime > 0 && now - data.lastSosTime < RAPID_FIRE_WINDOW_MS) {
    newScore = Math.max(0, newScore - RAPID_FIRE_PENALTY);
  }

  const shouldBlock = newScore <= BLOCK_THRESHOLD;
  const blockUntil = shouldBlock ? now + BLOCK_DURATION_MS : data.blockUntil;

  await Promise.all([
    AsyncStorage.setItem(TRUST_KEY, newScore.toString()),
    AsyncStorage.setItem(LAST_SOS_KEY, now.toString()),
    ...(shouldBlock ? [AsyncStorage.setItem(BLOCK_UNTIL_KEY, blockUntil.toString())] : []),
  ]);
}

export async function recordSOSCancel(): Promise<void> {
  const data = await getTrustData();
  const newScore = Math.max(0, data.score - CANCEL_PENALTY);
  const newCancelCount = data.cancelCount + 1;

  const shouldBlock = newScore <= BLOCK_THRESHOLD;
  const blockUntil = shouldBlock ? Date.now() + BLOCK_DURATION_MS : data.blockUntil;

  await Promise.all([
    AsyncStorage.setItem(TRUST_KEY, newScore.toString()),
    AsyncStorage.setItem(CANCEL_COUNT_KEY, newCancelCount.toString()),
    ...(shouldBlock ? [AsyncStorage.setItem(BLOCK_UNTIL_KEY, blockUntil.toString())] : []),
  ]);
}

export async function getCooldownUntil(): Promise<number> {
  const data = await getTrustData();
  const now = Date.now();
  if (now < data.blockUntil) return data.blockUntil;
  const standardCooldown = data.lastSosTime + COOLDOWN_DURATION_MS;
  return Math.max(0, standardCooldown);
}
