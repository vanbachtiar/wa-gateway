import { interpolate } from '../services/flow-executors'

describe('interpolate', () => {
  it('replaces {{var}} with variable value', () => {
    expect(interpolate('Halo {{nama}}!', { nama: 'Budi' })).toBe('Halo Budi!')
  })

  it('replaces multiple vars', () => {
    expect(interpolate('{{a}} dan {{b}}', { a: 'x', b: 'y' })).toBe('x dan y')
  })

  it('leaves unknown vars as empty string', () => {
    expect(interpolate('Halo {{unknown}}!', {})).toBe('Halo !')
  })

  it('returns template unchanged when no vars', () => {
    expect(interpolate('no vars here', {})).toBe('no vars here')
  })
})
