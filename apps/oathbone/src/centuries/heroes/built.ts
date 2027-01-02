/** Heroes whose abilities cost nothing, and whom a fight makes stronger: blows given and taken build it up, and with enough of it the next ability spends it */
import { type BuffDef, changePool, defineComponent, defineHook, heroState, poolOf } from '@v12-engine/engine'
import { BUILT } from '../resources'
import type { HeroPart } from './part'

/** The ability that was cast with enough of it, and until when what it does is harder for that */
const kindled = defineComponent<{ ability: string; until: number }>({ id: 'rc.kindled' })
/** Long enough for all that an ability leaves behind it */
const LASTS = 4.5

interface Built {
	hero: string
	pool: string
	/** What they carry while the next ability is the harder one */
	buff: Pick<BuffDef, 'id' | 'name'>
	/** The abilities that hurt, and so can spend it */
	spend: readonly string[]
}

export function builds({ hero, pool, buff, spend }: Built): Required<Pick<HeroPart, 'hooks' | 'components' | 'buffs'>> {
	return {
		components: [kindled],
		buffs: [{ ...buff, description: `The next ability that hurts does a quarter more, and spends ${BUILT.spends}`, dispellable: false }],
		hooks: [
			defineHook({
				hook: 'afterDamage',
				id: `rc.${pool}.builds`,
				run(world, { target, source, attack }) {
					if (!attack || !source) return
					if (source.def.id === hero && target.isUnit) changePool(world, source, pool, BUILT.blow)
					if (target.def.id === hero) changePool(world, target, pool, source.has(heroState) ? BUILT.hurt.hero : BUILT.hurt.other)
				}
			}),
			defineHook({
				hook: 'beforeCast',
				id: `rc.${pool}.spends`,
				// after whoever may call it off
				priority: 10,
				run(world, { caster, ability, cancelled }) {
					if (cancelled || caster.def.id !== hero || !spend.includes(ability.id)) return
					if (poolOf(caster, pool) >= BUILT.spends) {
						changePool(world, caster, pool, -BUILT.spends)
						caster.set(kindled, { ability: ability.id, until: world.time + LASTS })
					} else if (caster.get(kindled)?.ability === ability.id) caster.remove(kindled)
				}
			}),
			defineHook({
				hook: 'beforeDamage',
				id: `rc.${pool}.harder`,
				run(world, event) {
					const { source, ability } = event
					if (!ability || source?.def.id !== hero) return
					const now = source.get(kindled)
					if (now?.ability === ability && world.time < now.until) event.amount *= BUILT.harder
				}
			})
		]
	}
}
