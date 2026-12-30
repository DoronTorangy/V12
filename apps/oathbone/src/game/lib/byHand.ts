/**
 * What the player's own heroes have learnt, they cast when told to and not by themselves: nobody wants the great one spent on two crabs.
 * It only starts so. Whoever would rather have it cast by itself switches it on (the right mouse button on its button), and it stays on.
 * Everyone else's heroes, an ally's too, see to their spells themselves. Nothing to call: it is in the rules
 */
import { defineComponent, type GamePack } from '@v12-engine/engine'
import { PLAYER } from '../../ids'

/** What was switched off already, by ability */
const seenTo = defineComponent<string[] | undefined>({ id: 'oathbone.byHand', default: () => undefined })

export const byHandPack: GamePack = {
	id: 'oathbone.byHand',
	components: [seenTo],
	systems: [
		{
			name: 'oathbone.byHand',
			phase: 'resolve',
			every: 1,
			over: (entity) => !!entity.def.hero && entity.owner === PLAYER,
			each(_world, hero) {
				const known = hero.get(seenTo) ?? []
				const fresh = hero.abilities.filter(({ id, level }) => level > 0 && !known.includes(id))
				if (!fresh.length) return
				for (const state of fresh) state.autocast = false
				hero.set(seenTo, [...known, ...fresh.map(({ id }) => id)])
			}
		}
	]
}
