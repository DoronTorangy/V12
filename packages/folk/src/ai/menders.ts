/** Nothing mends the Coldforge but their own workers: whoever is hurt and stands at home is seen to by the workers nearest, who go back to work after */
import { exactMath } from '@v12-engine/engine'
import { type AiModuleDef, type Brain, defineModule } from '@v12-engine/engine/ai'
import { fullHealth } from './steward'

const SPELL = 'rekiln'
/** How near a worker one has to stand, and how many workers see to them at once */
const NEAR = 24
const HANDS = 4
/** What has to be missing for a cast to be worth its while */
const WORTH = 80

export const menders = (): AiModuleDef =>
	defineModule({
		id: 'folk.menders',
		make: (ai: Brain) => ({
			id: 'folk.menders',
			phase: 'act',
			after: ['squads', 'micro'],
			think() {
				const { mine } = ai.view
				const cost = Number(ai.registry.ability(SPELL).manaCost)
				const hurt = mine
					.units()
					.filter((one) => !one.own?.hidden && one.health < fullHealth(ai, one) - WORTH)
					.sort((a, b) => a.health / fullHealth(ai, a) - b.health / fullHealth(ai, b))
				if (!hurt.length) return
				const busy = mine.workers().filter((one) => one.own?.order === 'cast').length
				const free = mine
					.workers()
					.filter(
						(one) =>
							one.own?.order !== 'cast' &&
							one.own?.order !== 'build' &&
							!one.own?.hidden &&
							(one.mana ?? 0) >= cost &&
							!!one.own?.abilities?.some(({ id, cooldown }) => id === SPELL && cooldown <= 0)
					)
				for (const one of hurt.slice(0, HANDS - busy)) {
					const away = (worker: { x: number; z: number }) => exactMath.hypot(worker.x - one.x, worker.z - one.z)
					const worker = free.filter((each) => each.id !== one.id && away(each) < NEAR).sort((a, b) => away(a) - away(b))[0]
					if (!worker) continue
					free.splice(free.indexOf(worker), 1)
					ai.send({ type: 'cast', entities: [worker.id], ability: SPELL, target: one.id, point: { x: one.x, z: one.z } })
				}
			}
		})
	})
