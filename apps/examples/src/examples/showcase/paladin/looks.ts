/**
 * The Oathbound on the client's side: six characters of Mixamo's (`public/models/paladin`, made one GLB each with all
 * their clips by `scripts/mixamo.mjs`), each walking forwards, backwards and sideways as it moves against the way it
 * faces (`locomotion`), flinching as it is struck, swinging and casting its own clips; the words floated over the fight
 * and what plays with them; the Paladin's spirit rising as he falls (`client.ghost`), and the light as he rises; and
 * the example's card: the Paladin's switches, the party played or led, the swordsman's stance
 */
import type { AbilityLooks, EntityView, FloatInput, GameClientApi, GameView, HitEvent, HitLook, ModelDef, UnitHudDef, UnitLook } from '@v12-engine/client'
import { locomotion, presetFx, viewListener } from '@v12-engine/client/common'
import { button, type CategoryLooks, type ExampleControl, readout, toggle } from '../../../shell/look'
import { ENEMY, PLAYER } from '../../common/units'
import { PALADIN_BUFF } from './abilities'
import { type PaladinWord, paladinWord } from './feats'
import { paladinCharge, paladinReset, partyPlays } from './index'
import { ARENA } from './map'
import { defaultTuning, PALADIN_SWITCHES, type PaladinSwitch, tunePaladin } from './tuning'
import { PALADIN_ABILITY, PALADIN_UNIT, PARTY_ABILITY, STANCE } from './units'

// ---- the characters

/**
 * Mixamo's characters are not in the repository (Adobe's terms let a game carry them, not a source tree): made by
 * `scripts/mixamo.mjs` from your own downloads (`public/models/paladin/README.md`). Where they are not there, the page
 * says so over the fight rather than showing an empty glade
 */
function saySoWhereMissing(root: HTMLElement): void {
	void fetch(`${import.meta.env.BASE_URL}models/paladin/paladin.glb`, { method: 'HEAD' })
		// (a dev server answers a file it does not have with its page)
		.then((answer) => answer.ok && !answer.headers.get('content-type')?.includes('text/html'))
		.catch(() => false)
		.then((there) => {
			if (there || !root.isConnected) return
			const note = document.createElement('div')
			note.className = 'pointer-events-none absolute left-4 top-14 max-w-sm rounded bg-panel/90 px-4 py-3 text-sm text-foreground'
			note.textContent =
				"This example's characters are Mixamo's, which the repository does not carry: make them from your own downloads with scripts/mixamo.mjs (apps/examples/public/models/paladin/README.md)."
			root.append(note)
		})
}

/** A model of the fight's own, from its file under `public/models/paladin` */
/** How much bigger than life the fight's characters are drawn, to be seen from a strategy game's height */
const SIZE = 1.3

const model = (file: string, scale: number, own: Partial<ModelDef> = {}): ModelDef => ({ src: `paladin/${file}.glb`, scale: scale * SIZE, ...own })

/** Sword and shield clips (the Pro Sword And Shield Pack: the Paladin's and the swordsman's), by what each is */
const S = (name: string) => `sword_and_shield_${name}`
/** How far a sword-and-shield runner goes in a second at scale 1: what its run is played at the pace of */
const SWORD_RUN = 3.8

/** Walks and runs of the sword-and-shield pack, each way (Mixamo's numbered files, told apart by the way each goes) */
const SWORD_MOVES = {
	walk: { forward: S('walk'), back: S('walk_2'), left: S('strafe_2'), right: S('strafe') },
	run: { forward: S('run'), back: S('run_2'), left: S('strafe_3'), right: S('strafe_4') },
	runFrom: 2.4
}

/** The struck's clip, by where the blow came from: in front, behind, or to a side (a game's own `onHit`) */
function fromWhere(entity: EntityView, hit: HitEvent, state: GameClientApi['state'] | undefined): 'front' | 'back' | 'left' | 'right' {
	const source = hit.source !== undefined ? state?.get(hit.source) : undefined
	if (!source) return 'front'
	const to = Math.atan2(source.pos.x - entity.pos.x, source.pos.z - entity.pos.z)
	const off = Math.atan2(Math.sin(to - entity.facing), Math.cos(to - entity.facing))
	if (Math.abs(off) < Math.PI / 4) return 'front'
	if (Math.abs(off) > (Math.PI * 3) / 4) return 'back'
	return off > 0 ? 'right' : 'left'
}

/** The client of the fight, as `onHit` looks are asked without it: set as the example opens */
let shown: GameClientApi | undefined

/** A flinch of the magic pack's, by where the blow came from and how hard */
const magicFlinch = (entity: EntityView, hit: HitEvent): HitLook => {
	const big = hit.amount > 150 ? 'large' : 'small'
	return { clip: `standing_react_${big}_from_${fromWhere(entity, hit, shown?.state)}`, flash: [1, 0.85, 0.75] }
}

/** The plate over a unit of the party: its name, a bar of health and one of mana where it has some */
const partyPlate = (name: string): UnitHudDef => ({
	plates: [
		{
			show: 'always',
			gap: 1,
			items: [
				{ text: name, size: 12, color: 'owner' },
				{ bar: 'health', width: 70, height: 7, ghost: { seconds: 0.6 } },
				{ bar: 'mana', width: 70, height: 3 }
			]
		}
	]
})

/** The swordsman's plate: his name and stance, shield blue or blood red, a badge of it beside his health */
const stancePlate = (stance: 'defensive' | 'aggressive'): UnitHudDef => {
	const color = stance === 'defensive' ? '#7fb6ff' : '#ff6a4d'
	return {
		plates: [
			{
				show: 'always',
				gap: 1,
				items: [
					{ text: stance === 'defensive' ? 'Swordsman · DEFENSIVE' : 'Swordsman · AGGRESSIVE', size: 12, bold: true, color },
					{
						row: [
							{ badge: stance === 'defensive' ? '◆' : '✦', size: 16, color: '#fff', background: color, border: '#000' },
							{ bar: 'health', width: 74, height: 8, ghost: { seconds: 0.6 } }
						],
						gap: 3
					}
				]
			}
		]
	}
}

/** The Paladin's plate: his name, a long bar of his health with a mark every thousand, his Zeal in pips */
const paladinPlate: UnitHudDef = {
	plates: [
		{
			show: 'always',
			gap: 2,
			items: [
				{ text: 'Sir Aldric, the Oathbound', size: 15, bold: true, color: '#ffd27a' },
				{ bar: 'health', width: 200, height: 13, ticks: 1000, ghost: { seconds: 0.8 }, label: 'value' }
			]
		}
	]
}

/** The swordsman's look, shared by his stances but for its idle, its pace and its swings */
const swordsman = (stance: 'defensive' | 'aggressive'): UnitLook => ({
	height: 2.35,
	shapes: [],
	model: model('swordsman', 0.88, {
		stride: SWORD_RUN,
		animations: { idle: stance === 'defensive' ? S('block_idle') : S('idle_2'), walk: S('walk'), attack: S('slash'), death: S('death') },
		points: {
			sword: { at: 'mixamorig:RightHand', offset: [0, 0.08, 0.02], turn: [0, 0, Math.PI / 2], scale: 0.62 },
			shield: { at: 'mixamorig:LeftForeArm', offset: [0, 0.18, -0.08], turn: [0, Math.PI / 2, 0], scale: 0.8 }
		},
		hold: [
			{ src: 'gear/sword_1handed.glb', at: 'sword' },
			{ src: stance === 'defensive' ? 'gear/shield_square_color.glb' : 'gear/shield_square.glb', at: 'shield' }
		]
	}),
	// shield up he walks with it set, and never runs; shield down he runs
	loop:
		stance === 'defensive'
			? locomotion({ walk: SWORD_MOVES.walk, idle: [S('block_idle')] })
			: locomotion({ ...SWORD_MOVES, idle: [S('idle_2'), S('idle')] }),
	attacks:
		stance === 'defensive'
			? [{ clip: [S('attack_4'), S('attack_2')], order: 'random', trail: { color: [0.5, 0.7, 1], width: 0.12 } }]
			: [
					{
						clip: [S('slash'), S('slash_3'), S('slash_4'), S('slash_5')],
						order: 'random',
						crit: S('slash_2'),
						trail: { color: [1, 0.35, 0.2], width: 0.18 }
					}
				],
	casts: {
		[PARTY_ABILITY.swordsmanShieldBash]: { clip: S('attack_4') },
		[PARTY_ABILITY.swordsmanHoldTheLine]: { clip: S('crouch_block') },
		[PARTY_ABILITY.swordsmanStance]: { clip: stance === 'defensive' ? 'draw_sword_1' : 'sheath_sword_1' },
		[PARTY_ABILITY.swordsmanLunge]: { clip: S('slash_3') },
		[PARTY_ABILITY.swordsmanWhirlwind]: { clip: S('slash_4') }
	},
	onHit: () => ({ clip: stance === 'defensive' ? S('block_2') : [S('impact'), S('impact_2'), S('impact_3')], flash: [1, 0.85, 0.75] }),
	unitHud: stancePlate(stance)
})

const looks: Record<string, UnitLook> = {
	[PALADIN_UNIT.showcasePaladin]: {
		height: 3.1,
		shapes: [],
		model: model('paladin', 1.25, {
			stride: SWORD_RUN,
			animations: { idle: S('idle'), walk: S('walk'), attack: S('slash'), death: S('death') }
		}),
		loop: locomotion({ ...SWORD_MOVES, idle: [S('idle'), S('idle_2'), S('idle_4')], idleFor: 6 }),
		attacks: [
			{
				clip: [S('slash'), S('slash_3'), S('slash_4'), S('slash_5'), S('attack_2'), S('attack_3'), S('kick')],
				order: 'random',
				crit: S('slash_2'),
				trail: { color: [1, 0.85, 0.5], width: 0.2 }
			}
		],
		// his cleave, as Zeal is spent: his longest combo
		attackClip: (entity) => (entity.state.buffs?.includes(PALADIN_BUFF.zealous) ? S('slash_2') : undefined),
		casts: {
			[PALADIN_ABILITY.paladinShieldCharge]: { clip: S('attack_4') },
			[PALADIN_ABILITY.paladinJudgementLeap]: { clip: S('jump_2') },
			[PALADIN_ABILITY.paladinShieldToss]: { clip: 'shield_throw' },
			[PALADIN_ABILITY.paladinBladeStorm]: { clip: 'spin_attack' },
			[PALADIN_ABILITY.paladinConsecration]: { clip: S('power_up'), fx: 'glow' },
			[PALADIN_ABILITY.paladinBattleCry]: { clip: 'battlecry' }
		},
		onHit: () => ({ clip: [S('impact'), S('impact_2'), S('impact_3'), 'big_hit'], flash: [1, 0.9, 0.8] }),
		// golden while Zeal is ready to be spent, white as he has risen
		tintFor: (entity) =>
			entity.state.buffs?.includes(PALADIN_BUFF.hallowed)
				? [1.25, 1.2, 1.05]
				: entity.state.buffs?.includes(PALADIN_BUFF.zealous)
					? [1.25, 1.05, 0.7]
					: undefined,
		unitHud: paladinPlate
	},
	[PALADIN_UNIT.showcaseVanguard]: {
		height: 2.6,
		shapes: [],
		model: model('knight', 0.88, {
			stride: 3.9,
			animations: { idle: 'great_sword_idle', walk: 'great_sword_walk', attack: 'great_sword_slash', death: 'two_handed_sword_death' },
			points: { sword: { at: 'mixamorig:RightHand', offset: [0, 0.06, 0.02], turn: [0, 0, Math.PI / 2], scale: 0.7 } },
			hold: [{ src: 'gear/sword_2handed_color.glb', at: 'sword' }]
		}),
		loop: locomotion({
			walk: { forward: 'great_sword_walk', back: 'great_sword_walk_2', left: 'great_sword_strafe', right: 'great_sword_strafe_2' },
			run: { forward: 'great_sword_run_2', back: 'great_sword_run', left: 'great_sword_strafe_3', right: 'great_sword_strafe_4' },
			runFrom: 2.4,
			idle: ['great_sword_idle', 'great_sword_idle_2', 'great_sword_idle_3']
		}),
		attacks: [
			{
				clip: ['great_sword_slash', 'great_sword_slash_2', 'great_sword_slash_4', 'great_sword_attack'],
				order: 'random',
				trail: { color: [0.9, 0.9, 1], width: 0.2 }
			}
		],
		casts: {
			[PARTY_ABILITY.vanguardCleave]: { clip: 'great_sword_slash_3' },
			[PARTY_ABILITY.vanguardChallenge]: { clip: 'great_sword_power_up' }
		},
		onHit: () => ({ clip: ['great_sword_impact', 'great_sword_impact_2', 'great_sword_impact_4'], flash: [1, 0.85, 0.75] }),
		unitHud: partyPlate('Vanguard')
	},
	[PALADIN_UNIT.showcaseRanger]: {
		height: 2.5,
		shapes: [],
		model: model('archer', 0.92, {
			stride: 3.6,
			animations: { idle: 'standing_idle_01', walk: 'standing_run_forward', attack: 'standing_aim_recoil', death: 'standing_death_backward_01' }
		}),
		shot: { color: [0.9, 0.95, 1], size: 0.18 },
		loop: locomotion({
			walk: { forward: 'standing_walk_forward', back: 'standing_walk_back', left: 'standing_walk_left', right: 'standing_walk_right' },
			run: { forward: 'standing_run_forward', back: 'standing_run_back', left: 'standing_run_left', right: 'standing_run_right' },
			runFrom: 2.4,
			idle: ['standing_idle_01', 'standing_idle_02_looking', 'standing_idle_03_examine']
		}),
		attacks: [{ clip: ['standing_aim_recoil', 'standing_draw_arrow'], order: 'random' }],
		casts: {
			[PARTY_ABILITY.rangerPowerShot]: { clip: 'standing_aim_overdraw', fx: 'glow' },
			[PARTY_ABILITY.rangerTumble]: { clip: 'standing_dodge_backward', speed: 'fixed' }
		},
		onHit: () => ({ clip: ['standing_react_small_from_front', 'standing_react_small_from_headshot'], flash: [1, 0.85, 0.75] }),
		unitHud: partyPlate('Ranger')
	},
	[PALADIN_UNIT.showcaseSorceress]: magicLook('sorceress', 9, 'Sorceress', {
		attacks: ['standing_1h_magic_attack_01', 'standing_1h_magic_attack_02', 'standing_1h_magic_attack_03'],
		casts: {
			[PARTY_ABILITY.sorceressFireball]: 'standing_2h_magic_attack_01',
			[PARTY_ABILITY.sorceressFireWall]: 'standing_2h_magic_area_attack_01'
		},
		shot: [1, 0.5, 0.15]
	}),
	[PALADIN_UNIT.showcasePriestess]: magicLook('priestess', 0.9, 'Priestess', {
		attacks: ['standing_1h_magic_attack_02', 'standing_1h_magic_attack_03'],
		casts: { [PARTY_ABILITY.priestessMend]: 'standing_1h_cast_spell_01', [PARTY_ABILITY.priestessBarrier]: 'standing_2h_cast_spell_01' },
		shot: [1, 0.92, 0.6]
	}),
	[STANCE.defensive]: swordsman('defensive'),
	[STANCE.aggressive]: swordsman('aggressive')
}

/** Sir Aldric's look, for the docs' banner (`../banner/looks.ts`) */
export const oathboundLook: UnitLook = looks[PALADIN_UNIT.showcasePaladin]!

/** A caster of the magic pack: its clips, its bolt's colour, its flinch from each way */
function magicLook(
	file: string,
	scale: number,
	name: string,
	own: { attacks: string[]; casts: Record<string, string>; shot: [number, number, number] }
): UnitLook {
	return {
		height: 2.5,
		shapes: [],
		model: model(file, scale, {
			stride: 3.5 / (scale / 0.9),
			animations: { idle: 'standing_idle', walk: 'standing_run_forward', attack: own.attacks[0], death: 'standing_react_death_backward' }
		}),
		shot: { color: own.shot, size: 0.35, fx: { fx: 'fireball', params: { size: 0.5 } } },
		loop: locomotion({
			walk: { forward: 'standing_walk_forward', back: 'standing_walk_back', left: 'standing_walk_left', right: 'standing_walk_right' },
			run: { forward: 'standing_run_forward', back: 'standing_run_back', left: 'standing_run_left', right: 'standing_run_right' },
			runFrom: 2.4,
			idle: ['standing_idle', 'standing_idle_02', 'standing_idle_03']
		}),
		attacks: [{ clip: own.attacks, order: 'random' }],
		casts: Object.fromEntries(Object.entries(own.casts).map(([ability, clip]) => [ability, { clip, fx: 'glow' }])),
		onHit: magicFlinch,
		unitHud: partyPlate(name)
	}
}

// ---- what the abilities and their buffs draw

const GOLD: [number, number, number] = [1, 0.82, 0.4]
const HOLY: [number, number, number] = [1, 0.95, 0.75]
const FIRE: [number, number, number] = [1, 0.45, 0.12]

const abilityLooks: AbilityLooks = {
	[PALADIN_ABILITY.paladinShieldCharge]: { color: GOLD, trail: true, fx: 'dust-trail' },
	[PALADIN_ABILITY.paladinJudgementLeap]: { color: GOLD, style: 'slam', fx: 'ground-crack' },
	[PALADIN_ABILITY.paladinShieldToss]: { color: [0.85, 0.85, 0.95], style: 'missile', link: 'chain' },
	[PALADIN_ABILITY.paladinBladeStorm]: { color: [0.95, 0.95, 1], style: 'slam' },
	[PALADIN_ABILITY.paladinConsecration]: {
		color: HOLY,
		style: 'mark',
		options: { lasts: 6, radius: 4.5, sparks: 50 },
		effects: { zone: { color: HOLY, fx: 'burning-ground' } }
	},
	[PALADIN_ABILITY.paladinBattleCry]: { color: [1, 0.4, 0.25], style: 'sonar' },
	[PALADIN_BUFF.zealous]: { color: GOLD, aura: 'glow', options: { shape: 'rise', streaks: true } },
	[PALADIN_BUFF.zeal]: { color: GOLD, counter: { max: 5 } },
	[PALADIN_BUFF.hallowed]: { color: HOLY, aura: 'glow', options: { count: 48, shape: 'shell' } },
	[PALADIN_BUFF.rallied]: { color: [1, 0.5, 0.3], aura: 'glow' },
	[PALADIN_BUFF.fallen]: { color: HOLY, aura: 'glow', options: { shape: 'rise', streaks: true } },
	[PALADIN_BUFF.burning]: { color: FIRE, aura: 'glow', fx: 'fire', options: { shape: 'rise' } },
	[PALADIN_BUFF.stunned]: { color: [1, 1, 0.6], marker: true },
	[PALADIN_BUFF.taunted]: { color: [1, 0.3, 0.2], marker: true },
	[PALADIN_BUFF.barrier]: { color: HOLY, aura: 'glow', options: { count: 36, shape: 'shell' } },
	[PALADIN_BUFF.challenged]: { color: [0.8, 0.85, 1], aura: 'glow' },
	[PALADIN_BUFF.holdingTheLine]: { color: [0.5, 0.7, 1], aura: 'glow', options: { count: 40, shape: 'shell' } },
	[PARTY_ABILITY.vanguardCleave]: { color: [0.9, 0.9, 1], style: 'slam' },
	[PARTY_ABILITY.vanguardChallenge]: { color: [0.8, 0.85, 1], style: 'sonar' },
	[PARTY_ABILITY.rangerPowerShot]: { color: [0.75, 0.9, 1], style: 'missile' },
	[PARTY_ABILITY.rangerTumble]: { color: [0.8, 1, 0.85], trail: true },
	[PARTY_ABILITY.sorceressFireball]: { color: FIRE, style: 'missile', options: { shape: 'ball' } },
	[PARTY_ABILITY.sorceressFireWall]: { color: FIRE, style: 'mark', effects: { zone: { color: FIRE, fx: 'burning-ground' } } },
	[PARTY_ABILITY.priestessMend]: { color: [0.6, 1, 0.6], style: 'burst', fx: 'heal' },
	[PARTY_ABILITY.priestessBarrier]: { color: HOLY, style: 'burst', options: { count: 40, shape: 'shell' } },
	[PARTY_ABILITY.swordsmanShieldBash]: { color: [0.5, 0.7, 1], style: 'burst', fx: 'spark-burst' },
	[PARTY_ABILITY.swordsmanLunge]: { color: [1, 0.35, 0.2], trail: true },
	[PARTY_ABILITY.swordsmanWhirlwind]: { color: [1, 0.35, 0.2], style: 'slam' },
	[PARTY_ABILITY.swordsmanStance]: { color: [0.9, 0.9, 1], style: 'burst', options: { count: 30, shape: 'about' } }
}

/** The ready-made effects the fight plays */
const EFFECTS = [
	'glow',
	'heal',
	'spark-burst',
	'impact-ring',
	'shockwave',
	'sunburst',
	'beam',
	'essence',
	'dust-trail',
	'ground-crack',
	'burning-ground',
	'fire',
	'fireball',
	'explosion',
	'campfire',
	'torch',
	'embers',
	'aura',
	'sparkle'
] as const

// ---- the words over the fight

/** How each word floats: its words, its colour, how big, how it moves, what plays with it where it is said */
interface WordLook {
	text: string | ((stacks?: number) => string)
	color: string
	size?: number
	motion: 'pop' | 'bounce' | 'shake' | 'rise' | 'slam'
	fx?: string
}

const WORDS: Record<PaladinWord, WordLook> = {
	blocked: { text: 'BLOCKED', color: '#cfd8e6', size: 18, motion: 'shake', fx: 'spark-burst' },
	stunned: { text: 'STUNNED', color: '#ffe066', motion: 'bounce' },
	slowed: { text: 'SLOWED', color: '#8fd3ff', motion: 'rise' },
	taunted: { text: 'TAUNTED', color: '#ff6b4a', motion: 'pop' },
	burning: { text: 'BURNING', color: '#ff8a2a', motion: 'rise' },
	knockedBack: { text: 'KNOCKED BACK', color: '#ffffff', motion: 'slam', fx: 'impact-ring' },
	bash: { text: 'BASH!', color: '#ffd27a', size: 18, motion: 'slam', fx: 'spark-burst' },
	zeal: { text: (stacks) => `ZEAL ${stacks ?? ''}/5`, color: '#ffd27a', size: 13, motion: 'rise' },
	zealous: { text: 'ZEAL ×5 — CLEAVE READY', color: '#ffcf4a', size: 18, motion: 'pop', fx: 'sunburst' },
	cleave: { text: 'CLEAVE!', color: '#ffb43a', size: 24, motion: 'slam', fx: 'shockwave' },
	guardian: { text: 'GUARDIAN PROTECTOR', color: '#ffffff', size: 26, motion: 'pop' },
	risen: { text: 'RISEN', color: '#fff4c2', size: 34, motion: 'slam' },
	defensive: { text: '◆ DEFENSIVE', color: '#7fb6ff', size: 18, motion: 'pop', fx: 'impact-ring' },
	aggressive: { text: '✦ AGGRESSIVE', color: '#ff6a4d', size: 18, motion: 'pop', fx: 'embers' }
}

const MOTIONS = {
	pop: [{ rise: 1.6, ease: 'outQuad' }, { pop: { from: 1.8, seconds: 0.25, ease: 'outBack' } }],
	bounce: [{ bounce: { height: 0.7, times: 2, seconds: 0.8 } }],
	shake: [{ rise: 1, ease: 'outQuad' }, { pop: { from: 1.5, seconds: 0.15 } }, { shake: { amount: 6, seconds: 0.35 } }],
	rise: [{ rise: 1.4, ease: 'outQuad' }],
	slam: [{ pop: { from: 2.6, seconds: 0.18, ease: 'outBack' } }, { shake: { amount: 8, seconds: 0.3 } }, { rise: 1.2, ease: 'inQuad' }]
} as const

/** What a word event says, from what floats it */
const wordOf = (input: FloatInput) => {
	const event = input.event as { payload?: { word: PaladinWord; stacks?: number } } | undefined
	return event?.payload
}

/** The float of a word: its look, over the unit it is said of */
function floatWord(input: FloatInput) {
	const said = wordOf(input)
	const look = said && WORDS[said.word]
	if (!look) return null
	return {
		text: typeof look.text === 'function' ? look.text(said.stacks) : look.text,
		style: { color: look.color, size: look.size ?? 15, weight: 800, stroke: { color: 'rgba(0,0,0,0.85)', width: 4 } },
		motion: MOTIONS[look.motion],
		seconds: look.motion === 'slam' ? 1.5 : 1.2,
		at: 'head' as const,
		spread: 18
	}
}

// ---- what plays with the words: the spirit rising, the light, the stance

/** Plays what goes with a word where it is said: its effect, and for the Paladin's fall and rise their clips and light */
function onWord({ id, word }: { id: number; word: PaladinWord }, client: GameClientApi): void {
	const look = WORDS[word]
	if (look?.fx) client.fx.play(look.fx, { on: id, offset: [0, 1.2, 0] })
	if (word === 'guardian') {
		// his body falls (the buff lays him down); out of it, his spirit rises and fades
		void client.ghost(id, { clip: 'ghost_floating_pose', seconds: 5, rise: 5, alpha: 0.5, color: [0.85, 0.92, 1] })
		client.fx.play('beam', { on: id, params: { color: '#fff6d6' } })
	}
	if (word === 'risen') {
		client.renderer.kit.playClip(id, 'stand_up_from_back')
		client.fx.play('sunburst', { on: id, offset: [0, 1, 0], params: { size: 3 } })
		client.fx.play('shockwave', { on: id, params: { size: 2.5 } })
		client.fx.play('beam', { on: id, params: { color: '#fffbe6' } })
	}
}

// ---- the card

/** The units of an owner the client knows, alive, of a type when one is given */
const living = (client: GameClientApi, owner: number, type?: string) =>
	[...client.state.entities.values()].filter(
		(each) => each.owner === owner && each.health > 0 && !each.def.footprint && (!type || each.def.id === type)
	)

/** The swordsman, in whichever stance he is */
const swordsmanOf = (client: GameClientApi) =>
	living(client, PLAYER).find((each) => each.def.id === STANCE.defensive || each.def.id === STANCE.aggressive)

const tuning = defaultTuning()

/** Whether the party is to play itself once charged: the card's switch */
let partyPlayed = true
const switches: ExampleControl[] = (Object.keys(PALADIN_SWITCHES) as PaladinSwitch[]).map((id) =>
	toggle(PALADIN_SWITCHES[id].name, tuning[id], (client, on) => client.session.send(tunePaladin.make({ setting: id, on })), PALADIN_SWITCHES[id].hint)
)

/** The fight on the client's side: what it adds to the game's look, and its example's card */
export const paladinLooks: CategoryLooks = {
	view: (view: GameView<any>) => ({
		...view,
		units: { ...view.units, looks: { ...view.units.looks, ...looks } },
		fx: {
			...view.fx,
			defs: { ...presetFx([...EFFECTS]), ...view.fx?.defs },
			abilities: { ...view.fx?.abilities, looks: { ...view.fx?.abilities?.looks, ...abilityLooks } }
		},
		hud: { ...view.hud, floats: { ...view.hud?.floats, [paladinWord.id]: floatWord } },
		on: [...(Array.isArray(view.on) ? view.on : []), viewListener(paladinWord, onWord)]
	}),
	looks: {
		'showcase-paladin': {
			controls: [
				button(
					'Charge!',
					(client) => client.session.send(paladinCharge.make({ played: partyPlayed })),
					'Sends the party at Sir Aldric: from there they fight on their own, unless you lead them (below)'
				),
				button(
					'Start the fight again',
					(client) => client.session.send(paladinReset.make({})),
					'Everyone back where they began, the fires out, the sky at dusk; his switches kept'
				),
				toggle(
					'The party plays itself',
					true,
					(client, on) => {
						partyPlayed = on
						client.session.send(partyPlays.make({ on }))
					},
					'Off, the party waits on your orders: select them and lead them'
				),
				button(
					'Swordsman: change stance',
					(client) => {
						const swordsman = swordsmanOf(client)
						if (swordsman)
							client.session.send({
								type: 'cast',
								entities: [swordsman.id],
								ability: PARTY_ABILITY.swordsmanStance,
								point: { x: swordsman.pos.x, z: swordsman.pos.z }
							} as never)
					},
					'Defensive: shield up, slower, blocking, hard to hurt, facing his foe whichever way he walks. Aggressive: quick, hitting hard, healing by it'
				),
				readout(
					'Sir Aldric',
					(client) => {
						const [paladin] = living(client, ENEMY, PALADIN_UNIT.showcasePaladin)
						if (!paladin) return 'fallen for good'
						const buffs = paladin.state.buffs ?? []
						const state = buffs.includes(PALADIN_BUFF.fallen)
							? ' · down…'
							: buffs.includes(PALADIN_BUFF.hallowed)
								? ' · risen'
								: buffs.includes(PALADIN_BUFF.zealous)
									? ' · cleave ready'
									: ''
						return `${Math.round((paladin.health / paladin.maxHealth) * 100)}%${state}`
					},
					'His health, and what he is up to: down (Guardian Protector), risen, a cleave ready (Zeal)'
				),
				readout(
					'Party · swordsman',
					(client) => {
						const swordsman = swordsmanOf(client)
						const stance = !swordsman ? 'fallen' : swordsman.def.id === STANCE.defensive ? 'defensive' : 'aggressive'
						return `${living(client, PLAYER).length} · ${stance}`
					},
					'The party left standing, and the swordsman’s stance'
				),
				...switches
			],
			ready: (client) => {
				shown = client
				saySoWhereMissing(client.root)
				client.camera.setLimits({ max: 90 })
				// from the glade's south, looking north past the Paladin, up the road to the city
				client.camera.setPose({ x: ARENA.x, z: ARENA.z - 6, distance: 34, yaw: 0, pitch: 0.75 })
				return () => (shown = undefined)
			}
		}
	}
}
