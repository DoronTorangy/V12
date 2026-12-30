/**
 * The end of a game: their base is razed, they are not beaten, and nobody knows where the last of it stands. The quickest few go out one by
 * one to look the map over, each to the nearest ground nobody has seen of late, until a building of theirs is found: then the army goes
 * there (`general.ts`), and they go home
 */
import { type EntityState, exactMath, type Vec2 } from '@v12-engine/engine'
import { type AiModuleDef, type Brain, defineModule } from '@v12-engine/engine/ai'
import { GENERAL, HOST } from './general'

/** How many go, and how many stay together with the army whatever happens */
const SEEKERS = 5
const STAY = 6
/** Cells between two places looked at: about what one sees from there. Seconds a look is good for */
const STEP = 20
const FRESH = 150
/** How near a camp that is still there makes a place dangerous for one alone, and how much farther it then counts */
const CAMP = 14
const LAST = 80

const far = (a: Vec2, b: Vec2) => exactMath.hypot(a.x - b.x, a.z - b.z)
const nameOf = (i: number) => `seeker.${i}`

export const search = (): AiModuleDef =>
	defineModule({
		id: 'folk.search',
		make(ai: Brain) {
			/** Where one was sent, and when: ground nobody can get to is not tried over and over */
			let sent: { at: Vec2; tick: number }[] = []

			/** The ground nobody has seen of late, on a grid over the map */
			function unseen(): Vec2[] {
				const { width, depth } = ai.session.terrain
				const places: Vec2[] = []
				for (let x = STEP / 2; x < width; x += STEP)
					for (let z = STEP / 2; z < depth; z += STEP) {
						const at = { x, z }
						if (ai.knowledge.map.sinceLooked(at) > FRESH && !sent.some((one) => far(one.at, at) < 1)) places.push(at)
					}
				return places
			}

			/** Who of the army can be spared, the quickest last */
			function spare(): EntityState[] {
				const speed = (unit: EntityState) => ai.view.strength.statsOf(unit).moveSpeed
				const units = [...(ai.squads.named(HOST)?.units() ?? [])]
					.filter((unit) => !ai.view.hasRole(unit, 'hero') && !ai.view.hasRole(unit, 'siege'))
					.sort((a, b) => speed(a) - speed(b) || a.id - b.id)
				return units.slice(STAY)
			}

			return {
				id: 'folk.search',
				phase: 'decide',
				after: [GENERAL.id],
				before: ['squads', 'micro'],
				think() {
					const seekers = Array.from({ length: SEEKERS }, (_, i) => ai.squads.named(nameOf(i)))
					const lost = ai.module(GENERAL)!.memory.strikes > 0 && ai.knowledge.enemy.bases().every((base) => base.gone)
					if (!lost) return seekers.forEach((one) => one?.disband('they are found'))
					sent = sent.filter((one) => ai.tick - one.tick < FRESH * ai.session.tickRate)
					const [places, others] = [unseen(), spare()]
					const camps = ai.view.camps().filter((camp) => !camp.cleared)
					seekers.forEach((one, i) => {
						if ((one && !one.idle) || !places.length) return
						const unit = one?.units().first() ?? others.pop()
						if (!unit) return
						const worth = (at: Vec2) => far(at, unit) + (camps.some((camp) => far(at, camp) < CAMP) ? LAST : 0)
						const at = places.reduce((best, each) => (worth(each) < worth(best) ? each : best))
						places.splice(places.indexOf(at), 1)
						sent.push({ at, tick: ai.tick })
						const squad = one ?? ai.squads.make(nameOf(i), [unit], { retreatAt: false })
						squad.scout([at])
					})
				}
			}
		}
	})
