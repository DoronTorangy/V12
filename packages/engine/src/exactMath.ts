/**
 * The maths the simulation does, the same to the last bit in every engine (determinism D3). JavaScript says exactly
 * what `+`, `-`, `*`, `/` and `Math.sqrt` give, but not `Math.sin`, `Math.cos`, `Math.atan`, `Math.atan2` or
 * `Math.hypot`: V8, SpiderMonkey and JavaScriptCore each have their own, and two versions of one can differ (Node 22's
 * `atan2` and Chromium's do, in the last bit). These are fdlibm's (FreeBSD's msun), written with what is exact
 * everywhere, so a world run in a page, in a worker, on a server or in a replay comes out the same.
 *
 * Within a unit in the last place of `Math`'s; they are not faster. What only draws (a view, an effect) has no need of
 * them: what decides does
 */

/** The high 32 bits of a number as a double: its sign, its exponent and the top of its fraction */
const view = new DataView(new ArrayBuffer(8))
function highWord(x: number): number {
	view.setFloat64(0, x)
	return view.getInt32(0)
}

// ---- sin, cos (k_sin.c, k_cos.c, e_rem_pio2.c)

const S1 = -1.66666666666666324348e-1
const S2 = 8.33333333332248946124e-3
const S3 = -1.98412698298579493134e-4
const S4 = 2.75573137070700676789e-6
const S5 = -2.50507602534068634195e-8
const S6 = 1.58969099521155010221e-10

/** sin on [-π/4, π/4], of `x + y` where `y` is the tail of a reduced argument (`tail` false when there is none) */
function kernelSin(x: number, y: number, tail: boolean): number {
	const z = x * x
	const w = z * z
	const r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6)
	const v = z * x
	if (!tail) return x + v * (S1 + z * r)
	return x - (z * (0.5 * y - v * r) - y - v * S1)
}

const C1 = 4.16666666666666019037e-2
const C2 = -1.38888888888741095749e-3
const C3 = 2.48015872894767294178e-5
const C4 = -2.75573143513906633035e-7
const C5 = 2.0875723212981748279e-9
const C6 = -1.13596475577881948265e-11

/** cos on [-π/4, π/4], of `x + y` */
function kernelCos(x: number, y: number): number {
	const z = x * x
	let w = z * z
	const r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6))
	const hz = 0.5 * z
	w = 1 - hz
	return w + (1 - w - hz + (z * r - x * y))
}

const INV_PIO2 = 6.36619772367581382433e-1
const PIO2_1 = 1.57079632673412561417
const PIO2_1T = 6.07710050650619224932e-11
const PIO2_2 = 6.0771005063039659766e-11
const PIO2_2T = 2.02226624879595063154e-21
const PIO2_3 = 2.0222662487111664558e-21
const PIO2_3T = 8.47842766036889956997e-32
const TWO_PI = 6.283185307179586
/** 1.5 × 2⁵²: added and taken away, it rounds a number to the nearest integer, ties to even, in every engine */
const ROUNDER = 6755399441055744

/** `x` less the nearest multiple of π/2: which multiple (`n`), and the rest as a head and a tail (`y0 + y1`) */
const reduced = { n: 0, y0: 0, y1: 0 }
function reduce(x: number): void {
	// far out (more than 2²⁰·π/2), whole turns are taken off first: less exact than fdlibm's long reduction, as exact
	// in every engine, and an angle in a game is never there
	if (Math.abs(x) > 1647099.3291652855) x -= TWO_PI * (x / TWO_PI + ROUNDER - ROUNDER)
	const fn = x * INV_PIO2 + ROUNDER - ROUNDER
	let r = x - fn * PIO2_1
	let w = fn * PIO2_1T
	let y0 = r - w
	const j = (highWord(x) >> 20) & 0x7ff
	let i = j - ((highWord(y0) >> 20) & 0x7ff)
	if (i > 16) {
		// a second step, where the first took off nearly all of it
		let t = r
		w = fn * PIO2_2
		r = t - w
		w = fn * PIO2_2T - (t - r - w)
		y0 = r - w
		i = j - ((highWord(y0) >> 20) & 0x7ff)
		if (i > 49) {
			t = r
			w = fn * PIO2_3
			r = t - w
			w = fn * PIO2_3T - (t - r - w)
			y0 = r - w
		}
	}
	reduced.n = fn
	reduced.y0 = y0
	reduced.y1 = r - y0 - w
}

/**
 * The sine, the same in every engine (fdlibm's)
 *
 * @beta
 */
export function sin(x: number): number {
	const ax = Math.abs(x)
	if (ax <= 0.7853981633974483) return ax < 7.450580596923828e-9 ? x : kernelSin(x, 0, false)
	if (!Number.isFinite(x)) return NaN
	reduce(x)
	const { y0, y1 } = reduced
	switch (reduced.n & 3) {
		case 0:
			return kernelSin(y0, y1, true)
		case 1:
			return kernelCos(y0, y1)
		case 2:
			return -kernelSin(y0, y1, true)
		default:
			return -kernelCos(y0, y1)
	}
}

/**
 * The cosine, the same in every engine (fdlibm's)
 *
 * @beta
 */
export function cos(x: number): number {
	const ax = Math.abs(x)
	if (ax <= 0.7853981633974483) return ax < 7.450580596923828e-9 ? 1 : kernelCos(x, 0)
	if (!Number.isFinite(x)) return NaN
	reduce(x)
	const { y0, y1 } = reduced
	switch (reduced.n & 3) {
		case 0:
			return kernelCos(y0, y1)
		case 1:
			return -kernelSin(y0, y1, true)
		case 2:
			return -kernelCos(y0, y1)
		default:
			return kernelSin(y0, y1, true)
	}
}

// ---- atan, atan2 (s_atan.c, e_atan2.c)

const ATAN_HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.570796326794896558]
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17]
const AT = [
	3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.1111110405462355788e-1, 9.09088713343650656196e-2,
	-7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.6531572744216915527e-2,
	1.62858201153657823623e-2
]

/**
 * The arctangent, the same in every engine (fdlibm's)
 *
 * @beta
 */
export function atan(x: number): number {
	if (Number.isNaN(x)) return NaN
	const negative = x < 0 || Object.is(x, -0)
	let ax = Math.abs(x)
	if (ax >= 7.378697629483821e19) return negative ? -(ATAN_HI[3] + ATAN_LO[3]) : ATAN_HI[3] + ATAN_LO[3]
	let id: number
	if (ax < 0.4375) {
		if (ax < 7.450580596923828e-9) return x
		id = -1
		ax = x
	} else if (ax < 1.1875) {
		if (ax < 0.6875) {
			id = 0
			ax = (2 * ax - 1) / (2 + ax)
		} else {
			id = 1
			ax = (ax - 1) / (ax + 1)
		}
	} else if (ax < 2.4375) {
		id = 2
		ax = (ax - 1.5) / (1 + 1.5 * ax)
	} else {
		id = 3
		ax = -1 / ax
	}
	const z = ax * ax
	const w = z * z
	const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))))
	const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))))
	if (id < 0) return ax - ax * (s1 + s2)
	const result = ATAN_HI[id] - (ax * (s1 + s2) - ATAN_LO[id] - ax)
	return negative ? -result : result
}

const PI = 3.141592653589793116
const PI_LO = 1.2246467991473531772e-16
const PI_O_2 = 1.570796326794896558
const PI_O_4 = 7.85398163397448279e-1

/**
 * The angle of a point from the x axis, `atan2(y, x)`, the same in every engine (fdlibm's)
 *
 * @beta
 */
export function atan2(y: number, x: number): number {
	if (Number.isNaN(x) || Number.isNaN(y)) return NaN
	if (x === 1) return atan(y)
	const yNegative = y < 0 || Object.is(y, -0)
	const xNegative = x < 0 || Object.is(x, -0)
	if (y === 0) return xNegative ? (yNegative ? -PI : PI) : y
	if (x === 0) return yNegative ? -PI_O_2 : PI_O_2
	if (!Number.isFinite(x)) {
		if (!Number.isFinite(y)) {
			const angle = xNegative ? 3 * PI_O_4 : PI_O_4
			return yNegative ? -angle : angle
		}
		const angle = xNegative ? PI : 0
		return yNegative ? -angle : angle
	}
	if (!Number.isFinite(y)) return yNegative ? -PI_O_2 : PI_O_2
	const ratio = Math.abs(y / x)
	let z: number
	if (ratio > 1.152921504606847e18) z = PI_O_2 + 0.5 * PI_LO
	else if (xNegative && ratio < 8.673617379884035e-19) z = 0
	else z = atan(ratio)
	if (!xNegative) return yNegative ? -z : z
	return yNegative ? z - PI_LO - PI : PI - (z - PI_LO)
}

/**
 * The length of `(x, y)`, `√(x² + y²)`, the same in every engine (`Math.hypot` is not: it scales its arguments as each
 * engine likes). For the lengths of a game, which are neither near 1e154 nor near 1e-154
 *
 * @beta
 */
export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y)

// ---- exp

const LN2 = 6.93147180559945286227e-1
/** Terms of the series: at a remainder under half of ln 2, the next term is under 1e-24 of the sum, well under a double's last place */
const EXP_TERMS = 18

/**
 * e^x, the same in every engine (`Math.exp` is not: each has its own): `x` is split into a count of ln 2 and a
 * remainder under half of one, the remainder's exponential is its Taylor series (adding and multiplying alone, which
 * are exact everywhere), and the result is that doubled or halved the count of times. Within a few units in the last
 * place of `Math.exp`'s; the point is sameness, not speed. What a response curve of the computer player's is made of
 * (`curve.saturate`, AI plan B1)
 */
export function exp(x: number): number {
	if (x !== x) return NaN
	if (x > 709.782712893384) return Infinity
	if (x < -745.1332191019412) return 0
	const k = Math.round(x / LN2)
	const r = x - k * LN2
	let term = 1
	let sum = 1
	for (let i = 1; i <= EXP_TERMS; i++) {
		term *= r / i
		sum += term
	}
	// 2^k by doubling or halving: a count of exact steps, never `**`
	if (k > 0) for (let i = 0; i < k; i++) sum *= 2
	else for (let i = 0; i < -k; i++) sum *= 0.5
	return sum
}

/**
 * The simulation's maths, the same in every engine: what a game's rules use in the place of `Math`'s, so that its
 * worlds come out the same in a page, on a server and in a replay (`sin`, `cos`, `atan`, `atan2`, `hypot`, `exp`)
 *
 * @beta
 */
export const exactMath = { sin, cos, atan, atan2, hypot, exp } as const
