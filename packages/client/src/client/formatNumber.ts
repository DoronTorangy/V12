/**
 * A number as the screens write it: marked in thousands the English way, whole unless `decimals` asks for some. One
 * place, so that a gold count reads the same in the bar, the panels, the observer's lines and the score
 */
export function formatNumber(value: number, decimals = 0): string {
	const digits = Math.max(0, decimals)
	return (digits === 0 ? Math.round(value) : value).toLocaleString('en-US', { maximumFractionDigits: digits })
}
