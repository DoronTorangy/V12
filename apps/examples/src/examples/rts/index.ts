/**
 * The RTS examples on the rules' side: their list entries, maps and starts, and what they add to the game
 * (`ExampleCategory`): a small classic roster (`./data.ts`), gold and lumber, the heroes pack for heroes, camps and
 * shops, and what carries others (`./carry.ts`). Each example is a file of its own here
 */
import { type Game, HEROES, heroesPack } from '@v12-engine/engine'
import type { ExampleCategory } from '../define'
import { ai, attackNow, resetAi } from './ai'
import { airlift, resetAirlift } from './airlift'
import { backToWork, research, toWork, train } from './base'
import { build, building, resetBuild } from './build'
import { carry, carryUnits, route } from './carry'
import { attackCamp, creeps, pullBack, resetCreeps } from './creeps'
import { rtsAbilities, rtsBuffs, rtsItems, rtsUnits, rtsUpgrades } from './data'
import { ferry, resetFerry } from './ferry'
import { garrison, gnollsCome, resetGarrison } from './garrison'
import { harvest } from './harvest'
import { giveXp, hero, hunt, learnSpell, resetHero } from './hero'
import { buy, resetShop, shopExample } from './shop'
import { tech, toKeep } from './tech'
import { rally, resetTrain, smithy, training } from './train'

/**
 * What the game has of gold, lumber and the heroes pack is everyone's: another category may have given them already.
 * Each is added only where it is not there yet, so that two never collide
 */
function shared(game: Game<any>): void {
	const rules = game.toRules()
	for (const resource of [
		{ id: 'gold', name: 'Gold', start: 0 },
		{ id: 'lumber', name: 'Lumber', start: 0 }
	])
		if (!rules.resources?.some((each) => each.id === resource.id)) game.resource(resource)
	if (!rules.packs?.some((pack) => pack.id === HEROES)) game.pack(heroesPack())
}

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		shared(game)
		for (const unit of [...rtsUnits, ...carryUnits]) game.unit(unit)
		game.component(route)
		for (const upgrade of rtsUpgrades) game.upgrade(upgrade)
		for (const ability of rtsAbilities) game.ability(ability)
		for (const buff of rtsBuffs) game.buff(buff)
		for (const item of rtsItems) game.item(item)
		game.timer(toWork)
		for (const command of [
			train,
			research,
			backToWork,
			rally,
			smithy,
			resetTrain,
			build,
			resetBuild,
			toKeep,
			hunt,
			giveXp,
			learnSpell,
			resetHero,
			attackCamp,
			pullBack,
			resetCreeps,
			buy,
			resetShop,
			attackNow,
			resetAi,
			carry,
			resetFerry,
			resetAirlift,
			gnollsCome,
			resetGarrison
		])
			game.command(command)
	},
	examples: [harvest, training, building, tech, hero, creeps, shopExample, ai, ferry, airlift, garrison]
}
