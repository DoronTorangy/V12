/**
 * The pictures particles and marks are drawn with that are made in the page (a dot, a puff, a spark, a flare, a
 * ring, a drop…): the client's own drawings (`client/fx/textures.ts`), copied as they are, less Babylon's textures
 * around them. What a game with no files of its own still has.
 */
import { seeded } from '#client/client/fx/values'

/**
 * The pictures made in the page, by name (`ParticleTexture`)
 *
 * @beta
 */
export const MADE_TEXTURES = [
	'dot',
	'soft',
	'puff',
	'spark',
	'flare',
	'ring',
	'drop',
	'square',
	'stain',
	'crack',
	'rays',
	'streak',
	'bubble',
	'splat',
	'plus',
	'leaf'
] as const
export type MadeTexture = (typeof MADE_TEXTURES)[number]

const SIZE = 64
/** Those drawn bigger, for their detail: a sunburst's rays, a splatter's drops */
const SIZES: Partial<Record<MadeTexture, number>> = { rays: 256, splat: 128, bubble: 128 }

type Draw = (context: CanvasRenderingContext2D, size: number) => void

const radial = (context: CanvasRenderingContext2D, x: number, y: number, radius: number, stops: [number, number][]) => {
	const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
	for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(255,255,255,${alpha})`)
	context.fillStyle = gradient
	context.beginPath()
	context.arc(x, y, radius, 0, Math.PI * 2)
	context.fill()
}

const DRAW: Record<MadeTexture, Draw> = {
	dot: (context, size) =>
		radial(context, size / 2, size / 2, size / 2, [
			[0, 1],
			[0.4, 0.6],
			[1, 0]
		]),
	// softer still, falling off to its edge: gases, mist
	soft: (context, size) => {
		const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
		for (let i = 0; i <= 8; i++) gradient.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 2})`)
		context.fillStyle = gradient
		context.fillRect(0, 0, size, size)
	},
	// soft blobs over each other: smoke, dust
	puff: (context, size) => {
		const random = seeded(7)
		for (let i = 0; i < 9; i++) {
			const angle = random() * Math.PI * 2
			const reach = random() * size * 0.16
			radial(context, size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach, size * (0.22 + random() * 0.14), [
				[0, 0.42],
				[0.6, 0.2],
				[1, 0]
			])
		}
	},
	// a bright line, up and down: drawn long along the way it goes (`billboard: 'stretched'`)
	spark: (context, size) => {
		const gradient = context.createLinearGradient(0, 0, 0, size)
		gradient.addColorStop(0, 'rgba(255,255,255,0)')
		gradient.addColorStop(0.5, 'rgba(255,255,255,1)')
		gradient.addColorStop(1, 'rgba(255,255,255,0)')
		context.fillStyle = gradient
		context.fillRect(size * 0.38, 0, size * 0.24, size)
		radial(context, size / 2, size / 2, size * 0.2, [
			[0, 1],
			[1, 0]
		])
	},
	// a star of light: a glint, a flash
	flare: (context, size) => {
		radial(context, size / 2, size / 2, size / 2, [
			[0, 1],
			[0.15, 0.7],
			[0.5, 0.12],
			[1, 0]
		])
		for (const [w, h] of [
			[size, size * 0.05],
			[size * 0.05, size]
		]) {
			context.fillStyle = 'rgba(255,255,255,0.75)'
			context.fillRect((size - w) / 2, (size - h) / 2, w, h)
		}
	},
	// a shockwave's edge
	ring: (context, size) =>
		radial(context, size / 2, size / 2, size / 2, [
			[0, 0],
			[0.62, 0],
			[0.82, 1],
			[1, 0]
		]),
	drop: (context, size) => {
		context.fillStyle = 'rgba(255,255,255,1)'
		context.beginPath()
		context.moveTo(size / 2, size * 0.08)
		context.quadraticCurveTo(size * 0.82, size * 0.62, size / 2, size * 0.92)
		context.quadraticCurveTo(size * 0.18, size * 0.62, size / 2, size * 0.08)
		context.fill()
	},
	// a leaf: pointed at both ends, a rib down its middle
	leaf: (context, size) => {
		context.fillStyle = 'rgba(255,255,255,1)'
		context.beginPath()
		context.moveTo(size * 0.5, size * 0.06)
		context.bezierCurveTo(size * 0.9, size * 0.3, size * 0.82, size * 0.72, size * 0.5, size * 0.94)
		context.bezierCurveTo(size * 0.18, size * 0.72, size * 0.1, size * 0.3, size * 0.5, size * 0.06)
		context.fill()
		context.strokeStyle = 'rgba(160,160,160,1)'
		context.lineWidth = size * 0.04
		context.beginPath()
		context.moveTo(size * 0.5, size * 0.12)
		context.lineTo(size * 0.5, size * 0.9)
		context.stroke()
	},
	square: (context, size) => {
		context.fillStyle = 'rgba(255,255,255,1)'
		context.fillRect(size * 0.1, size * 0.1, size * 0.8, size * 0.8)
	},
	// cracks running out from the middle: the ground broken
	crack: (context, size) => {
		const random = seeded(5)
		context.strokeStyle = 'rgba(255,255,255,1)'
		context.lineCap = 'round'
		const branch = (x: number, y: number, angle: number, length: number, width: number) => {
			if (length < 3 || width < 0.4) return
			context.lineWidth = width
			context.beginPath()
			context.moveTo(x, y)
			let at = { x, y }
			for (let step = 0; step < 4; step++) {
				angle += (random() - 0.5) * 0.9
				at = { x: at.x + (Math.cos(angle) * length) / 4, y: at.y + (Math.sin(angle) * length) / 4 }
				context.lineTo(at.x, at.y)
			}
			context.stroke()
			branch(at.x, at.y, angle + (random() - 0.5) * 1.2, length * 0.6, width * 0.65)
			if (random() < 0.6) branch(at.x, at.y, angle + (random() < 0.5 ? 0.8 : -0.8), length * 0.45, width * 0.55)
		}
		for (let i = 0; i < 6; i++) branch(size / 2, size / 2, (i / 6) * Math.PI * 2 + random() * 0.6, size * 0.26, 2.2)
	},
	// rays of light out of a bright middle, of many lengths, soft: the sun breaking out
	rays: (context, size) => {
		const random = seeded(19)
		const middle = size / 2
		context.globalCompositeOperation = 'lighter'
		const count = 28
		for (let i = 0; i < count; i++) {
			const angle = (i / count) * Math.PI * 2 + (random() - 0.5) * 0.12
			const long = middle * (i % 2 ? 0.55 + random() * 0.25 : 0.8 + random() * 0.2)
			const wide = (i % 2 ? 0.035 : 0.06) + random() * 0.02
			const gradient = context.createRadialGradient(middle, middle, 0, middle, middle, long)
			gradient.addColorStop(0, 'rgba(255,255,255,0.55)')
			gradient.addColorStop(0.35, 'rgba(255,255,255,0.3)')
			gradient.addColorStop(1, 'rgba(255,255,255,0)')
			context.fillStyle = gradient
			context.beginPath()
			context.moveTo(middle, middle)
			context.lineTo(middle + Math.cos(angle - wide) * long, middle + Math.sin(angle - wide) * long)
			context.lineTo(middle + Math.cos(angle + wide) * long, middle + Math.sin(angle + wide) * long)
			context.closePath()
			context.fill()
		}
		context.globalCompositeOperation = 'source-over'
		radial(context, middle, middle, size * 0.18, [
			[0, 1],
			[0.5, 0.45],
			[1, 0]
		])
	},
	// a soft line, brightest in its middle and fading to both ends: a ray, a streak of light
	streak: (context, size) => {
		const gradient = context.createLinearGradient(0, 0, 0, size)
		gradient.addColorStop(0, 'rgba(255,255,255,0)')
		gradient.addColorStop(0.5, 'rgba(255,255,255,1)')
		gradient.addColorStop(1, 'rgba(255,255,255,0)')
		const across = context.createLinearGradient(0, 0, size, 0)
		for (const [at, alpha] of [
			[0.3, 0],
			[0.5, 1],
			[0.7, 0]
		])
			across.addColorStop(at, `rgba(255,255,255,${alpha})`)
		context.fillStyle = gradient
		context.fillRect(size * 0.3, 0, size * 0.4, size)
		context.globalCompositeOperation = 'destination-in'
		context.fillStyle = across
		context.fillRect(0, 0, size, size)
		context.globalCompositeOperation = 'source-over'
	},
	// a bubble: a thin bright skin, a glint, nearly clear inside
	bubble: (context, size) => {
		const middle = size / 2
		radial(context, middle, middle, middle * 0.92, [
			[0, 0.08],
			[0.7, 0.14],
			[0.88, 0.75],
			[0.95, 0.9],
			[1, 0]
		])
		radial(context, middle - size * 0.17, middle - size * 0.17, size * 0.13, [
			[0, 0.95],
			[0.5, 0.5],
			[1, 0]
		])
		radial(context, middle + size * 0.2, middle + size * 0.22, size * 0.06, [
			[0, 0.5],
			[1, 0]
		])
	},
	// a splatter: a blob, drops thrown off it and streaks where they ran
	splat: (context, size) => {
		const random = seeded(23)
		const middle = size / 2
		context.fillStyle = 'rgba(255,255,255,1)'
		const blob = (x: number, y: number, radius: number) => {
			context.beginPath()
			const points = 14
			for (let i = 0; i <= points; i++) {
				const angle = (i / points) * Math.PI * 2
				const reach = radius * (0.75 + random() * 0.45)
				const px = x + Math.cos(angle) * reach
				const py = y + Math.sin(angle) * reach
				if (i === 0) context.moveTo(px, py)
				else context.lineTo(px, py)
			}
			context.closePath()
			context.fill()
		}
		blob(middle, middle, size * 0.2)
		for (let i = 0; i < 9; i++) blob(middle + (random() - 0.5) * size * 0.2, middle + (random() - 0.5) * size * 0.2, size * (0.06 + random() * 0.07))
		// streaks out, each ending in a drop
		for (let i = 0; i < 11; i++) {
			const angle = random() * Math.PI * 2
			const from = size * 0.16
			const to = size * (0.28 + random() * 0.2)
			const wide = size * (0.012 + random() * 0.02)
			context.lineWidth = wide
			context.lineCap = 'round'
			context.strokeStyle = 'rgba(255,255,255,1)'
			context.beginPath()
			context.moveTo(middle + Math.cos(angle) * from, middle + Math.sin(angle) * from)
			context.lineTo(middle + Math.cos(angle) * to, middle + Math.sin(angle) * to)
			context.stroke()
			blob(middle + Math.cos(angle) * to, middle + Math.sin(angle) * to, wide * 1.3)
		}
		// drops further out
		for (let i = 0; i < 22; i++) {
			const angle = random() * Math.PI * 2
			const reach = size * (0.25 + random() * 0.22)
			blob(middle + Math.cos(angle) * reach, middle + Math.sin(angle) * reach, size * (0.006 + random() * 0.014))
		}
	},
	// a soft cross of light: healing, a blessing
	plus: (context, size) => {
		const middle = size / 2
		context.shadowColor = 'rgba(255,255,255,0.9)'
		context.shadowBlur = size * 0.12
		context.fillStyle = 'rgba(255,255,255,1)'
		const arm = size * 0.13
		const long = size * 0.3
		context.fillRect(middle - arm / 2, middle - long, arm, long * 2)
		context.fillRect(middle - long, middle - arm / 2, long * 2, arm)
		context.shadowBlur = 0
	},
	// an uneven mark on the ground: a scorch, a stain
	stain: (context, size) => {
		const random = seeded(11)
		for (let i = 0; i < 14; i++) {
			const angle = random() * Math.PI * 2
			const reach = random() * size * 0.22
			radial(context, size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach, size * (0.12 + random() * 0.16), [
				[0, 0.7],
				[0.7, 0.35],
				[1, 0]
			])
		}
	}
}

/** Whether a texture's name is one made in the page */
export const isMade = (name: string): name is MadeTexture => (MADE_TEXTURES as readonly string[]).includes(name)

/** How big a made picture is drawn, in pixels a side */
export const madeSize = (name: MadeTexture): number => SIZES[name] ?? SIZE

/** Draws a made picture into a canvas's context of its size (`madeSize`), cleared first */
export function drawMade(name: MadeTexture, context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D): void {
	const size = madeSize(name)
	context.clearRect(0, 0, size, size)
	DRAW[name](context as CanvasRenderingContext2D, size)
}
