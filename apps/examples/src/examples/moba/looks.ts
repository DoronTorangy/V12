/**
 * The MOBA examples on the client's side: how their heroes, minions, towers and creeps look, their abilities' and hero
 * spells' looks, and each example's card. Each example takes the HUD's half of the heroes (`heroesViewPack`: the hero's
 * panel, its spells on D and F, the shop window) in its own look, so the other examples keep theirs
 */
import type { GameClientApi, GameView, UnitLook } from '@v12-engine/client'
import { heroesViewPack } from '@v12-engine/client/common'
import { button, type CategoryLooks, type ExampleControl, type ExampleLook, readout, toggle } from '../../shell/look'
import { character, hold, ONE_HANDED, person, sharedLooks, TWO_HANDED } from '../common/looks'
import { castButton, look, readyOn, resetButton, withLooks } from '../abilities/lookKit'
import { attack, buyback, buyItem, experience, fight, gold, learnIt, strafe, strike, trouble, wave } from './index'
import { HERO_SPELLS } from './spells'
import { abilities } from './units'

const units: Record<string, UnitLook> = {
	mobaStormcaller: {
		height: 2,
		model: character('mage', 0.8, { hold: [hold('staff')] }),
		shot: { color: [0.55, 0.7, 1], size: 0.32 },
		shapes: person(2)
	},
	mobaDuskblade: {
		height: 2.2,
		model: character('rogue', 0.85, { hold: [hold('dagger'), hold('dagger', 'l')] }),
		attacks: [ONE_HANDED],
		shapes: person(2.2)
	},
	mobaMinion: {
		height: 1.4,
		model: character('knight', 0.55, { hold: [hold('sword_1handed'), hold('shield_round', 'l')] }),
		attacks: [ONE_HANDED],
		shapes: person(1.4)
	},
	mobaCasterMinion: {
		height: 1.4,
		model: character('mage', 0.55, { hold: [hold('wand')] }),
		shot: { color: [0.6, 0.5, 1], size: 0.22 },
		shapes: person(1.4)
	},
	mobaStrafer: { ...sharedLooks.knight, attacks: [TWO_HANDED] },
	mobaTower: {
		height: 5.6,
		model: { src: 'rts/watch_tower.glb', scale: 1.28, points: { launch: { offset: [0, 4.6, 0] } } },
		shot: { color: [1, 0.85, 0.4], size: 0.45 },
		shapes: [
			{ shape: 'cylinder', size: [1.1, 4.4, 1.1], offset: [0, 2.2, 0], color: [0.62, 0.62, 0.68] },
			{ shape: 'cylinder', size: [1.6, 0.5, 1.6], offset: [0, 4.6, 0], color: 'team' }
		]
	},
	mobaShop: {
		height: 2,
		model: { src: 'rts/market_stalls.glb', scale: 0.66 },
		shapes: [{ shape: 'box', size: [3, 1.6, 3], offset: [0, 0.8, 0], color: [0.55, 0.38, 0.22] }]
	},
	// the jungle's creeps: the dead of old battles
	mobaRaider: {
		height: 1.6,
		model: character('skeleton_minion', 0.7, { hold: [{ src: 'skeleton-gear/blade.glb', at: 'handslot.r' }] }),
		attacks: [ONE_HANDED],
		shapes: person(1.6, [0.85, 0.82, 0.72])
	},
	mobaBrute: {
		height: 3,
		model: character('skeleton_warrior', 1.3, {
			hold: [
				{ src: 'skeleton-gear/axe.glb', at: 'handslot.r' },
				{ src: 'skeleton-gear/shield_large_a.glb', at: 'handslot.l' }
			]
		}),
		attacks: [ONE_HANDED],
		shapes: person(3, [0.85, 0.82, 0.72])
	},
	// what the engine's items bring: the Sight Ward's ward, a standing torch of the dungeon kit's, its parts showing
	// while it loads; and the Wolfhide Charm's wolf, of parts in a ghostly blue, the shared art having no animals
	ward: {
		height: 1.1,
		blood: false,
		model: { src: 'dungeon-kit/torch.glb', scale: 0.8, raise: 0.55 },
		shapes: [
			{ shape: 'cylinder', size: [0.12, 1, 0.12], offset: [0, 0.5, 0], color: [0.35, 0.25, 0.15] },
			{ shape: 'sphere', size: [0.35, 0.35, 0.35], offset: [0, 1, 0], color: [1, 0.85, 0.3] }
		]
	},
	spiritWolf: {
		height: 1.1,
		blood: false,
		shapes: [
			{ shape: 'sphere', size: [0.65, 0.6, 1.3], offset: [0, 0.65, 0], color: [0.6, 0.8, 1] },
			{ shape: 'sphere', size: [0.42, 0.42, 0.5], offset: [0, 0.9, 0.7], color: [0.65, 0.85, 1] },
			{ shape: 'cone', size: [0.2, 0.35, 0.2], offset: [0, 0.9, 1.05], color: [0.55, 0.75, 0.95], tilt: Math.PI / 2 },
			{ shape: 'cone', size: [0.2, 0.6, 0.2], offset: [0, 0.75, -0.8], color: [0.55, 0.75, 0.95], tilt: -Math.PI / 2 }
		]
	}
}

/** The abilities' and hero spells' looks (and their buffs', where a buff has the id of its spell) */
const abilityLooks = {
	mobaArcaneBolt: look([0.55, 0.65, 1], 'missile', { options: { shape: 'ball' } }),
	mobaChain: look([0.75, 0.8, 0.85], 'missile', { options: { shape: 'arrow' } }),
	mobaShadowStep: look([0.55, 0.3, 0.9], 'slam'),
	mobaStarLance: look([1, 0.9, 0.5], 'missile', { options: { shape: 'bird' } }),
	mobaHeld: look([0.75, 0.8, 0.85], undefined, { aura: 'glow' }),
	mobaFlash: look([1, 0.95, 0.6], 'burst'),
	mobaSecondWind: look([0.45, 1, 0.5], 'sonar'),
	mobaHealHaste: look([0.45, 1, 0.5], undefined, { aura: 'glow' }),
	mobaBarrier: look([1, 0.85, 0.35], 'burst', { aura: 'glow', options: { bubble: true } }),
	mobaBrand: look([1, 0.4, 0.1], 'burst', { aura: 'glow' }),
	mobaWither: look([0.55, 0.45, 0.75], 'tether'),
	mobaWithered: look([0.55, 0.45, 0.75], undefined, { aura: 'glow' }),
	mobaPhantomStride: look([0.6, 0.9, 1], 'burst', { aura: 'glow' }),
	mobaPurify: look([0.9, 1, 1], 'burst'),
	mobaPurified: look([0.9, 1, 1], undefined, { aura: 'glow' }),
	mobaWaystone: look([0.4, 0.75, 1], 'mark'),
	mobaReap: look([1, 0.75, 0.25], 'smash')
}

/** The game's look with the heroes' HUD, the keys of a hero's abilities, spells and the shop, and the last hits shown */
const heroHud = (view: GameView<any>): GameView<any> => ({
	...view,
	packs: [...(view.packs ?? []), heroesViewPack()],
	input: { ...view.input, keys: { ...view.input?.keys, abilities: ['Q', 'W', 'E', 'R'], spells: ['D', 'F'], shop: 'P' } }
})

/** The player's hero, as the snapshot has it */
const heroOn = (client: GameClientApi) => {
	const named = ['mobaStormcaller', 'mobaDuskblade']
	return client.session.snapshot().entities.find((each) => named.includes(each.type) && each.owner === client.session.playerId)
}

/** What the rules report of the player's hero (`moba.report`) */
type HeroReport = {
	level: number
	xp: number
	next: number
	points: number
	kills: number
	deaths: number
	assists: number
	streak: number
	back: number
	items: string[]
}
const report = (client: GameClientApi) => (client.session.snapshot().report ?? {}) as { lastHits?: number; denies?: number; mobaHero?: HeroReport }

/** The camera on the hero wherever it goes, as a MOBA's camera lock, or free */
const cameraLock = (on = false): ExampleControl =>
	toggle(
		'Camera locked on the hero',
		on,
		(client, locked) => {
			const hero = heroOn(client)
			client.follow(locked && hero ? hero.id : null, { smoothing: 0.15 })
		},
		'As a MOBA has it: the view follows the hero, the edges of the screen do not move it'
	)

/** Selects the player's hero and frames the box, as every example here starts */
const readyHero =
	(box: Parameters<typeof readyOn>[2], follow = false) =>
	(client: GameClientApi) => {
		readyOn(client, undefined, box)
		const hero = heroOn(client)
		if (hero) client.controller.select([hero.id])
		if (follow && hero) client.follow(hero.id, { smoothing: 0.15 })
	}

const spells = HERO_SPELLS.abilities

const looks: Record<string, ExampleLook> = {
	'moba-skillshots': {
		view: heroHud,
		ready: readyHero({ minX: 12, minZ: 10, maxX: 34, maxZ: 30 }),
		controls: [
			...abilities.map((ability) => castButton(ability, { by: 'hero' })),
			toggle(
				'Duelists step aside',
				true,
				(client, on) => client.session.send(strafe.make({ on })),
				'They walk side to side, or stand still to be hit'
			),
			cameraLock(),
			toggle(
				'Quick cast',
				false,
				(client, on) => client.controller.setQuickCast(on),
				'A key casts at once where the pointer is, without a click to aim: as most MOBA players play'
			),
			resetButton('moba-skillshots')
		]
	},
	'moba-spells': {
		view: heroHud,
		ready: readyHero({ minX: 12, minZ: 10, maxX: 38, maxZ: 32 }),
		controls: [
			button('Hurt the hero', (client) => client.session.send(trouble.make({ stun: false })), 'Takes most of its health, for Second Wind or Barrier'),
			button('Stun the hero', (client) => client.session.send(trouble.make({ stun: true })), 'Holds it for 2.5 seconds, for Purify'),
			...spells.map((spell) =>
				castButton(spell, {
					by: 'hero',
					...(spell.id === 'mobaWaystone' && { at: 'waystone' }),
					...(spell.id === 'mobaReap' && { at: 'creep' }),
					...((spell.id === 'mobaBrand' || spell.id === 'mobaWither') && { at: 'rival' })
				})
			),
			resetButton('moba-spells')
		]
	},
	'moba-lane': {
		view: (view) => {
			const own = heroHud(view)
			return {
				...own,
				hud: {
					...own.hud,
					status: (state) => [
						...(own.hud?.status?.(state) ?? []),
						{ text: `Last hits ${Number(state.lastHits ?? 0)} · Denies ${Number(state.denies ?? 0)}`, title: 'Minions you gave the killing blow to' }
					]
				}
			}
		},
		ready: readyHero({ minX: 10, minZ: 2, maxX: 62, maxZ: 26 }),
		controls: [
			button(
				'Last-hit the weakest',
				(client) => client.session.send(strike.make({ deny: false })),
				"The hero strikes the enemy minion nearest death: the gold is the killing blow's"
			),
			button(
				'Deny the weakest',
				(client) => client.session.send(strike.make({ deny: true })),
				'The hero strikes one of its own below half health: the enemy gets less for it'
			),
			button('A wave now', (client) => client.session.send(wave.make({})), 'Both ends send a wave at once, besides the one every 20 seconds'),
			cameraLock(),
			readout(
				'Last hits · denies',
				(client) => `${report(client).lastHits ?? 0} · ${report(client).denies ?? 0}`,
				'Minions your hero dealt the killing blow to: enemy ones (last hits, which pay gold) and its own (denies)'
			),
			readout('Gold', (client) =>
				String(Math.floor(client.session.snapshot().players?.find((each) => each.id === client.session.playerId)?.own?.resources.gold ?? 0))
			),
			resetButton('moba-lane')
		]
	},
	'moba-shop': {
		view: heroHud,
		ready: readyHero({ minX: 12, minZ: 12, maxX: 30, maxZ: 28 }),
		controls: [
			button(
				'Iron Sword',
				(client) => client.session.send(buyItem.make({ item: 'ironSword' })),
				'A basic: one of the two a Hunter’s Knife is built from'
			),
			button(
				'Hunter’s Knife',
				(client) => client.session.send(buyItem.make({ item: 'huntersKnife' })),
				'The recipe: costs what it does less the swords carried, which it uses up'
			),
			button(
				'Boots',
				(client) => client.session.send(buyItem.make({ item: 'boots' })),
				'A basic item, +25 move speed: one of the two Greaves of Haste are built from'
			),
			button(
				'Greaves of Haste',
				(client) => client.session.send(buyItem.make({ item: 'greavesOfHaste' })),
				'Boots built into more (+45 move speed, attacks faster): with Boots carried it costs that much less'
			),
			button('Healing Draught', (client) => client.session.send(buyItem.make({ item: 'healingDraught' })), 'A consumable: drink it, it is gone'),
			button('1000 gold', (client) => client.session.send(gold.make({ amount: 1000 })), 'Gives you 1000 gold to buy with'),
			readout('Carried', (client) => report(client).mobaHero?.items.join(', ') || 'nothing', 'The items your hero carries now'),
			readout('Gold', (client) =>
				String(Math.floor(client.session.snapshot().players?.find((each) => each.id === client.session.playerId)?.own?.resources.gold ?? 0))
			),
			resetButton('moba-shop')
		]
	},
	'moba-levels': {
		view: heroHud,
		ready: readyHero({ minX: 12, minZ: 12, maxX: 28, maxZ: 28 }),
		controls: [
			button('Gain 150 experience', (client) => client.session.send(experience.make({ amount: 150 })), 'What killing a few minions near it brings'),
			button('Up a level', (client) => client.session.send(experience.make({ levels: 1 })), 'Straight to the next level, with its point'),
			...abilities.map((ability) =>
				button(
					`Learn ${ability.name} (${ability.hotkey})`,
					(client) => client.session.send(learnIt.make({ ability: ability.id })),
					ability.ultimate ? 'The ultimate: from level 6' : 'Spends a point'
				)
			),
			readout('Level · experience', (client) => {
				const hero = report(client).mobaHero
				return hero ? `${hero.level} · ${hero.xp} / ${hero.next}` : '—'
			}),
			readout('Points to spend', (client) => String(report(client).mobaHero?.points ?? 0)),
			resetButton('moba-levels')
		]
	},
	'moba-teamfight': {
		view: heroHud,
		ready: readyHero({ minX: 6, minZ: 4, maxX: 42, maxZ: 28 }),
		controls: [
			button('Fight', (client) => client.session.send(fight.make({})), 'Every hero goes for the nearest of the other side'),
			button('Buy back', (client) => client.session.send(buyback.make({})), 'Your fallen hero back at once, at home, for gold'),
			readout('Kills · deaths · assists', (client) => {
				const hero = report(client).mobaHero
				return hero ? `${hero.kills} · ${hero.deaths} · ${hero.assists}` : '—'
			}),
			readout(
				'Streak',
				(client) => String(report(client).mobaHero?.streak ?? 0),
				'Kills in a row without dying: a hero on a streak is worth more to whoever ends it'
			),
			readout(
				'Back in',
				(client) => {
					const back = report(client).mobaHero?.back ?? 0
					return back > 0 ? `${back} s` : 'alive'
				},
				'Seconds until your fallen hero comes back at home by itself'
			),
			resetButton('moba-teamfight')
		]
	},
	'moba-jungle': {
		view: heroHud,
		ready: readyHero({ minX: 10, minZ: 10, maxX: 36, maxZ: 32 }),
		controls: [
			button(
				'Attack the raiders',
				(client) => client.session.send(attack.make({ unit: 'mobaRaider' })),
				'They answer together, chase a while, and walk back to their camp'
			),
			button('Attack the brute', (client) => client.session.send(attack.make({ unit: 'mobaBrute' })), 'A strong creep alone: Reap finishes it'),
			castButton(
				spells.find((each) => each.id === 'mobaReap')!,
				{ by: 'hero', label: 'Reap the nearest creep' }
			),
			cameraLock(),
			resetButton('moba-jungle')
		]
	}
}

export const category: CategoryLooks = {
	looks,
	view: (view: GameView<any>) => withLooks(view, units, abilityLooks)
}
