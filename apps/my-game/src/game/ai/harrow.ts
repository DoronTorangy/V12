import type { Vec2 } from '@v12-engine/engine'
import { type AiModule, type Brain, defineModule } from '@v12-engine/engine/ai'

/*
 * Clan Harrow as a computer plays it when nobody else does (T42): the kraal's guards keep to it and fight what comes at
 * it; the herders and the cattle drift over the grass they graze. A unit another player has under his hand and has
 * ordered (`allied.ts`, which tells the computer `commanded` `{ unit }`) is his until the day is over: the brain leaves
 * it be
 */

/** The units a player other than the brain's has ordered: told it, never taken, so a save keeps them */
const commanded = (ai: Brain) => new Set(ai.told('commanded').map((told) => (told.data as { unit: number }).unit))

/** A region's middle and size, as the brain's view has it */
function placeOf(ai: Brain, region: string): { at: Vec2; radius: number } | undefined {
	const shape = ai.view.region(region)?.shape as { x: number; z: number; radius?: number; width?: number; depth?: number } | undefined
	if (!shape) return undefined
	return { at: { x: shape.x, z: shape.z }, radius: shape.radius ?? Math.max(shape.width ?? 0, shape.depth ?? 0) / 2 }
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * The guards of a place (a region): the units of the types given stay within it and its `reach`; what of a rival's
 * they see within the reach, they go for; once it is gone, back
 */
export function homeGuard(options: { region: string; types: readonly string[]; reach?: number }, id = 'warden.homeGuard') {
	const types = new Set(options.types)
	return defineModule({ id, make: (ai: Brain): AiModule => {
		/** What each guard was sent to last, by id: `home`, or the id of what it went for */
		let going: Record<number, string> = {}
		return {
			id,
			version: 1,
			phase: 'decide',
			everyThinks: 2,
			think: () => {
				const home = placeOf(ai, options.region)
				if (!home) return
				const reach = home.radius + (options.reach ?? 8)
				const taken = commanded(ai)
				const foe = ai.view.enemies.units().alive().near(home.at, reach).nearest(home.at)
				for (const guard of ai.view.mine.units().alive().items) {
					if (!types.has(guard.type) || taken.has(guard.id)) continue
					if (foe) {
						if (going[guard.id] === String(foe.id)) continue
						going[guard.id] = String(foe.id)
						ai.send({ type: 'order', entities: [guard.id], order: { type: 'attack', target: foe.id } })
					} else if (distance(guard, home.at) > home.radius + 2 && going[guard.id] !== 'home') {
						going[guard.id] = 'home'
						ai.send({ type: 'order', entities: [guard.id], order: { type: 'move', point: home.at } })
					} else if (going[guard.id] !== 'home') going[guard.id] = 'home'
				}
			},
			save: () => ({ going }),
			restore: (data) => {
				going = { ...((data as { going?: Record<number, string> } | undefined)?.going ?? {}) }
			},
			inspect: () => ({ going })
		}
	} })
}

/**
 * Herders and cattle at their grazing: now and then each idle one of the types given within a region walks a few steps
 * to another spot of it, as cattle do. Where it goes is worked out from its id and the tick: the same in every game
 */
export function drift(options: { region: string; types: readonly string[]; every?: number; step?: number }, id = 'warden.drift') {
	const types = new Set(options.types)
	return defineModule({ id, make: (ai: Brain): AiModule => ({
		id,
		phase: 'decide',
		everyThinks: options.every ?? 4,
		think: () => {
			const taken = commanded(ai)
			const step = options.step ?? 4
			for (const beast of ai.view.mine.units().alive().items) {
				if (!types.has(beast.type) || taken.has(beast.id) || !ai.view.inRegion(options.region, beast)) continue
				// one in three of them at a time, by turns
				if ((beast.id + Math.floor(ai.tick / 30)) % 3 !== 0 || ai.sentTo(beast.id)) continue
				const turn = ((beast.id * 2654435761 + ai.tick) % 360) * (Math.PI / 180)
				const to = { x: beast.x + Math.cos(turn) * step, z: beast.z + Math.sin(turn) * step }
				if (!ai.view.inRegion(options.region, to)) continue
				ai.send({ type: 'order', entities: [beast.id], order: { type: 'move', point: to } })
			}
		}
	}) })
}
