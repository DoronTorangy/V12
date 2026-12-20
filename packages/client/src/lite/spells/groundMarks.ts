/**
 * The marks on the ground for what happens, as the game's view says them (`GameView.fx.marks`), on the renderer of
 * our own: the client's `GroundMarks.sync` (`client/render/marks.ts`) and `Spells`' reveals (`client/RevealFx.ts`)
 * as a renderer of the lite kit.
 *
 * - **An impact** (a shot that hit an area): two rings on the ground in its colour, the dust thrown up and the
 *   ground it covered; none where the view says `false`; the game's own drawing where it gives one (handed the lite
 *   kit in the place of the client's).
 * - **A hero up a level**: a ring closing in on it, the same way.
 * - **Areas someone sees for a while** (`state.reveals`): the client's sparks rising over each and the ring at its
 *   edge breathing as its time runs out (`REVEAL_FX`, its ring the effects' glow ring: `revealEdge`), seen over the
 *   fog of war; the game's own drawing where it gives one; none where `false`.
 */
import type { RevealState } from '@v12-engine/engine'
import type { FxDef, FxHandle } from '#client/client/fx/types'
import type { StateChanges } from '#client/client/GameState'
import type { MarksLook } from '#client/client/view'
import { revealEdge } from '../fx/marks'
import type { LiteFeatureRenderer, LiteRendererFactory, LiteRenderKit } from '../kit/kit'

type Rgb = [number, number, number]

const LEVEL_UP_COLOR: Rgb = [1, 0.85, 0.3]
const IMPACT_COLOR: Rgb = [1, 0.55, 0.15]
/** The player's own reveal, and someone else's (the client's) */
const OURS: Rgb = [0.55, 0.85, 1]
const THEIRS: Rgb = [1, 0.55, 0.3]

/** An area seen for a while (the client's `REVEAL_FX`): sparks rising over it, a ring at its edge */
export const LITE_REVEAL_FX: FxDef = {
	about: 'An area seen for a while: sparks rising over it, a ring at its edge',
	tags: ['magic', 'vision'],
	params: { radius: 3, color: OURS, left: 10 },
	parts: [
		{
			offset: [0, 0.2, 0],
			particles: {
				shape: (p) => ({ type: 'cylinder', radius: p.radius as number, height: 0.2 }),
				direction: [
					[-0.1, 1, -0.1],
					[0.1, 1, 0.1]
				],
				rate: (p) => (p.radius as number) * (p.radius as number) * 3,
				capacity: 600,
				lifetime: [0.8, 1.8],
				speed: [0.6, 1.6],
				gravity: 0.4,
				size: [[0, 0.12, 0.35]],
				color: (p) => {
					const [r, g, b] = p.color as Rgb
					return [
						[0, [r, g, b, 1], [1, 1, 1, 0.9]],
						[1, [r, g, b, 0]]
					]
				},
				alpha: 1,
				texture: 'dot'
			}
		},
		{ make: revealEdge! }
	]
}

export interface GroundMarksHost {
	/** The game's marks (`GameView.fx.marks`): the client's where left out */
	marks?: MarksLook
}

export class LiteGroundMarks implements LiteFeatureRenderer {
	private readonly shown = new Map<number, { effect: FxHandle; left: number; told: { left: number } }>()
	private readonly seen = new Set<number>()

	constructor(
		private readonly kit: LiteRenderKit,
		private readonly host: GroundMarksHost
	) {}

	sync(changes: StateChanges): void {
		const { kit } = this
		const { impact, levelUp } = this.host.marks ?? {}
		for (const event of changes.events) {
			// each as the game's view says: the client's rings in its colour, the game's own, or nothing
			if (event.type === 'impact' && impact !== false) {
				if (typeof impact === 'function') impact(event, kit as never)
				else {
					// dust thrown up, and the ground it covered
					kit.ring(event.x, event.z, impact ?? IMPACT_COLOR, 0.4, event.radius * 2)
					kit.ring(event.x, event.z, impact ?? IMPACT_COLOR, 0.2, event.radius)
				}
			} else if (event.type === 'levelUp' && levelUp !== false) {
				const entity = kit.state.get(event.id)
				if (!entity) continue
				if (typeof levelUp === 'function') levelUp(entity, kit as never)
				else kit.ring(entity.pos.x, entity.pos.z, levelUp ?? LEVEL_UP_COLOR, 0.5, 4)
			}
		}
	}

	frame(_alpha: number, dt: number): void {
		// areas someone sees for a while: the client's sparks, the game's own, or nothing
		const reveal = this.host.marks?.reveal
		const reveals = this.kit.state.reveals
		if (typeof reveal === 'function') reveal(reveals, dt, this.kit as never)
		else this.reveals(reveal === false ? [] : reveals, dt)
	}

	/** The client's `RevealFx.update`: each area an effect, its seconds told as they go, let finish once it is gone */
	private reveals(reveals: readonly RevealState[], dt: number): void {
		const { seen, shown, kit } = this
		if (!kit.fx || (reveals.length === 0 && shown.size === 0)) return
		seen.clear()
		for (const reveal of reveals) {
			seen.add(reveal.id)
			const one = shown.get(reveal.id)
			if (one) {
				one.left = reveal.left
				continue
			}
			const effect = kit.fx.play(LITE_REVEAL_FX, {
				at: { x: reveal.x, y: kit.terrain.heightAt(reveal.x, reveal.z), z: reveal.z },
				params: { radius: reveal.radius, color: reveal.ours ? OURS : THEIRS, left: reveal.left },
				overFog: true
			})
			shown.set(reveal.id, { effect, left: reveal.left, told: { left: reveal.left } })
		}
		for (const [id, one] of shown) {
			if (!seen.has(id)) {
				// what is in the air finishes rising
				one.effect.stop({ mode: 'finish' })
				shown.delete(id)
				continue
			}
			one.left -= dt
			// (one object for each, told again: nothing made a frame)
			one.told.left = one.left
			one.effect.set(one.told)
		}
	}

	dispose(): void {
		for (const one of this.shown.values()) one.effect.stop({ mode: 'at-once' })
		this.shown.clear()
	}
}

/** The marks on the ground as a renderer of the kit's (`LiteFeatures` runs it with the game's own) */
export const liteGroundMarks =
	(host: GroundMarksHost): LiteRendererFactory =>
	(kit) =>
		new LiteGroundMarks(kit, host)
