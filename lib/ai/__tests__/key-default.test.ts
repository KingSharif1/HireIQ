import { describe, expect, it } from 'vitest'
import { keySourceAfterClear, readAiKeySource, setupGate } from '@/lib/ai/key-default'

describe('readAiKeySource', () => {
  it('keeps an explicit hireiq choice', () => {
    expect(readAiKeySource('hireiq')).toBe('hireiq')
  })

  it('reads byok only when that is the stored value', () => {
    expect(readAiKeySource('byok')).toBe('byok')
    expect(readAiKeySource(null)).toBe('hireiq')
    expect(readAiKeySource(undefined)).toBe('hireiq')
  })
})

describe('keySourceAfterClear', () => {
  it('does not fall back onto the shared key when the request is byok or omitted', () => {
    expect(keySourceAfterClear('byok')).toBe('byok')
    expect(keySourceAfterClear(undefined)).toBe('byok')
  })

  it('stays on hireiq only when that choice is explicit', () => {
    expect(keySourceAfterClear('hireiq')).toBe('hireiq')
  })
})

describe('setupGate', () => {
  it('asks for a key when the account is byok and none is saved', () => {
    expect(setupGate({ keySource: 'byok', hasOwnKey: false, resumeCount: 1 })).toEqual({
      needsKey: true,
      needsResume: false,
      showSetup: true,
    })
  })

  it('leaves an existing hireiq choice on Today when a resume exists', () => {
    expect(setupGate({ keySource: 'hireiq', hasOwnKey: false, resumeCount: 2 })).toEqual({
      needsKey: false,
      needsResume: false,
      showSetup: false,
    })
  })

  it('keeps Today reachable when the key is saved and the resume is not', () => {
    expect(setupGate({ keySource: 'byok', hasOwnKey: true, resumeCount: 0 })).toEqual({
      needsKey: false,
      needsResume: true,
      showSetup: false,
    })
  })

  it('still blocks Today when the key is missing, even if a resume exists', () => {
    expect(setupGate({ keySource: 'byok', hasOwnKey: false, resumeCount: 3 })).toMatchObject({
      showSetup: true,
      needsKey: true,
      needsResume: false,
    })
  })
})
