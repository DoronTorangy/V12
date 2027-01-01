/**
 * A system of particles moved on the processor: what Babylon's `ParticleSystem` did for the client's effects, step
 * for step and random for random, with every particle's numbers in arrays of their own (one array a field) and
 * nothing made while it runs. No renderer is known here: `write` lays the particles alive into a stream's records.
 *
 * **Babylon's step, kept** (`thinParticleSystem.pure.js`, `thinParticleSystem.function.js`). A step moves what is
 * alive, then lets new ones go. A particle alive: its age (the step cut short where it ends within it), its colour,
 * its turning, its way times the step (times the velocity curve, less the drag), its place, the noise and the pull
 * on its way, its size, its frame of the sheet; one at its end is replaced by the last. A particle let go: its life
 * and how fast, where, which way, its size and stretch, its turning and angle, the curves' first two keys, its
 * colour. Every random is drawn where Babylon draws it and only where it does (a range of one number draws none), so
 * a system given the same random as Babylon's is the same particles: `tests/liteParticles.test.ts` holds it to that.
 *
 * **A curve over a particle's life** (size, turning, velocity, drag, colour) is Babylon's: the particle keeps the
 * two keys it is between as two numbers, each drawn between the key's least and most as the particle reaches it,
 * and goes from the one to the other.
 *
 * **What is not Babylon's.** The noise is worked out, not read back from a texture drawn every frame: a point of
 * Babylon's noise texture over time is one sine wave (every corner's gradient turns at the same rate), so a particle
 * keeps the wave's two numbers for each axis, worked out as it is let go from the texture's own formula. An emitter
 * on a particle (`sub`) is one system for all of them, let go from where each particle is, not a system cloned a
 * particle. A particle's tint as it was let go (`ParticleOver.color`) is laid into the keys it draws.
 */

/** A random from 0 to 1 */
export type Random = () => number

/** How its particles face: the camera, the camera but upright, long along their way, lying flat */
export const FACING = { camera: 0, up: 1, stretched: 2, flat: 3 } as const
/** How they are laid over what is behind */
export const BLEND = { alpha: 0, add: 1, multiply: 2 } as const

/** Floats a particle takes in a stream: its place, size across and up, angle, colour, way, and a word (`write`) */
export const PARTICLE_FLOATS = 14

/** Where particles start and which way they go: Babylon's emitters by their numbers, or the caller's own */
export type Emitter =
	| { type: 'point' }
	/** `range`: 0 from the surface only, 1 from anywhere inside */
	| { type: 'sphere' | 'hemisphere'; radius: number; range: number; spread: number }
	| { type: 'box'; min: [number, number, number]; max: [number, number, number] }
	| { type: 'cone'; radius: number; angle: number; spread: number }
	| { type: 'cylinder'; radius: number; height: number; range: number; spread: number; directed: boolean }
	| { type: 'mesh'; positions: ArrayLike<number>; indices: ArrayLike<number>; normals?: ArrayLike<number> }
	| {
			type: 'custom'
			/** Where one starts, from the emitter */
			position(out: Float64Array): void
			/** Which way it goes, given where it starts */
			direction(start: Float64Array, out: Float64Array): void
	  }

/** An emitter on each particle of a system: another system, let go from where the particle ends or all its life */
export interface SubEmitter {
	system: ParticleSystem
	on: 'death' | 'birth'
	/** At a particle's end: how many are let go there. All its life: how many a second */
	count: number
}

const INITIAL = 1

/** What `segment` found: the key before, the key after, how far from the one to the other. In an array: a number with a fraction kept in a variable of the module is made anew at every write */
const SEGMENT = new Float64Array(3)

/** The two keys a time of life is between and how far from the one to the other (Babylon's `_GetCurrentGradientToRef`) */
function segment(ratio: number, times: Float64Array, stride: number): void {
	const count = times.length / stride
	if (times[0] > ratio) {
		SEGMENT[0] = SEGMENT[1] = 0
		SEGMENT[2] = 1
		return
	}
	for (let k = 0; k < count - 1; k++) {
		const from = times[k * stride]
		const to = times[(k + 1) * stride]
		if (ratio >= from && ratio <= to) {
			SEGMENT[0] = k
			SEGMENT[1] = k + 1
			SEGMENT[2] = (ratio - from) / (to - from)
			return
		}
	}
	SEGMENT[0] = SEGMENT[1] = count - 1
	SEGMENT[2] = 1
}

const START = new Float64Array(3)
const WAY = new Float64Array(3)
const WAVE = new Float64Array(2)
const TWO_PI = Math.PI * 2

/** Babylon's noise texture's gradient at a corner of its grid, as the two numbers of its sine over time, a axis each */
function corner(x: number, y: number, dx: number, dy: number, weight: number): void {
	const fract = (v: number) => v - Math.floor(v)
	const px = (-1 + 2 * fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453123)) * 6.283
	const py = (-1 + 2 * fract(Math.sin(x * 269.5 + y * 183.3) * 43758.5453123)) * 6.283
	// sin(p + T) = sin p cos T + cos p sin T
	WAVE[0] += weight * (dx * Math.cos(px) + dy * Math.cos(py))
	WAVE[1] += weight * (dx * Math.sin(px) + dy * Math.sin(py))
}

/**
 * Babylon's noise texture at a point (`ShadersWGSL/noise.fragment.js`: gradient noise summed over octaves, each
 * twice as fine and `persistence` times as strong) as a wave over its time T: `WAVE[0] sin T + WAVE[1] cos T`.
 * The point is where a particle's two random coordinates read the texture (`_fetchR`: the upper half of it)
 */
export function noiseWave(u: number, v: number, octaves: number, persistence: number): Float64Array {
	WAVE[0] = WAVE[1] = 0
	const x = Math.abs(u) * 0.5 + 0.5
	const y = Math.abs(v) * 0.5 + 0.5
	for (let octave = 0; octave < octaves; octave++) {
		const frequency = 2 ** octave
		const amplitude = persistence ** octave
		const fx = x * frequency
		const fy = y * frequency
		const ix = Math.floor(fx)
		const iy = Math.floor(fy)
		const tx = fx - ix
		const ty = fy - iy
		const wx = tx * tx * (3 - 2 * tx)
		const wy = ty * ty * (3 - 2 * ty)
		corner(ix, iy, tx, ty, amplitude * (1 - wx) * (1 - wy))
		corner(ix + 1, iy, tx - 1, ty, amplitude * wx * (1 - wy))
		corner(ix, iy + 1, tx, ty - 1, amplitude * (1 - wx) * wy)
		corner(ix + 1, iy + 1, tx - 1, ty - 1, amplitude * wx * wy)
	}
	return WAVE
}

export class ParticleSystem {
	/** How many are alive: the first `count` of every array */
	count = 0

	// ---- a particle's numbers, an array each
	readonly age: Float64Array
	readonly life: Float64Array
	/** Where it is: from the emitter where the system is `local`, in the world where not */
	readonly px: Float32Array
	readonly py: Float32Array
	readonly pz: Float32Array
	/** Its way: how far it goes a second */
	readonly vx: Float32Array
	readonly vy: Float32Array
	readonly vz: Float32Array
	/** The way it was let go, kept where it was let go at no speed: what one lying flat faces */
	readonly ix: Float32Array
	readonly iy: Float32Array
	readonly iz: Float32Array
	readonly size: Float32Array
	readonly sx: Float32Array
	readonly sy: Float32Array
	readonly angle: Float32Array
	readonly spin: Float32Array
	/** Its colour now (r, g, b, a), and the two keys' colours it is between */
	readonly colour: Float32Array
	readonly colourFrom: Float32Array
	readonly colourTo: Float32Array
	/** The two numbers a particle is between on each curve: size, turning, velocity, drag (eight floats a particle) */
	readonly between: Float32Array
	/** Which key of each curve it last passed: colour, size, turning, velocity, drag (five bytes a particle) */
	readonly keyAt: Uint8Array
	/** The noise's wave on each axis (two floats an axis) */
	readonly waves: Float32Array
	readonly cell: Uint16Array
	/** How far into its sheet it started, in seconds: not drawn yet where not a number */
	readonly cellOffset: Float64Array
	readonly flags: Uint8Array
	/** What each has of an emitter that rides it all its life, not yet let go: a float for each such emitter */
	private riding?: Float32Array

	// ---- what the system is, set by who owns it
	random: Random = Math.random
	emitter: Emitter = { type: 'point' }
	/** The two ways particles set off between (a point's, a box's, a directed cylinder's, a mesh's without normals) */
	readonly way1 = new Float64Array([0, 1, 0])
	readonly way2 = new Float64Array([0, 1, 0])
	/** Where they are let go from, in the world */
	ex = 0
	ey = 0
	ez = 0
	/** They move with the emitter rather than stay where they were let go */
	local = false
	/** How many a second */
	rate = 0
	/** How many at the next step, in place of the rate's: -1 none (Babylon's `manualEmitCount`) */
	manual = -1
	private excess = 0
	stopped = false
	/** Seconds of the system's own a second: 1; the weather's 0.6 (Babylon's default `updateSpeed`, never set there) */
	timeScale = 1
	minLife = 1
	maxLife = 1
	minPower = 1
	maxPower = 1
	minSize = 1
	maxSize = 1
	minScaleX = 1
	maxScaleX = 1
	minScaleY = 1
	maxScaleY = 1
	minAngle = 0
	maxAngle = 0
	minSpin = 0
	maxSpin = 0
	/** The pull on them, cells a second a second */
	gx = 0
	gy = 0
	gz = 0
	/** Curves over a particle's life as keys of (when, least, most): none where left out */
	sizeKeys?: Float64Array
	spinKeys?: Float64Array
	velocityKeys?: Float64Array
	dragKeys?: Float64Array
	/** The colours over a particle's life: when (a float a key), and a colour a key; a second one a key where a
	 * particle's is a random between the two */
	colourTimes = new Float64Array([0, 1])
	colours = new Float32Array([1, 1, 1, 1, 1, 1, 1, 1])
	colours2?: Float32Array
	/** What a colour is tinted as a particle draws it from a key */
	readonly tint = new Float32Array([1, 1, 1, 1])
	/** The noise: how strong on each axis (0: none), its octaves, how much stronger each is, and its texture's brightness */
	nx = 0
	ny = 0
	nz = 0
	noiseOctaves = 4
	noisePersistence = 2
	noiseBrightness = 0.5
	/** The noise's own clock stands still (the weather's): each particle a pull of its own that never changes */
	noiseStill = false
	/** Frames of its sheet (0: one picture), how fast it goes through them (Babylon's `spriteCellChangeSpeed`),
	 * whether each starts at a random one, whether it goes round */
	frames = 0
	cellSpeed = 1
	cellRandom = false
	cellLoop = false
	/** How far over the ground they fade as they near it (0: not at all), and the ground's height under the emitter */
	soft = 0
	ground = 0
	subs?: SubEmitter[]

	// ---- how it is drawn
	/** The first layer of its picture in the sheets */
	layer = 0
	/** Eaten away as they fade (`ParticleDef.erode`) */
	erode = false
	/** How many cells nearer to the eye they are tested than they are (`ParticleDef.front`) */
	front = 0
	facing: number = FACING.camera
	blend: number = BLEND.add
	/** Drawn over everything (Babylon's rendering groups after the first) */
	over = false
	visible = true
	/** What its colours are times as they are written: the light of the hour and its fading out (rgb), the fading (a) */
	level = 1
	dim = 1

	constructor(readonly capacity: number) {
		const f32 = (floats = 1) => new Float32Array(capacity * floats)
		this.age = new Float64Array(capacity)
		this.life = new Float64Array(capacity)
		this.px = f32()
		this.py = f32()
		this.pz = f32()
		this.vx = f32()
		this.vy = f32()
		this.vz = f32()
		this.ix = f32()
		this.iy = f32()
		this.iz = f32()
		this.size = f32()
		this.sx = f32()
		this.sy = f32()
		this.angle = f32()
		this.spin = f32()
		this.colour = f32(4)
		this.colourFrom = f32(4)
		this.colourTo = f32(4)
		this.between = f32(8)
		this.keyAt = new Uint8Array(capacity * 5)
		this.waves = f32(6)
		this.cell = new Uint16Array(capacity)
		this.cellOffset = new Float64Array(capacity)
		this.flags = new Uint8Array(capacity)
	}

	/** As it was made: nothing alive, nothing of what it was (a system put away and taken again) */
	reset(): void {
		this.count = 0
		this.random = Math.random
		this.emitter = { type: 'point' }
		this.way1.set([0, 1, 0])
		this.way2.set([0, 1, 0])
		this.local = false
		this.rate = 0
		this.manual = -1
		this.excess = 0
		this.stopped = false
		this.timeScale = 1
		this.minSpin = this.maxSpin = 0
		this.gx = this.gy = this.gz = 0
		this.sizeKeys = this.spinKeys = this.velocityKeys = this.dragKeys = undefined
		this.colours2 = undefined
		this.tint.fill(1)
		this.nx = this.ny = this.nz = 0
		this.noiseStill = false
		this.frames = 0
		this.soft = 0
		this.subs = undefined
		this.riding = undefined
		this.over = false
		this.visible = true
		this.level = this.dim = 1
	}

	/** A number between two; none drawn where they are the same (Babylon's `RandomRange`) */
	private range(min: number, max: number): number {
		return min === max ? min : this.random() * (max - min) + min
	}

	/** A key's number, between its least and most (Babylon's `FactorGradient.getFactor`) */
	private factor(keys: Float64Array, key: number): number {
		const least = keys[key * 3 + 1]
		const most = keys[key * 3 + 2]
		return most === least ? least : least + (most - least) * this.random()
	}

	/** A key's colour into a particle's, tinted (Babylon's `ColorGradient.getColorToRef`) */
	private colourOf(key: number, out: Float32Array, at: number): void {
		const { colours, colours2, tint } = this
		const k = key * 4
		if (!colours2) {
			for (let c = 0; c < 4; c++) out[at + c] = colours[k + c] * tint[c]
			return
		}
		const f = this.random()
		for (let c = 0; c < 4; c++) out[at + c] = (colours[k + c] + (colours2[k + c] - colours[k + c]) * f) * tint[c]
	}

	/**
	 * A step of `dt` seconds (of the system's own time: the caller's times `timeScale`): what is alive moved, then new
	 * ones let go by the rate or the count said (Babylon's `animate`). `noiseTime` is the noise's clock (three a second)
	 */
	step(dt: number, noiseTime = 0): void {
		let born: number
		if (this.manual > -1) {
			born = this.manual
			this.excess = 0
			this.manual = 0
		} else {
			const want = this.rate * dt
			born = want >> 0
			this.excess += want - born
		}
		if (this.excess > 1) {
			born += this.excess >> 0
			this.excess -= this.excess >> 0
		}
		if (this.stopped) born = 0
		this.update(dt, noiseTime)
		this.create(born)
	}

	/** Steps run before it is shown (Babylon's `preWarmCycles` of `preWarmStepOffset` steps each) */
	prewarm(steps: number, dt: number, noiseTime = 0): void {
		for (let k = 0; k < steps; k++) this.step(dt, noiseTime)
	}

	/** What is alive moved on by `dt` */
	private update(dt: number, noiseTime: number): void {
		const { age, life, px, py, pz, vx, vy, vz, size, angle, spin, colour, colourFrom, colourTo, between, keyAt, waves, cell, cellOffset } = this
		const { sizeKeys, spinKeys, velocityKeys, dragKeys, colourTimes, gx, gy, gz, nx, ny, nz, frames, soft, subs, local } = this
		const noisy = nx !== 0 || ny !== 0 || nz !== 0
		const sinT = this.noiseStill ? 0 : Math.sin(noiseTime)
		const cosT = this.noiseStill ? 1 : Math.cos(noiseTime)
		const bright = this.noiseBrightness
		const dark = 1 - bright
		const floor = this.ground
		const riding = subs && this.ridingOf(subs)
		for (let i = 0; i < this.count; i++) {
			let d = dt
			const before = age[i]
			let now = before + d
			const lifetime = life[i]
			if (now > lifetime) {
				d = ((lifetime - before) * d) / (now - before)
				now = lifetime
			}
			age[i] = now
			const ratio = now / lifetime
			let scale = d
			const c = i * 4
			const k = i * 5
			const b = i * 8

			// its colour: from the key it passed to the next
			segment(ratio, colourTimes, 1)
			if (SEGMENT[0] !== keyAt[k]) {
				for (let j = 0; j < 4; j++) colourFrom[c + j] = colourTo[c + j]
				this.colourOf(SEGMENT[1], colourTo, c)
				keyAt[k] = SEGMENT[0]
			}
			for (let j = 0; j < 4; j++) colour[c + j] = colourFrom[c + j] + (colourTo[c + j] - colourFrom[c + j]) * SEGMENT[2]
			if (colour[c + 3] < 0) colour[c + 3] = 0

			if (spinKeys) {
				segment(ratio, spinKeys, 3)
				if (SEGMENT[0] !== keyAt[k + 2]) {
					between[b + 2] = between[b + 3]
					between[b + 3] = this.factor(spinKeys, SEGMENT[1])
					keyAt[k + 2] = SEGMENT[0]
				}
				spin[i] = between[b + 2] + (between[b + 3] - between[b + 2]) * SEGMENT[2]
			}
			angle[i] += spin[i] * d

			if (velocityKeys) {
				segment(ratio, velocityKeys, 3)
				if (SEGMENT[0] !== keyAt[k + 3]) {
					between[b + 4] = between[b + 5]
					between[b + 5] = this.factor(velocityKeys, SEGMENT[1])
					keyAt[k + 3] = SEGMENT[0]
				}
				scale *= between[b + 4] + (between[b + 5] - between[b + 4]) * SEGMENT[2]
			}
			if (dragKeys) {
				segment(ratio, dragKeys, 3)
				if (SEGMENT[0] !== keyAt[k + 4]) {
					between[b + 6] = between[b + 7]
					between[b + 7] = this.factor(dragKeys, SEGMENT[1])
					keyAt[k + 4] = SEGMENT[0]
				}
				scale *= 1 - (between[b + 6] + (between[b + 7] - between[b + 6]) * SEGMENT[2])
			}
			px[i] += vx[i] * scale
			py[i] += vy[i] * scale
			pz[i] += vz[i] * scale

			if (noisy) {
				// the texture's red at the particle's three points of it, each from 0 to 1, as a pull from -1 to 1
				const w = i * 6
				const rx = bright + dark * (waves[w] * sinT + waves[w + 1] * cosT)
				const ry = bright + dark * (waves[w + 2] * sinT + waves[w + 3] * cosT)
				const rz = bright + dark * (waves[w + 4] * sinT + waves[w + 5] * cosT)
				vx[i] += (2 * (rx < 0 ? 0 : rx > 1 ? 1 : rx) - 1) * nx * d
				vy[i] += (2 * (ry < 0 ? 0 : ry > 1 ? 1 : ry) - 1) * ny * d
				vz[i] += (2 * (rz < 0 ? 0 : rz > 1 ? 1 : rz) - 1) * nz * d
			}

			if (sizeKeys) {
				segment(ratio, sizeKeys, 3)
				if (SEGMENT[0] !== keyAt[k + 1]) {
					between[b] = between[b + 1]
					between[b + 1] = this.factor(sizeKeys, SEGMENT[1])
					keyAt[k + 1] = SEGMENT[0]
				}
				size[i] = between[b] + (between[b + 1] - between[b]) * SEGMENT[2]
			}

			vx[i] += gx * d
			vy[i] += gy * d
			vz[i] += gz * d

			if (frames > 0) {
				// (Babylon's `Particle.updateCellIndex`)
				let offsetAge = now
				let speed = this.cellSpeed
				if (this.cellRandom) {
					if (cellOffset[i] !== cellOffset[i]) cellOffset[i] = this.random() * lifetime
					if (speed === 0) {
						speed = 1
						offsetAge = cellOffset[i]
					} else offsetAge += cellOffset[i]
				}
				const through = this.cellLoop ? ((offsetAge * speed) % lifetime) / lifetime : (offsetAge * speed) / lifetime
				cell[i] = Math.min(frames - 1, (Math.min(1, Math.max(0, through)) * frames) | 0)
			}

			if (riding) {
				// the emitters that ride it: so many a second from where it is
				let slot = 0
				for (const sub of subs!) {
					if (sub.on !== 'birth') continue
					const at = i * this.rides + slot++
					const due = riding[at] + sub.count * d
					const whole = due >> 0
					riding[at] = due - whole
					if (whole > 0) sub.system.letGoAt(local ? px[i] + this.ex : px[i], local ? py[i] + this.ey : py[i], local ? pz[i] + this.ez : pz[i], whole)
				}
			}

			if (now >= lifetime) {
				if (subs)
					for (const sub of subs)
						if (sub.on === 'death')
							sub.system.letGoAt(local ? px[i] + this.ex : px[i], local ? py[i] + this.ey : py[i], local ? pz[i] + this.ez : pz[i], sub.count)
				// the last takes its place, and is moved in its turn
				const last = --this.count
				if (last !== i) this.move(last, i)
				i--
				continue
			}

			// faded as it nears the ground under the emitter (the client's step after Babylon's)
			if (soft > 0) {
				const above = (local ? py[i] + this.ey : py[i]) - floor
				if (above < soft) colour[c + 3] *= Math.max(0, above / soft)
			}
		}
	}

	private rides = 0
	private ridingOf(subs: SubEmitter[]): Float32Array | undefined {
		if (this.riding) return this.riding
		this.rides = subs.reduce((sum, sub) => sum + (sub.on === 'birth' ? 1 : 0), 0)
		return this.rides ? (this.riding = new Float32Array(this.capacity * this.rides)) : undefined
	}

	/** A particle's every number from one place to another */
	private move(from: number, to: number): void {
		this.age[to] = this.age[from]
		this.life[to] = this.life[from]
		this.px[to] = this.px[from]
		this.py[to] = this.py[from]
		this.pz[to] = this.pz[from]
		this.vx[to] = this.vx[from]
		this.vy[to] = this.vy[from]
		this.vz[to] = this.vz[from]
		this.ix[to] = this.ix[from]
		this.iy[to] = this.iy[from]
		this.iz[to] = this.iz[from]
		this.size[to] = this.size[from]
		this.sx[to] = this.sx[from]
		this.sy[to] = this.sy[from]
		this.angle[to] = this.angle[from]
		this.spin[to] = this.spin[from]
		this.cell[to] = this.cell[from]
		this.cellOffset[to] = this.cellOffset[from]
		this.flags[to] = this.flags[from]
		const { colour, colourFrom, colourTo, between, keyAt, waves, riding } = this
		for (let j = 0; j < 4; j++) {
			colour[to * 4 + j] = colour[from * 4 + j]
			colourFrom[to * 4 + j] = colourFrom[from * 4 + j]
			colourTo[to * 4 + j] = colourTo[from * 4 + j]
		}
		for (let j = 0; j < 8; j++) between[to * 8 + j] = between[from * 8 + j]
		for (let j = 0; j < 5; j++) keyAt[to * 5 + j] = keyAt[from * 5 + j]
		for (let j = 0; j < 6; j++) waves[to * 6 + j] = waves[from * 6 + j]
		if (riding) for (let j = 0; j < this.rides; j++) riding[to * this.rides + j] = riding[from * this.rides + j]
	}

	/** So many let go from a place of the world now: an emitter riding another system's particle */
	letGoAt(x: number, y: number, z: number, count: number): void {
		this.ex = x
		this.ey = y
		this.ez = z
		this.create(count)
	}

	/** New ones let go, as many as there is room for (Babylon's creation queue, in its order) */
	create(born: number): void {
		const { age, life, px, py, pz, vx, vy, vz, between, keyAt, emitter, way1, way2 } = this
		for (let n = 0; n < born; n++) {
			if (this.count === this.capacity) break
			const i = this.count++
			age[i] = 0
			life[i] = this.range(this.minLife, this.maxLife)
			const power = this.range(this.minPower, this.maxPower)

			// where, from the emitter
			let x = 0
			let y = 0
			let z = 0
			let outward = false
			switch (emitter.type) {
				case 'point':
					break
				case 'sphere':
				case 'hemisphere': {
					const radius = emitter.radius - this.range(0, emitter.radius * emitter.range)
					const v = this.range(0, 1)
					const phi = this.range(0, TWO_PI)
					const theta = Math.acos(2 * v - 1)
					x = radius * Math.cos(phi) * Math.sin(theta)
					y = radius * Math.cos(theta)
					z = radius * Math.sin(phi) * Math.sin(theta)
					if (emitter.type === 'hemisphere') y = Math.abs(y)
					outward = true
					break
				}
				case 'box':
					x = this.range(emitter.min[0], emitter.max[0])
					y = this.range(emitter.min[1], emitter.max[1])
					z = this.range(emitter.min[2], emitter.max[2])
					break
				case 'cone': {
					const s = this.range(0, TWO_PI)
					let h = this.range(0, 1)
					h = 1 - h * h
					const radius = (emitter.radius - this.range(0, emitter.radius)) * h
					x = radius * Math.sin(s)
					z = radius * Math.cos(s)
					y = h * (emitter.angle !== 0 ? emitter.radius / Math.tan(emitter.angle / 2) : 1)
					outward = true
					break
				}
				case 'cylinder': {
					y = this.range(-emitter.height / 2, emitter.height / 2)
					const around = this.range(0, TWO_PI)
					const radius = Math.sqrt(this.range((1 - emitter.range) * (1 - emitter.range), 1)) * emitter.radius
					x = radius * Math.cos(around)
					z = radius * Math.sin(around)
					break
				}
				case 'mesh': {
					const { positions, indices, normals } = emitter
					const face = 3 * ((this.random() * (indices.length / 3)) | 0)
					const bu = this.random()
					const bv = this.random() * (1 - bu)
					const bw = 1 - bu - bv
					const a = indices[face] * 3
					const b = indices[face + 1] * 3
					const c = indices[face + 2] * 3
					x = bu * positions[a] + bv * positions[b] + bw * positions[c]
					y = bu * positions[a + 1] + bv * positions[b + 1] + bw * positions[c + 1]
					z = bu * positions[a + 2] + bv * positions[b + 2] + bw * positions[c + 2]
					if (normals) {
						WAY[0] = bu * normals[a] + bv * normals[b] + bw * normals[c]
						WAY[1] = bu * normals[a + 1] + bv * normals[b + 1] + bw * normals[c + 1]
						WAY[2] = bu * normals[a + 2] + bv * normals[b + 2] + bw * normals[c + 2]
					}
					break
				}
				case 'custom':
					emitter.position(START)
					x = START[0]
					y = START[1]
					z = START[2]
					break
			}

			// which way
			let dx: number
			let dy: number
			let dz: number
			if (outward) {
				// out from the emitter's middle, thrown off a little
				const spread = (emitter as { spread: number }).spread
				const length = Math.hypot(x, y, z)
				const inverse = length === 0 ? 1 : 1 / length
				dx = x * inverse + this.range(0, spread)
				dy = y * inverse + this.range(0, spread)
				dz = z * inverse + this.range(0, spread)
				const long = Math.hypot(dx, dy, dz)
				if (long !== 0) {
					dx /= long
					dy /= long
					dz /= long
				}
			} else if (emitter.type === 'cylinder' && !emitter.directed) {
				// out from its axis, turned and tilted a little
				const length = Math.hypot(x, y, z)
				const inverse = length === 0 ? 1 : 1 / length
				dy = this.range(-emitter.spread / 2, emitter.spread / 2)
				const around = Math.atan2(x * inverse, z * inverse) + this.range(-Math.PI / 2, Math.PI / 2) * emitter.spread
				dx = Math.sin(around)
				dz = Math.cos(around)
				const long = Math.hypot(dx, dy, dz)
				dx /= long
				dy /= long
				dz /= long
			} else if (emitter.type === 'custom') {
				START[0] = x
				START[1] = y
				START[2] = z
				emitter.direction(START, WAY)
				dx = WAY[0]
				dy = WAY[1]
				dz = WAY[2]
			} else if (emitter.type === 'mesh' && emitter.normals) {
				dx = WAY[0]
				dy = WAY[1]
				dz = WAY[2]
			} else {
				dx = this.range(way1[0], way2[0])
				dy = this.range(way1[1], way2[1])
				dz = this.range(way1[2], way2[2])
			}
			if (this.local) {
				px[i] = x
				py[i] = y
				pz[i] = z
			} else {
				px[i] = x + this.ex
				py[i] = y + this.ey
				pz[i] = z + this.ez
			}
			// let go at no speed, it keeps the way it would have gone: what one lying flat faces
			if (power === 0) {
				this.ix[i] = dx
				this.iy[i] = dy
				this.iz[i] = dz
				this.flags[i] = INITIAL
				vx[i] = vy[i] = vz[i] = 0
			} else {
				this.flags[i] = 0
				vx[i] = dx * power
				vy[i] = dy * power
				vz[i] = dz * power
			}

			const k = i * 5
			const b = i * 8
			const { sizeKeys, spinKeys, velocityKeys, dragKeys } = this
			if (sizeKeys) {
				between[b] = this.factor(sizeKeys, 0)
				this.size[i] = between[b]
				between[b + 1] = sizeKeys.length > 3 ? this.factor(sizeKeys, 1) : between[b]
				keyAt[k + 1] = 0
			} else this.size[i] = this.range(this.minSize, this.maxSize)
			this.sx[i] = this.range(this.minScaleX, this.maxScaleX)
			this.sy[i] = this.range(this.minScaleY, this.maxScaleY)

			if (spinKeys) {
				between[b + 2] = this.factor(spinKeys, 0)
				this.spin[i] = between[b + 2]
				between[b + 3] = spinKeys.length > 3 ? this.factor(spinKeys, 1) : between[b + 2]
				keyAt[k + 2] = 0
			} else this.spin[i] = this.range(this.minSpin, this.maxSpin)
			this.angle[i] = this.range(this.minAngle, this.maxAngle)

			if (velocityKeys) {
				between[b + 4] = this.factor(velocityKeys, 0)
				between[b + 5] = velocityKeys.length > 3 ? this.factor(velocityKeys, 1) : between[b + 4]
				keyAt[k + 3] = 0
			}

			const c = i * 4
			this.colourOf(0, this.colour, c)
			for (let j = 0; j < 4; j++) this.colourFrom[c + j] = this.colour[c + j]
			if (this.colourTimes.length > 1) this.colourOf(1, this.colourTo, c)
			else for (let j = 0; j < 4; j++) this.colourTo[c + j] = this.colour[c + j]
			keyAt[k] = 0

			if (dragKeys) {
				between[b + 6] = this.factor(dragKeys, 0)
				between[b + 7] = dragKeys.length > 3 ? this.factor(dragKeys, 1) : between[b + 6]
				keyAt[k + 4] = 0
			}

			if (this.nx !== 0 || this.ny !== 0 || this.nz !== 0) {
				// six randoms, as Babylon draws: three points of the noise's texture, a wave over time each
				const r0 = this.random()
				const r1 = this.random()
				const r2 = this.random()
				const r3 = this.random()
				const r4 = this.random()
				const r5 = this.random()
				const w = i * 6
				const { waves, noiseOctaves, noisePersistence } = this
				let wave = noiseWave(r0, r1, noiseOctaves, noisePersistence)
				waves[w] = wave[0]
				waves[w + 1] = wave[1]
				wave = noiseWave(r2, r3, noiseOctaves, noisePersistence)
				waves[w + 2] = wave[0]
				waves[w + 3] = wave[1]
				wave = noiseWave(r4, r5, noiseOctaves, noisePersistence)
				waves[w + 4] = wave[0]
				waves[w + 5] = wave[1]
			}
			this.cell[i] = 0
			this.cellOffset[i] = Number.NaN
			if (this.riding) for (let j = 0; j < this.rides; j++) this.riding[i * this.rides + j] = 0
		}
	}

	/**
	 * Lays what is alive into a stream's records from record `at` on, `most` of them at most; says how many. A
	 * record: where (in the world), how wide and tall, its angle, its colour, the way it faces, and a word: the
	 * layer of its picture in the low ten bits, how it faces in the next two, bit 12 where it is added, bit 13 where it is eaten away,
	 * and in the eight after those how much nearer to the eye it is tested, in sixteenths of a cell
	 */
	write(floats: Float32Array, words: Uint32Array, at: number, most: number): number {
		const count = Math.min(this.count, most)
		const { px, py, pz, vx, vy, vz, ix, iy, iz, size, sx, sy, angle, colour, cell, flags, level, dim, layer, facing } = this
		const ox = this.local ? this.ex : 0
		const oy = this.local ? this.ey : 0
		const oz = this.local ? this.ez : 0
		const front = Math.min(255, Math.max(0, Math.round(this.front * 16)))
		const word = (facing << 10) | (this.blend === BLEND.add ? 4096 : 0) | (this.erode ? 8192 : 0) | (front << 14)
		const sheet = this.frames > 0
		const rgb = level * dim
		let o = at * PARTICLE_FLOATS
		for (let i = 0; i < count; i++, o += PARTICLE_FLOATS) {
			floats[o] = px[i] + ox
			floats[o + 1] = py[i] + oy
			floats[o + 2] = pz[i] + oz
			floats[o + 3] = size[i] * sx[i]
			floats[o + 4] = size[i] * sy[i]
			floats[o + 5] = angle[i]
			const c = i * 4
			floats[o + 6] = colour[c] * rgb
			floats[o + 7] = colour[c + 1] * rgb
			floats[o + 8] = colour[c + 2] * rgb
			floats[o + 9] = colour[c + 3] * dim
			if (facing >= FACING.stretched) {
				// (one lying flat that was let go at no speed faces the way it would have gone; straight up or down is
				// turned a hair aside, as Babylon turns it, to have a side to lie along)
				const initial = facing === FACING.flat && flags[i] & INITIAL
				let fx = initial ? ix[i] : vx[i]
				const fy = initial ? iy[i] : vy[i]
				const fz = initial ? iz[i] : vz[i]
				if (facing === FACING.flat && fx === 0 && fz === 0) fx = 0.001
				floats[o + 10] = fx
				floats[o + 11] = fy
				floats[o + 12] = fz
			}
			words[o + 13] = word | (sheet ? layer + cell[i] : layer)
		}
		return count
	}
}
