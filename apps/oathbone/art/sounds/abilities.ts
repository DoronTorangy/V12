/**
 * What every one of the folk can do, for the page to listen by (`listen.py` runs it): printed as JSON, by people, whose it is, what it is called and does
 *
 *   npx tsx --conditions=@v12-engine/source art/sounds/abilities.ts
 */
import { FIGHTERS, FOLK, folkRules, heroAbilities, person, units } from 'folk'

const defs = new Map(folkRules.abilities.map((ability) => [ability.id, ability]))
const heroes = new Set(heroAbilities.map((ability) => ability.id))

const all = FOLK.flatMap((id) => {
	const unit = units.find((one) => one.id === id)
	return (unit?.abilities ?? []).flatMap((ability) => {
		const def = defs.get(ability)
		if (!def) return []
		return {
			race: person(id).race,
			unit: unit!.name,
			hero: FIGHTERS[id].role === 'hero',
			id: ability,
			name: def.name,
			says: def.description,
			casts: def.target === 'passive' ? undefined : (def.castTime ?? 0),
			ultimate: heroes.has(ability) && !!def.tags?.includes('ultimate')
		}
	})
})
console.log(JSON.stringify(all))
