/**
 * Out of what burns: whoever stands where an enemy's spell lies, or is about to come down, steps out of it by the shortest way and goes on
 * with the fight from there. It goes by what a player is shown on the ground, and by nothing else. How soon it sees one is how often the
 * computer looks up, so an easy one stands in the fire a good while
 */
import { type AreaState, effectAt, exactMath } from '@v12-engine/engine'
import { type AiModuleDef, type Brain, defineModule } from '@v12-engine/engine/ai'

/** How far past the edge they step, and seconds until one steps aside again */
const CLEAR = 0.9
const AGAIN = 2.5
/** Of no use against what comes down sooner than this */
const TOO_LATE = 0.2

/** How far from its middle an area reaches: what is no circle is taken for one */
const reachOf = (area: AreaState) => Math.max(area.radius, (area.length ?? 0) / 2, area.width ?? 0)

export const dodge = (): AiModuleDef =>
	defineModule({
		id: 'folk.dodge',
		make(ai: Brain) {
			const stepped = new Map<number, number>()
			/** (what mends their own does nobody else harm, and what goes with whoever cast it is not walked away from) */
			const burns = (area: AreaState) =>
				area.follows === undefined && (area.effect === undefined || effectAt(ai.registry.ability(area.ability), area.effect)?.affects !== 'allies')
			return {
				id: 'folk.dodge',
				phase: 'act',
				after: ['squads', 'micro'],
				think() {
					const areas = (ai.snapshot.areas ?? []).filter((area) => !area.ours && area.left > TOO_LATE && burns(area))
					if (!areas.length) return stepped.clear()
					for (const unit of ai.view.mine.units()) {
						// (what flies is over most of it, and a spell half cast is worth more than a scorched foot)
						if (unit.own?.hidden || unit.own?.order === 'cast' || ai.view.def(unit).flying) continue
						if (ai.tick - (stepped.get(unit.id) ?? -Infinity) < AGAIN * ai.session.tickRate) continue
						const area = areas.find((one) => exactMath.hypot(unit.x - one.x, unit.z - one.z) < reachOf(one))
						if (!area) continue
						const [dx, dz] = [unit.x - area.x, unit.z - area.z]
						const away = exactMath.hypot(dx, dz)
						const to = reachOf(area) + CLEAR
						const [x, z] = away > 0.1 ? [dx / away, dz / away] : [1, 0]
						const point = { x: area.x + x * to, z: area.z + z * to }
						stepped.set(unit.id, ai.tick)
						ai.send({ type: 'order', entities: [unit.id], order: { type: 'move', point } })
						if (!ai.view.def(unit).harvester) ai.send({ type: 'attack', entities: [unit.id], point, queue: true })
					}
				}
			}
		}
	})
