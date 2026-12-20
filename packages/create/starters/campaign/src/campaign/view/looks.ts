import type { AbilityLooks, GameView, HudClient, HudWidgetDef, ModelDef, StatusLine, UnitLooks } from '@v12-engine/client'
import { readCinematic } from '@v12-engine/client/common'
import introFile from '../cinematics/intro.json'
import outroFile from '../cinematics/outro.json'
import { ALDRIC, BRANN, type CampaignMessage, type CampaignResource, type CampaignUnit, VARGA } from '../ids'
import { nextWave, siegeWaves } from '../waves'
import { PARLEY } from '../missions/warlord'
import { parley } from './cinematics'
import { waveLane } from './waveLane'
import { ONE_HANDED, TWO_HANDED } from './attacks'

/*
 * What the campaign's look says: its units' looks, its abilities', its cinematics, its HUD's words, lines, panel and
 * buttons, its keys. Data, and code that draws nothing: the view takes them as they are (`index.ts`)
 */

type View = GameView<CampaignUnit, CampaignResource, CampaignMessage>

/**
 * How the campaign looks: its own view, next to its rules in `..`. Every unit and building is a model of the shared
 * art (`@v12-engine/assets`, its `CREDITS.md` says whose): KayKit's adventurers with their clips and their gear in hand,
 * Quaternius's buildings and trees. Each is drawn as its parts while its model loads
 */

/** A character of the shared art, `scale` times its size, with what it holds in its hands */
const character = (name: string, scale: number, own: Partial<ModelDef> = {}): ModelDef => ({ src: `characters/${name}.glb`, scale, ...own })
/** A piece of the adventurers' gear in a hand: the right one when not said */
const hold = (name: string, hand: 'l' | 'r' = 'r') => ({ src: `gear/${name}.glb`, at: `handslot.${hand}` })
/** A building of the shared art made `width` across: its size at scale 1 (across, up, deep) is in the package's `manifest.json` */
const building = (src: string, size: [number, number, number], width: number, own: Partial<ModelDef> = {}): ModelDef => ({
	src,
	scale: width / Math.max(size[0], size[2]),
	...own
})

const SKIN: [number, number, number] = [0.87, 0.68, 0.53]
const STONE: [number, number, number] = [0.6, 0.58, 0.55]
const WOOD: [number, number, number] = [0.45, 0.31, 0.18]
const RED: [number, number, number] = [0.55, 0.12, 0.1]
const GOLD: [number, number, number] = [1, 0.8, 0.2]

/** A person, as parts: a body in a colour and a head */
const person = (height: number, body: [number, number, number] | 'team') => [
	{
		shape: 'cylinder' as const,
		size: [0.5, height * 0.6, 0.5] as [number, number, number],
		offset: [0, height * 0.3, 0] as [number, number, number],
		color: body
	},
	{
		shape: 'sphere' as const,
		size: [0.4, 0.4, 0.4] as [number, number, number],
		offset: [0, height * 0.75, 0] as [number, number, number],
		color: SKIN
	}
]

/** The trees of the shared art's forest a tree is drawn as: a look of it each, by the model's name */
const TREES = ['common_tree_1', 'common_tree_2', 'common_tree_3', 'common_tree_5', 'pine_1', 'pine_2', 'pine_3', 'pine_5']

export const looks: UnitLooks<CampaignUnit> = {
	peasant: { height: 1.5, model: character('barbarian', 0.58, { hold: [hold('axe_1handed')] }), attacks: [ONE_HANDED], shapes: person(1.5, 'team') },
	footman: {
		height: 1.8,
		model: character('knight', 0.7, { hold: [hold('sword_1handed'), hold('shield_round', 'l')] }),
		// its swings in turn, never the same twice running (`./attacks`): as the knight's, the Red Hand's
		attacks: [ONE_HANDED],
		shapes: person(1.8, 'team')
	},
	archer: {
		height: 1.7,
		model: character('ranger', 0.68, { hold: [hold('bow')], animations: { attack: 'Ranged_2H_Shoot' } }),
		shot: { color: [0.85, 0.75, 0.55], size: 0.2 },
		shapes: person(1.7, 'team')
	},
	knight: {
		height: 2.2,
		model: character('knight', 0.9, { hold: [hold('sword_2handed')], animations: { attack: 'Melee_2H_Attack_Chop' } }),
		attacks: [TWO_HANDED],
		shapes: person(2.2, 'team')
	},
	hall: {
		height: 4.4,
		model: building('rts/castle.glb', [6.31, 2.81, 5.87], 4.4),
		shapes: [{ shape: 'box', size: [3.8, 2.6, 3.8], offset: [0, 1.3, 0], color: STONE }]
	},
	farm: {
		height: 2.2,
		model: building('rts/small_farm.glb', [5.437, 3.211, 3.33], 2.6),
		shapes: [{ shape: 'box', size: [1.8, 1.4, 1.8], offset: [0, 0.7, 0], color: WOOD }]
	},
	barracks: {
		height: 3.2,
		model: building('rts/barracks.glb', [3.029, 2.158, 3.234], 3.2),
		shapes: [{ shape: 'box', size: [2.8, 2, 2.8], offset: [0, 1, 0], color: WOOD }]
	},
	tower: {
		height: 4.8,
		model: building('rts/watch_tower.glb', [1.515, 4.388, 1.558], 1.7, { points: { launch: { offset: [0, 3.6, 0] } } }),
		shot: { color: [0.85, 0.75, 0.55], size: 0.25 },
		shapes: [{ shape: 'cylinder', size: [1.5, 3.5, 1.5], offset: [0, 1.75, 0], color: STONE }]
	},
	wall: {
		height: 1.4,
		model: building('rts/stone_wall.glb', [4.681, 1.338, 0.74], 2.2),
		death: { collapse: { look: 'crumble', pieces: 8, dust: true } },
		shapes: [{ shape: 'box', size: [2, 1.2, 0.7], offset: [0, 0.6, 0], color: STONE }]
	},
	trader: {
		height: 2.4,
		model: building('village/market_stand.glb', [0.776, 1.563, 1.731], 2.2),
		shapes: [{ shape: 'box', size: [1.8, 1.6, 1.8], offset: [0, 0.8, 0], color: [0.7, 0.55, 0.3] }]
	},
	raider: {
		height: 1.8,
		model: character('barbarian', 0.72, { hold: [hold('axe_1handed'), hold('shield_round_barbarian', 'l')] }),
		attacks: [ONE_HANDED],
		shapes: person(1.8, RED)
	},
	warlock: {
		height: 1.8,
		model: character('mage', 0.72, { hold: [hold('staff')] }),
		shot: { color: [1, 0.45, 0.15], size: 0.3 },
		shapes: person(1.8, RED)
	},
	brute: {
		height: 2.5,
		model: character('barbarian', 1.05, { hold: [hold('axe_2handed')], animations: { attack: 'Melee_2H_Attack_Chop' } }),
		attacks: [TWO_HANDED],
		shapes: person(2.5, RED)
	},
	warlord: {
		height: 2.8,
		model: character('barbarian', 1.2, { hold: [hold('sword_2handed')], animations: { attack: 'Melee_2H_Attack_Chop' } }),
		attacks: [TWO_HANDED],
		unitHud: { show: 'always', items: [{ text: 'Varga', size: 13, color: 'owner' }] },
		shapes: person(2.8, RED)
	},
	gnoll: {
		height: 1.6,
		model: character('rogue_hooded', 0.62, { hold: [hold('dagger')] }),
		attacks: [ONE_HANDED],
		shapes: person(1.6, [0.45, 0.4, 0.3])
	},
	prisoner: { height: 1.6, model: character('rogue', 0.62), shapes: person(1.6, [0.5, 0.5, 0.5]) },
	tree: {
		height: 3,
		looks: Object.fromEntries(TREES.map((look) => [look, { src: `forest/${look}.glb`, scale: 0.85 }])),
		mix: TREES,
		vary: { scale: 0.25, lean: 0.07 },
		shapes: [
			{ shape: 'cylinder', size: [0.3, 1, 0.3], offset: [0, 0.5, 0], color: [0.36, 0.25, 0.15] },
			{ shape: 'cone', size: [1.5, 1.8, 1.5], offset: [0, 1.7, 0], color: [0.15, 0.38, 0.18] }
		]
	},
	goldmine: {
		height: 3.2,
		model: building('rts/mine.glb', [3.853, 3.508, 4.084], 3.9),
		shapes: [
			{ shape: 'box', size: [3.5, 2, 3.5], offset: [0, 1, 0], color: [0.4, 0.38, 0.35] },
			{ shape: 'sphere', size: [1, 1, 1], offset: [0, 2.4, 0], color: GOLD }
		]
	}
}

export const effects: AbilityLooks = {
	holyLight: { color: [1, 0.95, 0.45] },
	warCry: { color: [1, 0.6, 0.2], style: 'burst', options: { count: 60, ring: 7, shape: 'about' } },
	rallied: { color: [1, 0.6, 0.2], aura: 'glow' },
	// drawn by a style of the game's own (`styles` below, made in fire.ts)
	judgement: { color: [1, 0.85, 0.35], style: 'campaign.holyFire' },
	drinkPotion: { color: [0.4, 1, 0.5] },
	// the engine's hero spells the knight brings, and the buffs they put on
	barrier: { color: GOLD, style: 'burst', aura: 'glow', options: { count: 36, shape: 'shell' } },
	purify: { color: [1, 1, 1], style: 'burst', options: { count: 40, shape: 'shell' } },
	purified: { color: [1, 1, 1], aura: 'glow' }
}

/** The lines on the HUD, from what the game reports: the wave, when the next one comes, who is still coming */
export function status(report: Record<string, unknown>): StatusLine[] {
	const { wave, waves, phase, countdown, left } = report as { wave?: number; waves: number; phase: string; countdown: number; left: number }
	if (wave === undefined) return []
	const lines: StatusLine[] = [{ text: `Wave ${wave} of ${waves}` }]
	if (phase === 'waiting') lines.push({ text: `comes in ${countdown}s`, title: 'Call it in now for as much gold as there are seconds left' })
	else if (phase === 'over') return lines
	else lines.push({ text: `${left} coming`, alarm: left > 0 && phase === 'fighting' })
	return lines
}

/** A panel of the campaign's own: what the next wave brings, while the player waits for it (the siege) */
export const nextWavePanel: HudWidgetDef = {
	id: 'campaign.nextWave',
	place: 'top-right',
	mount(element: HTMLElement, client: HudClient) {
		element.className += ' panel px-3 py-2 text-[13px] text-foreground'
		const show = () => {
			const { phase, wave } = client.state.report as { phase?: string; wave?: number }
			const coming = phase === 'waiting' ? siegeWaves(client.session)[(wave ?? 1) - 1] : undefined
			element.style.display = coming ? '' : 'none'
			if (!coming) return
			const { registry } = client.session
			element.textContent = `Next: ${coming.units.map(({ type, count }) => `${count} ${registry.unit(type).name}`).join(', ')}`
		}
		show()
		const timer = setInterval(show, 250)
		return () => clearInterval(timer)
	}
}

/** Its cinematics, by the ids the rules play them by: two made in the editor's Cinematic panel, one in code; its own lane (`waveLane.ts`); who speaks */
export const cinematics: View['cinematics'] = {
	// the cinematics, by the ids the rules play them by: two made in the editor's Cinematic panel, one in code
	defs: {
		'campaign.intro': { def: readCinematic(introFile), back: true },
		'campaign.outro': { def: readCinematic(outroFile), skippable: false },
		[PARLEY]: { play: parley, back: true }
	},
	// a lane of its own the cinematics may have: a wave called in at a moment (see `waveLane.ts`)
	lanes: [waveLane],
	speakers: {
		[ALDRIC]: { name: 'Aldric', color: '#8fb8ff' },
		[BRANN]: { name: 'Sergeant Brann', color: '#d7c38a' },
		[VARGA]: { name: 'Varga', color: '#ff7a5a' }
	}
}

/** The HUD's words of the campaign's own: the objectives, what is said in the missions, the outcomes' */
export const messages: NonNullable<View['hud']>['messages'] = {
	objectiveRaze: 'Burn every building of the Red Hand camp',
	objectiveHall: 'Keep the town hall standing',
	objectiveCaravan: 'Find the lost caravan',
	objectiveHold: 'Hold the fort: wave {wave} of {waves} beaten',
	objectiveTowers: 'Lose no tower',
	objectiveWarlord: 'Bring down Varga',
	objectiveHero: 'Aldric must survive',
	objectivePrisoners: 'Free the prisoners in the cells',
	caravanFound: 'The caravan: {gold} gold recovered',
	waveComing: 'Wave {wave} is coming',
	waveBeaten: 'Wave {wave} beaten: {bonus} gold',
	gateShut: 'The gate is shut',
	gateOpen: 'The gate is open',
	checkpointWave: 'wave {wave}',
	heroFell: 'Aldric has fallen.',
	hallFell: 'The town hall has fallen.',
	homeStart: 'My lord, the Red Hand dug in past the woods while you were away. They raid the farms by night.',
	homeCamp: 'Then we burn their camp. Get the barracks working, sergeant. Every man who can hold a sword.',
	homeFord: 'Their tracks cross here. The camp is just beyond the trees: look.',
	homeDone: 'The camp is ash. They will come back for this, and in numbers.',
	siegeStart: 'They are massing in the war camp to the north, my lord. The whole Red Hand, by the look of the fires.',
	siegeGate: 'Shut the gate when they come and open it between waves. Archers on the walls, towers at the corners.',
	siegeHalfway: 'Half of them are down. Hold the line.',
	siegeLast: 'This is the last of them, and the biggest. Everything we have, now.',
	passStart: 'Varga fled up the pass with what is left. His hold is at the top. The prisoners from the villages are up there too.',
	passShop: 'A trader keeps a stall by the road: potions, a better sword, boots. Spend what we took.',
	passPrisoners: 'They are free, my lord. They will fight for you.',
	passDuel: 'Just you and me, Varga.',
	passCharge: 'For the village!'
}

/** The HUD's buttons of its own: the siege's Next wave */
export const actions: NonNullable<View['hud']>['actions'] = [
	{
		id: 'nextWave',
		label: 'Next wave',
		description: 'Calls the next wave in now, for as much gold as there are seconds left',
		command: nextWave.make({}),
		// only the siege reports waves: in the other missions the button is not there at all
		visible: (report) => report.wave !== undefined,
		enabled: (report) => report.phase === 'waiting'
	}
]

/** Its keys: N calls the next wave in */
export const keys: NonNullable<View['input']>['keys'] = {
	actions: {
		add: [
			{
				id: 'campaign.nextWave',
				label: 'Call the next wave in now',
				group: 'The siege',
				default: ['N'],
				run: (client) => client.runAction('nextWave')
			}
		]
	}
}
