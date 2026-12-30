/**
 * A sea's swell: a few trains of waves that run through each other, long ones with the wind and shorter ones more and
 * more across it, each in groups (a few high ones, then a lull). A crest is drawn together and a trough drawn out, as
 * real waves are. The same numbers go to a shader (`swellFloats`, `SWELL_WGSL`) and are worked out here for whatever
 * floats on it (`Swell.at`)
 */

/** How a sea's swell is, in cells @beta */
export interface SeaSwell {
	/** From the troughs to the crests of its high waves: 0 is flat. 0.4 when left out */
	height?: number
	/** From one crest to the next of its longest waves. 14 when left out */
	length?: number
	/** How sharp its crests are, 0 (round) to 1. 0.7 when left out */
	sharp?: number
	/** Which way it runs, in degrees as the wind's (`MapWind.around`): with the wind when left out */
	around?: number
	/** How far across that its shorter waves run, in degrees. 38 when left out */
	spread?: number
	/** How fast it runs: 1 as water does where a cell is a metre */
	speed?: number
}

/** The swell where a look names none of its numbers @beta */
export const SEA_SWELL: Readonly<Required<Omit<SeaSwell, 'around'>>> = Object.freeze({ height: 0.4, length: 14, sharp: 0.7, spread: 38, speed: 1 })

/** How many trains of waves there are @internal */
export const SWELL_TRAINS = 7
/** The floats of the swell in a block of uniforms: two vectors a train @internal */
export const SWELL_FLOATS = SWELL_TRAINS * 8

const TURN = Math.PI * 2
/** Each train's length as a share of the one before (no two in step), and which side of the wind it runs */
const SHORTER = 0.715
const SIDES = [0.12, -0.35, 0.55, -0.72, 0.95, -0.9, 0.4]

interface Train {
	/** Which way it runs, and how many radians of it a cell */
	x: number
	z: number
	k: number
	/** Half its height, how far a crest pulls the water in, radians a second */
	high: number
	pull: number
	pace: number
	/** How far it has come, and its groups, in radians */
	phase: number
	group: number
}

/** Where the water is that lies at a place when it is still: moved aside by x and z, and lifted by y @beta */
export interface SwellPoint {
	/** Where it is across the map, in cells */
	x: number
	/** How high the water stands there, over its level when still */
	y: number
	/** Where it is down the map, in cells */
	z: number
}

/** A swell as it runs: moved on by `frame`, read by a shader (`write`) and by what floats (`at`) @beta */
export class Swell {
	private readonly trains: Train[] = SIDES.map((_, i) => ({ x: 1, z: 0, k: 1, high: 0, pull: 0, pace: 1, phase: i * 1.7, group: i * 2.3 }))

	/** How it is from now on. What runs goes on from where it is */
	set(look: SeaSwell, windAround = 0): void {
		const { height, length, sharp, spread, speed } = { ...SEA_SWELL, ...look }
		const middle = ((look.around ?? windAround) * Math.PI) / 180
		// the longest are the highest; one wave in three stands as high as asked, now and then one half as high again
		const shares = this.trains.map((_, i) => SHORTER ** (i * 1.05))
		const whole = Math.hypot(...shares)
		this.trains.forEach((train, i) => {
			const k = TURN / (Math.max(length, 1) * SHORTER ** i)
			const way = middle + SIDES[i] * ((spread * Math.PI) / 180) * (0.4 + (0.6 * i) / (SWELL_TRAINS - 1)) * 1.6
			const high = (height * 0.53 * shares[i]) / whole
			// (as the wind blows: 0 toward -z, 90 toward +x)
			Object.assign(train, { x: Math.sin(way), z: -Math.cos(way), k, high, pace: Math.sqrt(9.8 * k) * speed })
			// (all their pulls together never fold the surface over itself)
			train.pull = Math.min((Math.min(sharp, 1) * 0.95) / (k * SWELL_TRAINS), high * 2.4)
		})
	}

	/** Runs on for `dt` seconds */
	frame(dt: number): void {
		for (const train of this.trains) {
			train.phase = (train.phase + train.pace * dt) % TURN
			// (a group goes half as fast as the waves in it; its waves are 7 long)
			train.group = (train.group + (train.pace * dt) / 14) % TURN
		}
	}

	/** Into a block of uniforms, `SWELL_FLOATS` from `at` on, as the shader reads them */
	write(data: Float32Array, at: number): void {
		this.trains.forEach(({ x, z, k, high, pull, phase, group }, i) =>
			data.set([x * k, z * k, high, phase, x * pull, z * pull, pull * k, group], at + i * 8)
		)
	}

	/** Where the water of a place is now, `share` of the swell there (it dies towards a shore) */
	at(x: number, z: number, share = 1): SwellPoint {
		const out = { x: 0, y: 0, z: 0 }
		for (const { x: wayX, z: wayZ, k, high, pull, phase, group } of this.trains) {
			const along = (x * wayX + z * wayZ) * k
			const across = (z * wayX - x * wayZ) * k
			const much = (0.6 + 0.4 * Math.sin(along / 7 + across / 5 - group)) * share
			out.y += high * much * Math.cos(along - phase)
			out.x -= wayX * pull * much * Math.sin(along - phase)
			out.z -= wayZ * pull * much * Math.sin(along - phase)
		}
		return out
	}

	/** How high the water stands over its level at a place of the map: what a boat there rides at */
	heightAt(x: number, z: number, share = 1): number {
		// (the water there now lies elsewhere when it is still: looked for, each guess nearer)
		let [fromX, fromZ] = [x, z]
		for (let guess = 0; guess < 3; guess++) {
			const moved = this.at(fromX, fromZ, share)
			;[fromX, fromZ] = [x - moved.x, z - moved.z]
		}
		return this.at(fromX, fromZ, share).y
	}
}

/**
 * WGSL: `swellAt(at, share, trains)`, the swell at a place as it lies still, from an `array<vec4f, SWELL_TRAINS * 2>` in
 * a block of uniforms (named by the function's caller). `moved`: how far aside and up the water is. `slope`: how steep it
 * is there along x and z. `press`: how much a crest is drawn together, near 1 where it is about to break
 *
 * @internal
 */
export const swellWgsl = (trains: string): string => /* wgsl */ `
struct SwellHere { moved: vec3f, slope: vec2f, press: f32 }
fn swellAt(at: vec2f, share: f32) -> SwellHere {
	var here = SwellHere(vec3f(0.0), vec2f(0.0), 0.0);
	for (var i = 0; i < ${SWELL_TRAINS}; i++) {
		let a = ${trains}[i * 2];
		let b = ${trains}[i * 2 + 1];
		let along = dot(at, a.xy);
		let across = at.y * a.x - at.x * a.y;
		let much = (0.6 + 0.4 * sin(along / 7.0 + across / 5.0 - b.w)) * share;
		let c = cos(along - a.w) * much;
		let s = sin(along - a.w) * much;
		here.moved += vec3f(-b.x * s, a.z * c, -b.y * s);
		here.slope -= a.xy * a.z * s;
		here.press += b.z * c;
	}
	here.slope /= max(1.0 - here.press, 0.25);
	return here;
}
`
