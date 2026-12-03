/** Initial pure rules, not production gameplay balance. Server must own all inputs. */
export function offlineSeconds(lastClaimMs: number, nowMs: number, capHours = 12): number {
  if (![lastClaimMs, nowMs, capHours].every(Number.isSafeInteger) || lastClaimMs < 0 || nowMs < 0 || capHours < 0 || capHours > 24) throw new RangeError('Invalid offline inputs');
  return Math.min(capHours * 3600, Math.max(0, Math.floor((nowMs - lastClaimMs) / 1000)));
}
export function validatePlayerLimit(activeAccounts: number, maxPlayers = 50): boolean {
  if (!Number.isSafeInteger(activeAccounts) || activeAccounts < 0 || !Number.isSafeInteger(maxPlayers) || maxPlayers < 1) throw new RangeError('Invalid player count');
  return activeAccounts < maxPlayers;
}
export function marketFee(gold: bigint, basisPoints = 500): bigint {
  if (gold <= 0n || !Number.isSafeInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000) throw new RangeError('Invalid trade');
  return (gold * BigInt(basisPoints) + 9999n) / 10000n;
}
