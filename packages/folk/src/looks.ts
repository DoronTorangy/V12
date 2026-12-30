/**
 * How the folk look (`public/models/folk`): their models, what they hold, how they attack and bleed. What each holds, when its
 * blows land, how fast its walk goes and where its shots leave from are the art's own, written beside its scripts as they
 * make the models (`folk.json`, by `art/build.py`); what they are in the rules is in `roster.ts`, what flies
 * and bursts in `effects.ts`
 */
import type {
	AttackLook,
	BloodLook,
	DamagedStage,
	EntityView,
	ModelDef,
	ModelHangs,
	PointDef,
	ShotDef,
	ShotSpin,
	UnitLook,
	UnseenLook
} from '@v12-engine/client'
import type { EffectName } from './effects'
import told from './acting.json'
import { unburied as gotUp } from './dead/unburied'
import art from './folk.json'
import { FIGHTERS, FOLK, type Folk, person, type Race, type Townsfolk, wearing } from './roster'
import { AMBER_HALO, halo, inState, statesOf } from './states'

type Rgb = [number, number, number]
interface Gear {
	team: boolean
	/** How far it goes over the grip */
	long: number
	/** The far end of it, from the grip: a muzzle, a staff's tip */
	tip?: [number, number, number]
}
const gear = art.gear as unknown as Record<string, Gear>
const file = (name: string) => `folk/${name}.glb`
/** The files of all they hold */
const things = new Set(Object.keys(gear).map(file))

// ---- what they shoot, and what their blows do

interface Way {
	/** What flies: a thing of theirs (`gear`), or an effect alone */
	model?: string
	size?: number
	arc?: number
	/** How it turns over on its way */
	spin?: ShotSpin
	/** The effect it carries, the one it leaves with, the one it lands with */
	flies?: EffectName
	leaves?: EffectName
	lands: EffectName
	/** The clip of a hard blow */
	crit?: string
	/** The streak behind its blade */
	trail?: Rgb
}
const STEEL: Rgb = [1, 0.95, 0.86]
const WATER: Rgb = [0.55, 0.9, 1]
const FIRE: Rgb = [1, 0.62, 0.2]
const WIND: Rgb = [1, 0.92, 0.6]
const MOON: Rgb = [0.9, 0.84, 1]
const DUSK: Rgb = [0.8, 0.55, 1]
/** The amber of their eyes, and the cold fire of the great ones */
const EMBER: Rgb = [1, 0.64, 0.15]
const PALE: Rgb = [0.81, 0.9, 1]
const tool: Way = { lands: 'cut-steel', trail: STEEL }

const WAYS: Record<Folk, Way> = {
	// Brinehold
	netmender: tool,
	shoalguard: { lands: 'cut-water', trail: WATER, crit: 'Melee_2H_Attack_Slice' },
	barbcaster: { model: 'harpoon_shot', size: 1.25, arc: 0.04, flies: 'streak-water', leaves: 'muzzle-harpoon', lands: 'hit-steel' },
	reefpiker: { lands: 'cut-water', trail: WATER },
	pearlseer: { flies: 'orb-water', leaves: 'spark-water', lands: 'hit-water' },
	conchbreaker: {
		model: 'pearl_shot',
		size: 0.55,
		arc: 0.4,
		spin: { tumble: 1.6 },
		flies: 'streak-shell',
		leaves: 'muzzle-conch',
		lands: 'blast-water'
	},
	brinewing: { flies: 'orb-water', leaves: 'spark-water', lands: 'hit-water' },
	clawtide: { lands: 'thud-water', trail: WATER },
	deepcaller: { flies: 'orb-deep', leaves: 'spark-water', lands: 'hit-water' },
	harborshell: { lands: 'thud-water' },
	tidesworn: { lands: 'thud-water', trail: WATER },
	krakenbride: { flies: 'orb-deep', leaves: 'spark-water', lands: 'hit-water' },
	whalebane: { model: 'lance_shot', size: 2.65, arc: 0.06, flies: 'streak-lance', lands: 'iron-hit' },
	krakenarm: { lands: 'thud-water' },
	// Coldforge
	ashraker: tool,
	shardrunner: { lands: 'cut-slag', trail: FIRE },
	slagbarrel: { flies: 'streak-buck', leaves: 'muzzle-slag', lands: 'hit-slag' },
	embermaw: { flies: 'orb-breath', leaves: 'spark-slag', lands: 'hit-slag' },
	emberwright: { flies: 'orb-slag', leaves: 'spark-slag', lands: 'hit-slag' },
	kilnhurler: { model: 'slag_shot', size: 1, arc: 0.45, flies: 'streak-slag', leaves: 'spark-slag', lands: 'blast-slag' },
	slagdrifter: { model: 'bomb_shot', size: 0.55, arc: 0, spin: { tumble: 1.2 }, flies: 'streak-slag', leaves: 'spark-slag', lands: 'blast-pour' },
	kilnback: { lands: 'thud-slag', trail: FIRE },
	glazewarden: { lands: 'thud-slag', trail: FIRE, crit: 'Melee_2H_Attack_Slice' },
	pyrecantor: { flies: 'orb-slag', leaves: 'spark-slag', lands: 'hit-slag' },
	cinderhart: { lands: 'thud-slag', trail: FIRE },
	glazemother: { lands: 'thud-slag', trail: STEEL, crit: 'Melee_2H_Attack_Slice' },
	fusewick: { model: 'rocket_shot', size: 1.45, arc: 0.3, spin: { roll: 0.8 }, flies: 'streak-slag', leaves: 'muzzle-slag', lands: 'blast-slag' },
	// Windhollow
	flockhand: tool,
	gustcleaver: { lands: 'cut-storm', trail: WIND, crit: 'Melee_2H_Attack_Slice' },
	kitelancer: { model: 'gale_shot', size: 1.7, arc: 0.1, flies: 'streak-storm', lands: 'hit-steel' },
	hawkflint: { flies: 'streak-ball', leaves: 'muzzle-steel', lands: 'hit-steel' },
	drumcaller: { flies: 'orb-storm', leaves: 'spark-storm', lands: 'hit-storm' },
	cragtalon: { model: 'ring_shot', size: 0.8, arc: 0.03, spin: { whirl: 3 }, flies: 'streak-storm', lands: 'cut-storm' },
	boltwain: { model: 'bolt_shot', size: 2.3, arc: 0.06, spin: { roll: 1 }, flies: 'streak-storm', leaves: 'twang-steel', lands: 'blast-bolt' },
	thunderram: { lands: 'thud-storm' },
	hornrider: { lands: 'cut-storm', trail: WIND },
	hornrider_hessa: { lands: 'cut-storm', trail: WIND, crit: 'Melee_1H_Attack_Slice_Diagonal' },
	hornrider_kell: { lands: 'cut-storm', trail: WIND },
	kell: { lands: 'cut-storm', trail: WIND },
	stormroc: { flies: 'orb-storm', leaves: 'spark-storm', lands: 'hit-bolt' },
	galesinger: { flies: 'orb-storm', leaves: 'spark-storm', lands: 'hit-storm' },
	stormshepherd: { flies: 'orb-storm', leaves: 'spark-storm', lands: 'hit-bolt' },
	skyquiver: { model: 'kite_shot', size: 2.35, arc: 0.03, flies: 'streak-storm', leaves: 'twang-steel', lands: 'hit-steel' },
	herdfather: { lands: 'thud-storm', trail: WIND },
	// Mothveil
	silkspinner: tool,
	gloomstitch: { lands: 'cut-moon', trail: DUSK },
	duskneedle: { model: 'needle_shot', size: 1.05, arc: 0.03, flies: 'streak-moon', leaves: 'twang-moon', lands: 'hit-arrow' },
	veildancer: { lands: 'cut-moon', trail: MOON },
	lampkeeper: { flies: 'orb-moon', leaves: 'spark-moon', lands: 'hit-moon' },
	lullwing: { flies: 'orb-dream', leaves: 'spark-moon', lands: 'hit-moon' },
	sporelobber: { model: 'spore_shot', size: 0.7, arc: 0.45, spin: { tumble: 1 }, flies: 'streak-spore', leaves: 'spark-moon', lands: 'blast-spore' },
	thornmantle: { lands: 'cut-moon', trail: [1, 0.6, 0.85] },
	hushweaver: { flies: 'orb-dream', leaves: 'spark-moon', lands: 'hit-moon' },
	gloomstag: { lands: 'thud-moon' },
	palewing: { lands: 'cut-moon', trail: MOON },
	silkreaver: { lands: 'cut-moon', trail: [1, 0.35, 0.5] },
	duskregent: { flies: 'orb-dream', leaves: 'spark-moon', lands: 'hit-moon' },
	// Dreadmourn
	marrowhand: tool,
	fleshhook: { lands: 'cut-amber', trail: EMBER },
	spitejaw: { flies: 'orb-bile', leaves: 'spark-bile', lands: 'hit-bile' },
	liarmouth: { flies: 'orb-amber', leaves: 'spark-amber', lands: 'hit-amber' },
	bonewright: { flies: 'orb-cold', leaves: 'spark-cold', lands: 'hit-cold' },
	goreram: { lands: 'thud-amber' },
	skinwing: { flies: 'orb-bile', lands: 'cut-amber' },
	dreadhulk: { lands: 'thud-cold', trail: PALE },
	painchoir: { flies: 'orb-amber', leaves: 'spark-amber', lands: 'hit-amber' },
	promisebound: { lands: 'cut-cold', trail: PALE },
	skarneth: { flies: 'orb-cold', leaves: 'spark-cold', lands: 'hit-cold', trail: PALE },
	motherrend: { lands: 'cut-amber', trail: EMBER },
	aldrec: { lands: 'thud-cold', trail: PALE },
	rendling: { lands: 'cut-amber', trail: EMBER }
}

// ---- blood

/** What runs in each race: red in the two of flesh, slag in the kilns’ own, a green light in the moths’, black with a glow in it in the dead */
const BLOOD: Record<Race, BloodLook> = {
	brinehold: { color: [0.5, 0.02, 0.05], amount: 16, pool: 0.6, spray: 'blood-red' satisfies EffectName },
	coldforge: { color: [1, 0.36, 0.04], amount: 14, pool: 0.5, seconds: 10, spray: 'blood-slag' satisfies EffectName },
	windhollow: { color: [0.52, 0.03, 0.02], amount: 16, pool: 0.6, spray: 'blood-red' satisfies EffectName },
	mothveil: { color: [0.36, 0.95, 0.3], amount: 16, pool: 0.6, spray: 'blood-moth' satisfies EffectName },
	dreadmourn: { color: [0.05, 0.035, 0.03], amount: 16, pool: 0.65, spray: 'blood-dread' satisfies EffectName }
}
/** Wood, shell and brass: nothing in them to spill */
const HOLLOW: ReadonlySet<string> = new Set<Folk>(['conchbreaker', 'boltwain'])

// ---- their faces

/** What is behind the living face of each race: its land, painted as it is in the pictures (`art/icons/ideas/faces.py`); a game may lay its own there (`--ground-<race>`) */
const SKIES: Record<Race, string> = {
	brinehold: 'var(--ground-brinehold, center / cover no-repeat url("images/icons/lands/brinehold.webp"))',
	coldforge: 'var(--ground-coldforge, center / cover no-repeat url("images/icons/lands/coldforge.webp"))',
	windhollow: 'var(--ground-windhollow, center / cover no-repeat url("images/icons/lands/windhollow.webp"))',
	mothveil: 'var(--ground-mothveil, center / cover no-repeat url("images/icons/lands/mothveil.webp"))',
	dreadmourn: 'var(--ground-dreadmourn, center / cover no-repeat url("images/icons/lands/dreadmourn.webp"))'
}

// ---- what comes off them as they die

/** Of each race, and of those who are made otherwise */
const DIES: Record<Race, EffectName> = {
	brinehold: 'dies-salt',
	coldforge: 'dies-kiln',
	windhollow: 'dies-wind',
	mothveil: 'dies-moth',
	dreadmourn: 'dies-dread'
}
const DIES_ITS_WAY: Partial<Record<Folk, EffectName>> = {
	clawtide: 'dies-crab',
	harborshell: 'dies-tortoise',
	conchbreaker: 'dies-conch',
	kilnback: 'lastfire',
	kilnhurler: 'dies-engine',
	boltwain: 'dies-wain',
	cragtalon: 'dies-vulture',
	thunderram: 'dies-ram',
	hornrider: 'dies-ram',
	hornrider_hessa: 'dies-ram',
	hornrider_kell: 'dies-ram',
	veildancer: 'dies-dancer',
	palewing: 'dies-palewing',
	glazemother: 'dies-jar',
	herdfather: 'dies-ram',
	silkreaver: 'dies-brood',
	duskregent: 'dies-mirror',
	krakenarm: 'dies-arm',
	sporelobber: 'dies-spore',
	gloomstag: 'dies-stag',
	goreram: 'dies-goreram',
	dreadhulk: 'dies-dreadhulk',
	painchoir: 'dies-painchoir',
	skarneth: 'dies-great',
	motherrend: 'dies-great',
	aldrec: 'dies-great'
}
/** Those who die in the air: struck, on their way down, and where they come down (`DROP_TIME` of the client: 0.75 s) */
const FALLS: Partial<Record<Folk, { fx: (EffectName | { fx: EffectName; delay: number })[] }>> = {
	brinewing: { fx: ['dies-ray', { fx: 'lands-ray', delay: 0.75 }] },
	slagdrifter: { fx: ['dies-bag', { fx: 'lands-bag', delay: 0.75 }] },
	stormroc: { fx: ['dies-roc', { fx: 'falls-roc', delay: 0.35 }, { fx: 'lands-roc', delay: 0.75 }] },
	lullwing: { fx: ['dies-lullwing', { fx: 'falls-lullwing', delay: 0.35 }, { fx: 'lands-lullwing', delay: 0.75 }] },
	skinwing: { fx: ['dies-skinwing', { fx: 'lands-skinwing', delay: 0.75 }] }
}

// ---- what they are made of

/** What comes off whoever is made of smoke or burns cold, all the time (`effects/bodies.ts`), and where on its model */
const BODIES: Partial<Record<Folk, readonly (readonly [EffectName, string?])[]>> = {
	fleshhook: [['smoke-body', 'hips']],
	liarmouth: [['smoke-body', 'hips']],
	painchoir: [['choir-breath', 'hips']],
	goreram: [['smoke-wide', 'hips']],
	skinwing: [['smoke-high', 'hips']],
	rendling: [['smoke-small', 'hips']],
	dreadhulk: [['crown-cold', 'head']],
	motherrend: [
		['crown-cold', 'head'],
		['smoke-wide', 'hips']
	],
	skarneth: [['crown-cold', 'head']],
	aldrec: [['runs-off', 'hips']]
}
/** As stages of being hurt that are on from the first, so they stop as it falls */
const gives = (id: Folk): readonly DamagedStage[] | undefined => BODIES[id]?.map(([fx, at]) => ({ below: 2, fx, at }))

/** Black on black ground: a pale edge of light tells them from it. What is smoke in their files is blended, and what shines in them has a halo */
const DREAD: Pick<ModelDef, 'glow' | 'material'> = {
	// (more than this and the amber goes white)
	glow: halo(0.4),
	// (what burns in them glows in its own colour: a white halo made salmon of it. The pale fire, of the smoke, keeps its own)
	material: {
		'*': { rim: { color: [0.66, 0.78, 1], strength: 0.45, width: 0.32 } },
		lit: { emissive: AMBER_HALO },
		torn: { emissive: AMBER_HALO },
		smoke: { soft: true }
	}
}

// ---- their models

/** The bottom row of a picture of theirs is all that takes the owner's colour, on them and on what they hold */
const TEAM = Array.from({ length: 8 }, (_, x): [number, number] => [x, 3])

/** The races whose owner's colour is painted as old as the rest of them (`art/LOOK.md`): what is dirty or burnt under it shows through */
const WORN: ReadonlySet<string> = new Set(['brinehold', 'coldforge', 'dreadmourn', 'mothveil', 'windhollow'])

/** Those with no hand at all: where their spells gather */
const HANDLESS: Partial<Record<Folk, string>> = { harborshell: 'head', thunderram: 'head', gloomstag: 'head', krakenarm: 'coil6' }

/** Where its shots leave from, and where its spells gather: a joint of its own, else the far end of what it holds, else the hand that throws or casts */
function launch(id: Folk): PointDef {
	const made = person(id)
	if (made.muzzle) return made.muzzle
	const held = made.hold.find(({ src }) => gear[src].tip)
	if (held) return { at: held.at, offset: gear[held.src].tip }
	return { at: made.hold[0]?.at ?? HANDLESS[wearing(id)] ?? 'handslot.r' }
}

/** The far end of what it strikes with, where a streak is drawn behind it: of the longest thing it holds, or its bare hand */
function edge(id: Folk): PointDef {
	const [longest] = [...person(id).hold].sort((one, other) => gear[other.src].long - gear[one.src].long)
	return longest && gear[longest.src].long > 0.6 ? { at: longest.at, offset: [0, gear[longest.src].long * 0.94, 0] } : launch(id)
}

/** The clips it strikes with: of whose model it is drawn with */
const swings = (id: Folk) => FIGHTERS[wearing(id)].clips

/** How hair swings: long and loose, before the ears, a beard (short of play, or it hides who speaks), a plait (heavy, the wind has little of it) */
const LOOSE = { swing: 1.25, damping: 0.2, air: 1.4 }
const TRESS = { swing: 2.1, damping: 0.24, air: 0.7, bends: 24 }
const BEARD = { swing: 2.3, damping: 0.3, air: 0.45, bends: 18 }
const PLAIT = { swing: 1.5, damping: 0.2, air: 0.4, bends: 40 }

/** What hair is kept out of: the neck, the chest, the shoulders */
const BODY: ModelHangs['off'] = [
	['neck', 'head', 0.1],
	['chest', 'neck', 0.15],
	['chest', 'upperarm.l', 0.12],
	['chest', 'upperarm.r', 0.12]
]

/**
 * Whose hair swings by itself (`ModelDef.hangs`), by the joints it was given for that (`Hair.hang` and `along` in `art/heads/hair.py`): `mane*`
 * down the back, `tress*` before the ears, `beard*` from the jaw
 */
const HAIR: Partial<Record<Folk, ModelHangs>> = {
	cinderhart: { joints: { 'mane*': LOOSE, 'tress*': TRESS }, off: BODY },
	glazemother: { joints: { 'loose*': TRESS }, off: BODY },
	tidesworn: { joints: { 'mane*': LOOSE, 'beard*': BEARD }, off: BODY },
	krakenbride: { joints: { 'mane*': { ...LOOSE, air: 0.7 } }, off: BODY },
	whalebane: { joints: { 'mane*': { ...LOOSE, swing: 1.7 }, 'beard*': BEARD }, off: BODY },
	stormshepherd: { joints: { 'mane*': LOOSE, 'beard*': BEARD }, off: BODY },
	skyquiver: { joints: { 'fringe*': TRESS, 'plait*': PLAIT, 'side*': PLAIT }, off: BODY },
	herdfather: { joints: { 'mane*': { ...LOOSE, swing: 1.5 }, 'beard*': { ...BEARD, swing: 1.7 } }, off: BODY },
	galesinger: { joints: { 'plait*': PLAIT }, off: BODY },
	duskregent: { joints: { 'thread*': { ...TRESS, air: 1.6 } }, off: BODY },
	palewing: { joints: { 'mane*': LOOSE, 'tress*': TRESS }, off: BODY },
	motherrend: { joints: { 'hair*': { ...LOOSE, air: 0.8 } }, off: BODY },
	aldrec: { joints: { 'mane*': LOOSE, 'beard*': BEARD }, off: BODY }
}

/** Its model: what it holds in its hands (each a model of its own), and the marks of its clips, as shares of them */
function model(id: Folk): ModelDef {
	const made = person(id)
	return {
		src: file(wearing(id)),
		scale: FIGHTERS[id].size,
		hold: made.hold.map(({ src, at }) => ({ src: file(src), at, ...(gear[src].team && { team: TEAM }) })),
		stride: made.clips.Running_A.stride,
		animations: { attack: swings(id)[0] },
		clips: {
			// (each at its own place in it, so that a crowd does not look round all at once)
			Idle_A: { scatter: true },
			...Object.fromEntries(
				Object.entries(made.clips).flatMap(([name, clip]) =>
					clip.marks ? [[name, { marks: clip.marks.map((mark) => ({ name: mark.name, at: mark.at / clip.seconds })) }]] : []
				)
			)
		},
		points: { launch: launch(id), edge: edge(id) },
		team: TEAM,
		hangs: HAIR[wearing(id)],
		...(made.race === 'dreadmourn' && DREAD),
		// (what burns in the cracks of them is painted as light: `art/kiln.py`, `burns`)
		...(made.race === 'coldforge' && { glow: halo(1) }),
		// (the drowned light they carry: `drowned_light` in `art/brine.py`)
		...(made.race === 'brinehold' && { glow: halo(1) }),
		...(WORN.has(made.race) && { teamWorn: 1 })
	}
}

/** What it holds in a state: a thing that has a model of its own for it (`ember_brand_laststand`), the rest as always */
function inHands({ hold }: ModelDef, state: string): Partial<ModelDef> {
	return {
		hold: hold?.map((held) => {
			const own = held.src.replace('.glb', `_${state}.glb`)
			return things.has(own) ? { ...held, src: own } : held
		})
	}
}

/**
 * The states it has a model of its own for (`states.ts`), each by its name: for whoever is told to stand in one (`setState`, an entity's `look`, a
 * film's `acting`). With none said it is drawn as always: none of them is in the `mix`
 */
function inStates(id: Folk | Townsfolk, usual: ModelDef): Pick<UnitLook, 'looks' | 'mix'> {
	const states = statesOf(id)
	return states.length
		? {
				looks: Object.fromEntries(
					states.map((state) => [state, state === 'unburied' ? risen(id as Folk, usual) : inState(usual, id, state, inHands(usual, state))])
				),
				mix: []
			}
		: {}
}

// ---- the Unburied

/** Who has the clips of the dead (`art/acts/dead.py`), and how fast their feet go in them */
const deadStrides = told.strides as Readonly<Record<string, Readonly<Record<string, number>> | undefined>>

/** Whose face has to be seen when they come back (chapter 3): they stand as they stood, and go as the dead go */
const HIMSELF: ReadonlySet<string> = new Set(['kell'])

/** The clips they get up by (`risen.ts`): those with legs one of three, riders, birds and the rest the one of `art/rise.py` */
const GETS_UP = ['Rise_Dead_1', 'Rise_Dead_2', 'Rise_Dead_3', 'Rise']

/** Its model once it has got up again (`art/unburied.py`): torn, drained, lit from within, going as the dead go */
function risen(id: Folk, usual: ModelDef): ModelDef {
	const gait = deadStrides[wearing(id)]
	const torn = statesOf(wearing(id)).includes('unburied')
	const legs = gait?.Running_Dead !== undefined
	const goes: Partial<ModelDef> = {
		...((legs || torn) && { clipsFile: `folk/${wearing(id)}.dead.glb` }),
		...(legs && {
			stride: gait.Running_Dead,
			// (they are ordered about at two and three cells a second: their shuffle, a third of one, is for the films)
			animations: { ...usual.animations, ...(!HIMSELF.has(wearing(id)) && { idle: 'Idle_Dead' }), walk: 'Running_Dead' }
		}),
		// (they lie in the first frame of it already: nothing goes over into it from how they stand)
		blends: [...(usual.blends ?? []), ...GETS_UP.map((to) => ({ to, seconds: 0 }))]
	}
	// (who has no torn model yet goes as the dead go in their own)
	return torn ? inState(usual, wearing(id), 'unburied', goes) : { ...usual, ...goes }
}

/** What the heroes set down (`heroes.ts`, `setDown`) */
export const setDownLooks: Record<string, UnitLook> = {
	kilnwall: {
		height: 1.7,
		model: { src: file('kiln_wall'), scale: 1 },
		blood: false,
		shapes: [{ shape: 'box', size: [1.1, 1.3, 0.5], offset: [0, 0.65, 0], color: [0.65, 0.3, 0.2] }]
	},
	// (its fuse burns for as long as it stands, whatever its health: under more than all of it)
	powderkeg: {
		height: 1,
		model: { src: file('powder_keg'), scale: 1.1 },
		blood: false,
		damaged: [{ below: 2, fx: 'fuse-burns' satisfies EffectName }],
		shapes: [{ shape: 'box', size: [0.5, 0.6, 0.5], offset: [0, 0.3, 0], color: [0.55, 0.25, 0.18] }]
	}
}

/** One of the townsfolk's own model, at rest and on the move */
function townModel(id: string): ModelDef {
	const made = (art.town as Record<string, { clips: { Running_A: { stride: number } } }>)[id]
	return { src: file(id), scale: 1, stride: made.clips.Running_A.stride, clips: { Idle_A: { scatter: true } } }
}

/**
 * Who lives there and cannot fight (`art/townsfolk.py`): three children and a mother of the kilns, three from the harbour.
 * and a horse of the steppe with nobody on it (`art/riders.py`). In no roster, and in nobody's colour: a mission puts them on its map (`townsfolk` in `roster.ts`), or stands them in a cinematic. Beside the usual
 * clips they have `Cower`; the mother sits in her `Idle_A`, and `Stand` is how she waits on her feet
 */
export const townLooks = Object.fromEntries(
	Object.entries(art.town).map(([id, made]): [string, UnitLook] => [
		id,
		{
			height: made.height + 0.25,
			model: townModel(id),
			...inStates(id as Townsfolk, townModel(id)),
			portrait: { picture: `images/folk/${id}.webp`, background: SKIES[made.race as Race] },
			blood: BLOOD[made.race as Race],
			...(id === 'steppehorse' && { death: { corpse: { lie: 3.2, fade: 1.6 }, remains: { model: file(`${id}.bones`), time: 9, fade: 2.5 } } }),
			shapes: [{ shape: 'box', size: [0.4, made.height, 0.35], offset: [0, made.height / 2, 0], color: [0.6, 0.42, 0.34] }]
		}
	])
) as Record<Townsfolk, UnitLook>

/**
 * How one of the folk fades that its enemies cannot see: the Mothveil on the move, anyone under a veil of theirs. The
 * moon's pale violet on its edges, for its own side to find it by, and moth dust off it as it goes and as it comes back
 */
const VEILED: UnseenLook = { opacity: 0.65, rim: { color: [0.82, 0.74, 1], strength: 0.85 }, fx: 'veil-dust' satisfies EffectName }

const folkLooks = Object.fromEntries(
	FOLK.map((id): [Folk, UnitLook] => {
		const [way, made, fights, usual] = [WAYS[id], person(id), FIGHTERS[id], model(id)]
		const stated = inStates(id, usual)
		const unburied = stated.looks?.unburied ?? (made.race === 'dreadmourn' ? undefined : risen(id, usual))
		const shot: ShotDef | undefined = fights.shot
			? { ...(way.model && { model: file(way.model) }), size: way.size, arc: way.arc, spin: way.spin, fx: way.flies, impact: way.lands }
			: undefined
		const attack: AttackLook = {
			clip: swings(id),
			order: 'random',
			...(way.crit && { crit: way.crit }),
			...(shot ? { shot } : { impact: way.lands }),
			...(way.leaves && { launch: way.leaves }),
			...(way.trail && { trail: { color: way.trail, width: 0.2 } })
		}
		return [
			id,
			{
				height: made.height * fights.size + 0.35,
				...(fights.flying && { altitude: 1.5 }),
				model: usual,
				...stated,
				// (whoever fell and got up again: `dead/unburied.ts`)
				...(unburied && { modelFor: (entity: EntityView) => (entity.state.components?.[gotUp.id] ? unburied : undefined) }),
				// (its face for the HUD: `art/icons/ideas/faces.py`; live, before the same land)
				portrait: { picture: `images/folk/${wearing(id)}.webp`, background: SKIES[made.race] },
				attacks: [attack],
				blood: HOLLOW.has(id) ? false : BLOOD[made.race],
				unseen: VEILED,
				...(BODIES[id] && { damaged: gives(id) }),
				// (the body lies, then fades off its own bones, which lie a while longer: `art/remains.py`)
				death: {
					...(FALLS[id] ?? { fx: DIES_ITS_WAY[id] ?? DIES[made.race] }),
					corpse: { lie: 3.2, fade: 1.6 },
					remains: { model: file(`${wearing(id)}.bones`), time: 9, fade: 2.5 }
				},
				shapes: [
					{ shape: 'box', size: [0.62, 1, 0.42], offset: [0, 0.5, 0], color: 'team' },
					{ shape: 'sphere', size: [0.42, 0.42, 0.42], offset: [0, 1.22, 0], color: [0.75, 0.77, 0.8] }
				]
			}
		]
	})
) as Record<Folk, UnitLook>

/** How every one of them looks: who fights, and who lives there */
export const looks = { ...folkLooks, ...townLooks }
