/** The one way the screens write a number (RV67) */
import { describe, expect, it } from 'vitest'
import { formatNumber } from '#client/client/formatNumber'
import { formatScore } from '#client/client/score'

describe('formatNumber', () => {
	it('marks thousands the English way and rounds to whole numbers', () => {
		expect(formatNumber(1234567)).toBe('1,234,567')
		expect(formatNumber(999.6)).toBe('1,000')
		expect(formatNumber(0)).toBe('0')
		expect(formatNumber(-1500)).toBe('-1,500')
	})

	it('keeps the decimals asked for, and drops a trailing zero', () => {
		expect(formatNumber(1234.56, 1)).toBe('1,234.6')
		expect(formatNumber(12, 1)).toBe('12')
	})

	it('is what the score writes', () => {
		expect(formatScore('number', 12345.4)).toBe(formatNumber(12345.4))
		expect(formatScore('decimal', 12345.46)).toBe(formatNumber(12345.46, 1))
	})
})
