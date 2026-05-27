process.env.JWT_SECRET = 'test_secret_64_chars_long_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
process.env.JWT_REFRESH_SECRET = 'refresh_secret_64_chars_long_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'

import { signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/token'

const payload = { userId: 'u1', role: 'USER', email: 'test@test.com' }

test('access token round-trip', () => {
  const token = signAccessToken(payload)
  const decoded = verifyAccessToken(token)
  expect(decoded.userId).toBe('u1')
  expect(decoded.role).toBe('USER')
})

test('refresh token round-trip', () => {
  const token = signRefreshToken(payload)
  const decoded = verifyRefreshToken(token)
  expect(decoded.userId).toBe('u1')
})

test('invalid token throws', () => {
  expect(() => verifyAccessToken('bad.token.here')).toThrow()
})
