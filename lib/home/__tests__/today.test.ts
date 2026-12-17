import { describe, expect, it } from 'vitest'
import { referralDraftsForToday, whatWorkedCounts } from '@/lib/home/today'

describe('referralDraftsForToday', () => {
  it('keeps drafting messages and drops empty or already-asked rows', () => {
    const drafts = referralDraftsForToday([
      {
        id: '1',
        stage: 'drafting',
        messageDraft: '  Hi Ada  ',
        person: 'Ada Lovelace',
        company: 'Analytical',
      },
      {
        id: '2',
        stage: 'intro_asked',
        messageDraft: 'Already sent by the user',
        person: 'Grace',
        company: 'Hopper',
      },
      {
        id: '3',
        stage: 'drafting',
        messageDraft: '   ',
        person: 'Empty',
        company: null,
      },
    ])
    expect(drafts).toEqual([
      {
        id: '1',
        title: 'Ada Lovelace',
        subtitle: 'Ask at Analytical',
        body: 'Hi Ada',
      },
    ])
  })
})

describe('whatWorkedCounts', () => {
  it('counts logged referral asks and referred rows, plus tracker conversation statuses', () => {
    const worked = whatWorkedCounts({
      outreachStages: ['drafting', 'intro_asked', 'referred', 'not-a-stage'],
      applicationStatuses: ['applied', 'screening', 'interviewing', 'rejected'],
    })
    expect(worked).toEqual({ asked: 2, referred: 1, inConversation: 2 })
  })
})
