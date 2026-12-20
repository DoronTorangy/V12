/**
 * A shot drawn one's own way, the thrower's `shot.draw`, handed the renderer's kit (`ShotContext.kit`, a
 * `LiteRenderKit`). It makes the glaive (a hub
 * and three blades: one shape of the kit's, copied for every glaive in the air), is told where it is every frame
 * (`move`) and spins it, and as it lands (`dispose`) throws sparks there and lets its ribbon fade before it goes. The
 * ribbon is a trail of thin glowing bands from each place of a blade's tip to the next, each fading as it ages
 */
import type { ShotContext, ShotDrawing, UnitLook } from '@v12-engine/client'
import { box, cylinder, type KitCopy, type KitRgb, type LiteRenderKit, merged } from '@v12-engine/client/lite'
import { type ExampleLook, select } from '../../shell/look'
import { character, person } from '../common/looks'
import { aim } from '../fx/stage'
import { GLAIVE_AT } from './glaive'

/** The blades' glow, as the card sets it */
const glow: [number, number, number] = [0.3, 1, 0.75]
const hex = (rgb: KitRgb) => `#${rgb.map((each) => Math.round(each * 255).toString(16).padStart(2, '0')).join('')}`

/** How many points the ribbon keeps, and how long one lasts */
const RIBBON = 80
const RIBBON_SECONDS = 0.6

/** A hub and three blades round it, lying flat: `./glaive.look.ts`'s meshes as one shape */
const glaiveShape = () =>
	merged([
		{ shape: cylinder({ height: 0.08, diameter: 0.25, tessellation: 12 }), x: 0, y: 0, z: 0 },
		...[0, 1, 2].map((i) => {
			const turn = (i / 3) * Math.PI * 2
			return { shape: box({ width: 0.7, height: 0.04, depth: 0.12 }), x: Math.cos(-turn) * 0.32, y: 0, z: Math.sin(-turn) * 0.32, yaw: turn + 0.5 }
		})
	])

/** One glaive on its way */
function drawGlaive(context: ShotContext): ShotDrawing {
	const kit = context.kit as unknown as LiteRenderKit
	const { from } = context
	const colour = [...glow] as KitRgb
	// steel, dark and shining with the glow
	const body = kit.draw.shape('customFx.glaive', glaiveShape).add({ ...from, scale: 1 }, { colour: [0.2, 0.22, 0.25], glow: colour })
	const bands = kit.draw.shape('customFx.glaiveRibbon', () => box({ width: 0.12, height: 0.01, depth: 1 }), { unlit: true, seenThrough: true })
	const ribbon: { copy: KitCopy; age: number }[] = []
	const at = { ...from }
	let spin = 0
	let gone = false
	let lastTip: { x: number; y: number; z: number } | undefined
	const stepRibbon = (dt: number) => {
		for (let i = ribbon.length - 1; i >= 0; i--) {
			const point = ribbon[i]!
			point.age += dt
			if (point.age >= RIBBON_SECONDS) {
				point.copy.remove()
				ribbon.splice(i, 1)
			} else point.copy.paint({ colour, alpha: (1 - point.age / RIBBON_SECONDS) * 0.55 })
		}
	}
	return {
		move(now, heading) {
			Object.assign(at, now)
			// tipped a little, spinning fast
			spin += 0.45
			body.set({ x: now.x, y: now.y, z: now.z, yaw: heading.yaw + spin, pitch: 0.25 })
			// the tip of a blade, sweeping as it spins: a plate of the ribbon left there
			const tipYaw = heading.yaw + spin
			const tip = { x: now.x + Math.sin(tipYaw + Math.PI / 2) * 0.62, y: now.y, z: now.z + Math.cos(tipYaw + Math.PI / 2) * 0.62 }
			if (lastTip) {
				// a band from where the tip was to where it is
				const [dx, dy, dz] = [tip.x - lastTip.x, tip.y - lastTip.y, tip.z - lastTip.z]
				const flat = Math.hypot(dx, dz)
				const place = {
					x: (tip.x + lastTip.x) / 2,
					y: (tip.y + lastTip.y) / 2,
					z: (tip.z + lastTip.z) / 2,
					yaw: Math.atan2(dx, dz),
					pitch: -Math.atan2(dy, flat),
					scale: [1, 1, Math.hypot(flat, dy)] as const
				}
				if (ribbon.length >= RIBBON) ribbon.shift()?.copy.remove()
				ribbon.push({ copy: bands.add(place, { colour, alpha: 0.55 }), age: 0 })
			}
			lastTip = tip
			stepRibbon(1 / 60)
		},
		dispose() {
			if (gone) return
			gone = true
			kit.fx?.play('spark-burst', { at: { ...at }, params: { count: 20, color: hex(colour), size: 0.7 } })
			body.remove()
			// the ribbon fades where it was, then goes
			const fade = kit.timers.every(0, () => {
				stepRibbon(1 / 60)
				if (!ribbon.length) kit.timers.cancel(fade)
			})
		}
	}
}

/** The thrower: the rogue, a glaive drawn the game's own way */
export const glaiverLook: UnitLook = {
	height: 1.8,
	model: character('rogue_hooded', 0.72, { animations: { attack: 'Ranged_1H_Shoot' } }),
	shot: { draw: drawGlaive },
	shapes: person(1.8, [0.2, 0.5, 0.4])
}

const COLORS: Record<string, [number, number, number]> = { Jade: [0.3, 1, 0.75], Ember: [1, 0.5, 0.15], Frost: [0.5, 0.8, 1], Blood: [1, 0.15, 0.2] }

export const glaiveLook: ExampleLook = {
	controls: [
		select(
			'Glow',
			Object.keys(COLORS),
			'Jade',
			(_client, name) => glow.splice(0, 3, ...(COLORS[name] ?? COLORS.Jade!)),
			'The colour the blades and the ribbon behind them glow, on every glaive in the air'
		)
	],
	ready: (client) => {
		glow.splice(0, 3, ...COLORS.Jade!)
		aim(client, GLAIVE_AT, 15, 0.6)
	}
}
