import type { AiKeySource } from '@/lib/ai/usage'

/**
 * Default for profiles inserted after migration 032.
 * Existing rows are not rewritten. Until that migration is applied, Postgres
 * still defaults new rows to `hireiq` (migration 022).
 */
export const NEW_ACCOUNT_AI_KEY_SOURCE: AiKeySource = 'byok'

/** Stored value wins. Anything other than an explicit `byok` stays on HireIQ's key. */
export function readAiKeySource(value: string | null | undefined): AiKeySource {
  return value === 'byok' ? 'byok' : 'hireiq'
}

/**
 * Removing a saved key must not move the account onto HireIQ's shared key.
 * Only an explicit hireiq choice uses the shared key.
 */
export function keySourceAfterClear(requested: AiKeySource | undefined): AiKeySource {
  return requested === 'hireiq' ? 'hireiq' : 'byok'
}

export function setupGate(input: {
  keySource: AiKeySource
  hasOwnKey: boolean
  resumeCount: number
}): { needsKey: boolean; needsResume: boolean; showSetup: boolean } {
  const needsKey = input.keySource === 'byok' && !input.hasOwnKey
  const needsResume = input.resumeCount <= 0
  // The key step blocks Today so a friend cannot spend the shared key.
  // A missing resume stays as a card on Today so the home remains reachable.
  return {
    needsKey,
    needsResume,
    showSetup: needsKey,
  }
}
