import { matchTrigger } from '../services/flow-engine'
import { FlowNode } from '../types/flow.types'

function makeTriggerNode(matchType: string, keyword?: string, pattern?: string): FlowNode {
  return {
    id: 'n1',
    type: 'trigger' as const,
    data: { matchType: matchType as any, keyword, pattern },
    position: { x: 0, y: 0 },
  }
}

describe('matchTrigger', () => {
  it('exact — matches identical lowercase text', () => {
    expect(matchTrigger(makeTriggerNode('exact', 'halo'), 'Halo')).toBe(true)
  })

  it('exact — does not match partial text', () => {
    expect(matchTrigger(makeTriggerNode('exact', 'halo'), 'halo dunia')).toBe(false)
  })

  it('contains — matches when text includes keyword', () => {
    expect(matchTrigger(makeTriggerNode('contains', 'order'), 'cek order saya')).toBe(true)
  })

  it('contains — does not match when keyword absent', () => {
    expect(matchTrigger(makeTriggerNode('contains', 'order'), 'halo')).toBe(false)
  })

  it('regex — matches valid pattern', () => {
    expect(matchTrigger(makeTriggerNode('regex', undefined, '^\\d{4}$'), '1234')).toBe(true)
  })

  it('regex — returns false for invalid regex', () => {
    expect(matchTrigger(makeTriggerNode('regex', undefined, '[invalid'), 'test')).toBe(false)
  })

  it('catchAll — always matches', () => {
    expect(matchTrigger(makeTriggerNode('catchAll'), 'anything')).toBe(true)
  })
})
