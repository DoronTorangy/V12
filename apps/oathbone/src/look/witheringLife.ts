/**
 * What lives and dies about the Withering (`withering.ts` is the land itself): sparks and ash where the front stands, leaves let go by each
 * tree as it is reached, dark birds that go up out of the wood before it, a hare or a deer that runs, grey spores over what is long dead;
 * and what is heard: the ground giving way, then no birds, only the wind, louder the more of the view is dead.
 *
 * It looks at the cells about the view a few times a second and keeps so many effects going there, taken from place to place as the
 * front and the camera move: however large the dead land, it costs the same
 */
import type { FxHandle, GameClientApi, GameFramePhase, SoundLoop } from '@v12-engine/client'
import { byFire, deadOf, fedOf, WITHERING } from '../game/lib/withering'
import { hashOf } from './noise'

const EVERY = 0.3
/** How far about the view it looks, and in what steps, in cells */
const LOOKS = { far: 44, step: 4 }
/** Effects at the front and over the dead land at once, and how far apart they stand */
const FRONT = { most: 9, apart: 9, radius: 5 }
const AIR = { most: 5, apart: 15, radius: 9 }
/** Trees that let go in one look, so that a front that jumps is no storm */
const TREES = 7
/** Birds and beasts go once from each block of so many cells */
const BLOCK = 14
const TREE = /(^|\/)(oak|tree|pine|fir|birch|flat_tree|wind_pine|moth_tree)/
const BARE = /bare_tree|dead|stump|frozen/

class Life {
	private readonly front = new Map<number, FxHandle>()
	private readonly air = new Map<number, FxHandle>()
	/** How dead each tree was when it was last looked at */
	private readonly trees = new Map<number, number>()
	private readonly gone = new Set<number>()
	private readonly wind?: SoundLoop
	private since = EVERY
	private clock = 0
	private cracks = 0
	/** How much of the view is dead: 0 to 1, eased */
	share = 0

	constructor(private readonly client: GameClientApi) {
		this.wind = client.sounds.loop('ambience-dead')
	}

	private at(x: number, z: number): number {
		const { terrain } = this.client.session
		const cells = terrain.cells[WITHERING]
		if (!cells || x < 0 || z < 0 || x >= terrain.width || z >= terrain.depth) return 0
		return cells[Math.floor(z) * terrain.width + Math.floor(x)]
	}

	frame(dt: number): void {
		this.since += dt
		this.clock += dt
		if (this.since < EVERY) return
		const passed = this.since
		this.since = 0
		if (!this.client.session.terrain.cells[WITHERING]) return
		this.look(passed)
	}

	private look(passed: number): void {
		const { camera, sounds } = this.client
		const { x: cx, z: cz } = camera.focus
		const fronts: { x: number; z: number; far: number }[] = []
		const deads: { x: number; z: number; far: number }[] = []
		// (from a fire they run as well; its flames and its ash are the mission's own)
		const fires: { x: number; z: number }[] = []
		let [all, dead] = [0, 0]
		const { far, step } = LOOKS
		// (on a net of the map's own, not of the view's: a place stays the same place as the view goes by)
		const from = { x: Math.round((cx - far) / step) * step, z: Math.round((cz - far) / step) * step }
		for (let z = from.z; z <= cz + far; z += step)
			for (let x = from.x; x <= cx + far; x += step) {
				const away = Math.hypot(x - cx, z - cz)
				if (away > far) continue
				const value = this.at(x, z)
				const much = deadOf(value)
				const near = 1 - away / far
				all += near
				dead += near * much
				if (byFire(value)) {
					if (fedOf(value) > 0.5) fires.push({ x, z })
				} else if (much > 0.12 && much < 0.8 && fedOf(value) > 0.5) fronts.push({ x, z, far: away })
				else if (much >= 0.95) deads.push({ x, z, far: away })
			}
		const share = all ? dead / all : 0
		this.share += (share - this.share) * Math.min(1, passed * 0.8)
		this.wind?.volume(Math.min(1, this.share * 1.4))
		this.keep(this.front, fronts, FRONT, 'wither-front')
		this.keep(this.air, deads, AIR, 'wither-air')
		this.cracks -= passed
		if (fronts.length && this.cracks < 0) {
			const heard = fronts[Math.floor(Math.random() * fronts.length)]
			sounds.play('ground-dies', heard, 0.7)
			this.cracks = 1.6 + Math.random() * 3
		}
		this.leaves(cx, cz)
		this.flee([...fronts, ...fires])
	}

	/** Keeps effects where they are wanted, no two nearer than they reach; what is wanted no more ends softly */
	private keep(kept: Map<number, FxHandle>, spots: { x: number; z: number; far: number }[], how: typeof FRONT, name: string): void {
		const { width } = this.client.session.terrain
		const wanted = new Map<number, { x: number; z: number }>()
		const key = ({ x, z }: { x: number; z: number }) => z * width + x
		// those that are there stay, as long as their place is one
		const there = new Map(spots.map((spot) => [key(spot), spot]))
		for (const id of kept.keys()) if (there.has(id)) wanted.set(id, there.get(id)!)
		spots.sort((a, b) => a.far - b.far)
		for (const spot of spots) {
			if (wanted.size >= how.most) break
			if (![...wanted.values()].some(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < how.apart)) wanted.set(key(spot), spot)
		}
		for (const [id, fx] of kept)
			if (!wanted.has(id)) {
				fx.stop()
				kept.delete(id)
			}
		for (const [id, { x, z }] of wanted) {
			if (kept.has(id)) continue
			const fx = this.client.fx.play(name, { at: { x, z }, params: { radius: how.radius } })
			if (fx) kept.set(id, fx)
		}
	}

	/** Each tree lets go once, as it is reached: one that was dead when it came into view did so long ago */
	private leaves(cx: number, cz: number): void {
		let left = TREES
		for (const doodad of this.client.session.doodads) {
			const { id, x, z, model, scale } = doodad
			if (Math.abs(x - cx) > 40 || Math.abs(z - cz) > 34 || !TREE.test(model) || BARE.test(model)) continue
			const now = deadOf(this.at(x, z))
			const was = this.trees.get(id)
			if (was !== undefined && was < 0.3 && now >= 0.3) {
				if (left-- <= 0) continue
				this.client.fx.play('wither-leaves', { at: { x, z }, params: { radius: 1.7 * scale[0], height: 4.2 * scale[1] } })
			}
			this.trees.set(id, now)
		}
	}

	private flee(fronts: { x: number; z: number }[]): void {
		const { client, gone } = this
		for (const { x, z } of fronts) {
			const block = Math.floor(z / BLOCK) * 1000 + Math.floor(x / BLOCK)
			if (gone.has(block)) continue
			gone.add(block)
			const chance = hashOf(block, 1, 5)
			// away from the dead: down the slope of it
			const dx = deadOf(this.at(x + 8, z)) - deadOf(this.at(x - 8, z))
			const dz = deadOf(this.at(x, z + 8)) - deadOf(this.at(x, z - 8))
			const away = Math.atan2(-dx, -dz)
			if (chance < 0.45) {
				client.fx.play('wither-crows', { at: { x, z }, rotation: away, params: { count: 8 + Math.round(chance * 24) } })
				client.sounds.play('crows-leave', { x, z }, 0.8)
			} else if (chance < 0.8) {
				const spot = { x: x + Math.sin(away) * 5, z: z + Math.cos(away) * 5 }
				client.fx.play(chance < 0.62 ? 'wither-hare' : 'wither-deer', { at: spot, rotation: away + (chance - 0.62) * 2 })
			}
		}
	}
}

const lives = new WeakMap<GameClientApi, Life>()
/** How much of what the camera looks at is dead, 0 to 1: the birds of the land fall silent by it (`soundscape.ts`) */
export const deadInView = (client: GameClientApi): number => lives.get(client)?.share ?? 0

export const witheringPhase = (): GameFramePhase => ({
	name: 'withering-life',
	run({ dt }, client) {
		let life = lives.get(client)
		if (!life) lives.set(client, (life = new Life(client)))
		life.frame(dt)
	}
})
