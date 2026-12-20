/*
 * The Compact's line as dashes (`line.ts`, `lineLite.ts`): where each starts and ends, with no renderer
 */

/** A dash's length and the gap after it, in cells */
export const DASH = { long: 1.2, gap: 1.0, wide: 0.28 }

/** The dashes along a line of points: where each starts and ends */
export function dashesOf(points: readonly { x: number; z: number }[]): { from: { x: number; z: number }; to: { x: number; z: number } }[] {
	const dashes: { from: { x: number; z: number }; to: { x: number; z: number } }[] = []
	let carry = 0
	for (let i = 1; i < points.length; i++) {
		const [a, b] = [points[i - 1], points[i]]
		const length = Math.hypot(b.x - a.x, b.z - a.z)
		if (length === 0) continue
		const at = (t: number) => ({ x: a.x + ((b.x - a.x) * t) / length, z: a.z + ((b.z - a.z) * t) / length })
		for (let t = carry; t < length; t += DASH.long + DASH.gap) dashes.push({ from: at(t), to: at(Math.min(length, t + DASH.long)) })
		carry = (((carry - length) % (DASH.long + DASH.gap)) + DASH.long + DASH.gap) % (DASH.long + DASH.gap)
	}
	return dashes
}
