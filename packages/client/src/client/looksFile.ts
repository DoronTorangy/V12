import type { RallyFlagLook } from './render/unitAppearance'
import type { EntitySounds, Voice } from './sounds'
import { defineViewFile } from './files/viewFile'
import type { GameView } from './view'
import type {
	AttackLook,
	CastLook,
	ModelLightDef,
	AnimationKind,
	BlendDef,
	ClipDef,
	ConstructionLook,
	DamagedStage,
	DeathDef,
	MaterialDef,
	ModelDef,
	ModelGlow,
	PointDef,
	UnitLook,
	UnitLooks
} from './looks'
import { isAnimationFile } from './looks'
import type { PortraitLook } from './cinematics/portrait'

/**
 * What a unit type looks like, as data: the part of a `UnitLook` the editor's model setup writes, in a game's
 * `looks.json` next to its code. The game's view spreads the file into its looks (`layLooks`): what the file
 * says of a field is laid over the code's, and code still says the rest
 *
 * @beta
 */
export interface LooksEntry {
	/** Where the health bar goes */
	height?: number
	/** How high above the ground it flies */
	altitude?: number
	/** The model the entry replaces the look's own with, as data */
	model?: ModelDef
	/** How it dies, as data (the Model view's Death tab): over the code's `death` and `onDeath` */
	death?: DeathDef
	/** How it goes up, as data (the Model view's Going up tab): over the code's `construction` */
	construction?: ConstructionLook
	/** How it looks as it is hurt, as data (the Model view's Damage tab): over the code's `damaged` */
	damaged?: DamagedStage[]
	/** A building's own rally flag, as data (the Model view's Rally flag tab): over the view's, `false` none */
	rallyFlag?: RallyFlagLook | false
	/**
	 * Far off, drawn as copies of one mesh (`UnitLook.baked`: `{ near }`, a skeleton of its own within so many cells and in view),
	 * or with its own skeleton always (`false`); left out, as the game has it (`GameView.units.baked`). Set up as a unit writes it
	 */
	baked?: boolean | { near?: number }
	/**
	 * How it is drawn by its distance, as data (`UnitLook.detail`): levels with the part of its triangles each keeps, from
	 * how far (or under how many pixels tall) it is drawn so. `[{}]` for at full always. Left out, as the game and the
	 * map say. Set up as a unit writes it
	 */
	detail?: { ratio?: number; from?: number; under?: number; draw?: 'none' | 'impostor' }[]
	/**
	 * Its picture, by its path in `icons/` (the Model view's Icon tab): over the view's `hud.icons.units`, what the card,
	 * the tiles of a group and the selection show of it (campaign plan RC4)
	 */
	icon?: string
	/**
	 * Its portrait (the Model view's Portrait tab): its picture where one is shown bigger than its icon (the heroes' row, a
	 * hero's panel; `picture`, by its path in `icons/`: its icon when left out), and its live portrait's model, framing,
	 * light and clips (`PortraitLook`), over the code's `UnitLook.portrait` field by field
	 */
	portrait?: PortraitLook
	/** What it sounds like, by the names of the sounds (the Model view's Sounds tab): over the view's `sounds.types`, field by field */
	sounds?: LooksSounds
	/**
	 * How each of its attacks looks, by place (`AttackLook`, the Model view's Attack tab): its clips, how fast, what it
	 * shoots, its effects and sounds, as data. Each over the code's attack of the same place, field by field
	 */
	attacks?: AttackLook[]
	/**
	 * How it casts each ability, by the ability's id (`CastLook`, the Model view's Attack tab): over the code's
	 * (`UnitLook.casts`, the ability's own `AbilityLook.cast`) field by field
	 */
	casts?: Record<string, CastLook>
}

/**
 * What a unit type sounds like as data (`LooksEntry.sounds`): an `EntitySounds` with no code in it, its lines by name
 *
 * @beta
 */
export type LooksSounds = Omit<EntitySounds, 'voice'> & { voice?: Omit<Voice, 'respond'> }

/**
 * The sounds a type has, as the Model view's Sounds tab lists them: what they are for, and a word on each
 *
 * @beta
 */
export const SOUND_FIELDS: readonly { key: keyof Omit<EntitySounds, 'voice'> | `voice.${'move' | 'attack' | 'death'}`; label: string }[] = [
	{ key: 'select', label: 'Selected' },
	{ key: 'order', label: 'Given an order' },
	{ key: 'attack', label: 'Attacks' },
	{ key: 'hit', label: 'Its blow lands' },
	{ key: 'death', label: 'Dies' },
	{ key: 'voice.move', label: 'Says, sent somewhere' },
	{ key: 'voice.attack', label: 'Says, told to attack' },
	{ key: 'voice.death', label: 'Says, as it dies' }
]

/**
 * A game's `looks.json`: what unit types look like, by their id
 *
 * @beta
 */
export type LooksFile = Record<string, LooksEntry>

const ANIMATION_KINDS: readonly AnimationKind[] = ['idle', 'walk', 'attack', 'cast', 'channel', 'work', 'death', 'sleep']
const ID = /^[a-z0-9][a-z0-9_.-]*$/i

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const finite = (value: unknown, what: string): number => {
	if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${what} is a number`)
	return value
}
const text = (value: unknown, what: string): string => {
	if (typeof value !== 'string' || !value) throw new Error(`${what} is a name`)
	return value
}
const names = (value: unknown, what: string, mayBeEmpty = false): Record<string, string> => {
	if (!isObject(value)) throw new Error(`${what} is names by what they are for`)
	return Object.fromEntries(Object.entries(value).map(([key, name]) => [key, mayBeEmpty && name === '' ? '' : text(name, `${what}.${key}`)]))
}

/** A model as data, with nothing in it that is not of a `ModelDef`. Throws on what is wrong */
function readModel(data: unknown, what: string): ModelDef {
	if (!isObject(data)) throw new Error(`${what} is a model`)
	const src = text(data.src, `${what}.src`)
	if (src.includes('..') || src.startsWith('/') || !src.toLowerCase().endsWith('.glb')) throw new Error(`${what}.src is a GLB in models/`)
	const model: ModelDef = { src, scale: finite(data.scale ?? 1, `${what}.scale`) }
	if (data.node !== undefined) model.node = text(data.node, `${what}.node`)
	if (data.turn !== undefined) model.turn = finite(data.turn, `${what}.turn`)
	if (data.up !== undefined) {
		if (data.up !== 'y' && data.up !== 'z') throw new Error(`${what}.up is 'y' or 'z'`)
		model.up = data.up
	}
	if (data.hide !== undefined) {
		if (!Array.isArray(data.hide)) throw new Error(`${what}.hide is a list of meshes`)
		model.hide = data.hide.map((name, i) => text(name, `${what}.hide[${i}]`))
	}
	if (data.team !== undefined) {
		if (!Array.isArray(data.team)) throw new Error(`${what}.team is a list of cells`)
		model.team = data.team.map((cell, i) => {
			if (!Array.isArray(cell) || cell.length !== 2) throw new Error(`${what}.team[${i}] is a cell, [x, y]`)
			return [finite(cell[0], `${what}.team[${i}]`), finite(cell[1], `${what}.team[${i}]`)]
		})
	}
	if (data.merge !== undefined) {
		if (typeof data.merge !== 'boolean') throw new Error(`${what}.merge is true or false`)
		model.merge = data.merge
	}
	if (data.clipsFile !== undefined) model.clipsFile = text(data.clipsFile, `${what}.clipsFile`)
	if (data.animations !== undefined) {
		const animations = names(data.animations, `${what}.animations`)
		for (const kind of Object.keys(animations)) {
			if (!ANIMATION_KINDS.includes(kind as AnimationKind)) throw new Error(`${what}.animations.${kind}: a unit has no animation for that`)
		}
		model.animations = animations
	}
	// `''` is a cast with no gesture
	if (data.casts !== undefined) model.casts = names(data.casts, `${what}.casts`, true)
	if (data.animationFiles !== undefined) {
		if (!isObject(data.animationFiles)) throw new Error(`${what}.animationFiles is how each animation file is laid, by its path`)
		model.animationFiles = Object.fromEntries(
			Object.entries(data.animationFiles).map(([file, how]) => {
				const where = `${what}.animationFiles.${file}`
				if (file.includes('..') || file.startsWith('/') || !isAnimationFile(file))
					throw new Error(`${where}: an animation file is a .anim.glb in models/`)
				if (!isObject(how)) throw new Error(`${where} is how it is laid: { bones }`)
				return [file, how.bones === undefined ? {} : { bones: names(how.bones, `${where}.bones`) }]
			})
		)
	}
	if (data.stride !== undefined) model.stride = finite(data.stride, `${what}.stride`)
	if (data.hitAt !== undefined)
		throw new Error(`${what}.hitAt is gone: the blow is the attack clip's hit mark, ${what}.clips.<clip>.marks: [{ "name": "hit", "at": 0.4 }]`)
	if (data.clips !== undefined) {
		if (!isObject(data.clips)) throw new Error(`${what}.clips is what it says of its clips, by their names`)
		model.clips = Object.fromEntries(Object.entries(data.clips).map(([name, clip]) => [name, readClipDef(clip, `${what}.clips.${name}`)]))
	}
	if (data.blends !== undefined) {
		if (!Array.isArray(data.blends)) throw new Error(`${what}.blends is a list of blends`)
		model.blends = data.blends.map((blend, i) => {
			const where = `${what}.blends[${i}]`
			if (!isObject(blend)) throw new Error(`${where} is a blend: { from, to, seconds }`)
			const read: BlendDef = { seconds: Math.max(0, finite(blend.seconds, `${where}.seconds`)) }
			if (blend.from !== undefined) read.from = text(blend.from, `${where}.from`)
			if (blend.to !== undefined) read.to = text(blend.to, `${where}.to`)
			return read
		})
	}
	if (data.points !== undefined) {
		if (!isObject(data.points)) throw new Error(`${what}.points is places on it by name`)
		model.points = {}
		for (const [name, point] of Object.entries(data.points)) {
			const where = `${what}.points.${name}`
			if (!ID.test(name)) throw new Error(`${where}: "${name}" is not a name for a point`)
			if (!isObject(point)) throw new Error(`${where} is a point`)
			const read: PointDef = {}
			if (point.at !== undefined) read.at = text(point.at, `${where}.at`)
			if (point.offset !== undefined) {
				if (!Array.isArray(point.offset) || point.offset.length !== 3) throw new Error(`${where}.offset is [x, y, z]`)
				read.offset = [
					finite(point.offset[0], `${where}.offset`),
					finite(point.offset[1], `${where}.offset`),
					finite(point.offset[2], `${where}.offset`)
				]
			}
			model.points[name] = read
		}
	}
	if (data.glow !== undefined) {
		if (data.glow === false) model.glow = false
		else if (typeof data.glow === 'number') model.glow = Math.max(0, finite(data.glow, `${what}.glow`))
		else if (isObject(data.glow)) {
			const glow: ModelGlow = {}
			if (data.glow.day !== undefined) glow.day = Math.max(0, finite(data.glow.day, `${what}.glow.day`))
			if (data.glow.night !== undefined) glow.night = Math.max(0, finite(data.glow.night, `${what}.glow.night`))
			if (data.glow.color !== undefined) glow.color = triple(data.glow.color, `${what}.glow.color`)
			model.glow = glow
		} else throw new Error(`${what}.glow is a number, false, or { day, night, color }`)
	}
	if (data.lights !== undefined) {
		if (!Array.isArray(data.lights)) throw new Error(`${what}.lights is a list of lights`)
		model.lights = data.lights.map((light, i) => readLight(light, `${what}.lights[${i}]`))
	}
	if (data.materials !== undefined) {
		if (data.materials !== 'standard' && data.materials !== 'pbr') throw new Error(`${what}.materials is 'standard' or 'pbr'`)
		model.materials = data.materials
	}
	if (data.material !== undefined) {
		if (!isObject(data.material)) throw new Error(`${what}.material is its materials, by their names in the file ('*' for every one)`)
		model.material = Object.fromEntries(Object.entries(data.material).map(([name, def]) => [name, readMaterialDef(def, `${what}.material.${name}`)]))
	}
	return model
}

/** A share, 0 to 1 */
const unit = (value: unknown, what: string): number => Math.min(Math.max(finite(value, what), 0), 1)

/** A path of a picture or a file: in its folder, or an address */
const path = (value: unknown, what: string): string => {
	const read = text(value, what)
	if (read.includes('..')) throw new Error(`${what} is a path in its folder, or an address`)
	return read
}

/**
 * A material of a model as data (`MaterialDef`), with nothing in it that is not of one: its colours 0..1, its pictures by
 * their paths, a Node Material by its snippet, its file in `materials/`, or its JSON. Throws on what is wrong
 *
 * @beta
 */
export function readMaterialDef(data: unknown, what: string): MaterialDef {
	if (!isObject(data)) throw new Error(`${what} is a material: { color, emissive, texture, node, ... }`)
	const def: MaterialDef = {}
	const color = (value: unknown, where: string) => triple(value, where).map((each, i) => unit(each, `${where}[${i}]`)) as [number, number, number]
	if (data.color !== undefined) def.color = color(data.color, `${what}.color`)
	if (data.emissive !== undefined) def.emissive = color(data.emissive, `${what}.emissive`)
	if (data.specular !== undefined) def.specular = color(data.specular, `${what}.specular`)
	if (data.texture !== undefined) def.texture = path(data.texture, `${what}.texture`)
	if (data.emissiveTexture !== undefined) def.emissiveTexture = path(data.emissiveTexture, `${what}.emissiveTexture`)
	if (data.normalTexture !== undefined) def.normalTexture = path(data.normalTexture, `${what}.normalTexture`)
	if (data.alpha !== undefined) def.alpha = unit(data.alpha, `${what}.alpha`)
	if (data.metallic !== undefined) def.metallic = unit(data.metallic, `${what}.metallic`)
	if (data.roughness !== undefined) def.roughness = unit(data.roughness, `${what}.roughness`)
	if (data.backFaces !== undefined) {
		if (typeof data.backFaces !== 'boolean') throw new Error(`${what}.backFaces is true or false`)
		def.backFaces = data.backFaces
	}
	if (data.soft !== undefined) {
		if (typeof data.soft !== 'boolean') throw new Error(`${what}.soft is true or false`)
		def.soft = data.soft
	}
	if (data.rim !== undefined) {
		if (!isObject(data.rim)) throw new Error(`${what}.rim is { color, strength, width }`)
		def.rim = { color: color(data.rim.color, `${what}.rim.color`) }
		if (data.rim.strength !== undefined) def.rim.strength = finite(data.rim.strength, `${what}.rim.strength`)
		if (data.rim.width !== undefined) def.rim.width = unit(data.rim.width, `${what}.rim.width`)
	}
	// (`node`, `plugin` and `options`, of the files written while a model's materials could be Babylon's Node Materials
	// and plugins, are passed by: the rest of the material is drawn)
	return def
}

/** A share of a clip, 0 to 1 */
const share = (value: unknown, what: string): number => Math.min(Math.max(finite(value, what), 0), 1)

/** What a model says of a clip as data (`ClipDef`): its marks, each a name at a share of it, and the part of it looped */
function readClipDef(data: unknown, what: string): ClipDef {
	if (!isObject(data)) throw new Error(`${what} is what is said of a clip: { marks, loop }`)
	const clip: ClipDef = {}
	if (data.marks !== undefined) {
		if (!Array.isArray(data.marks)) throw new Error(`${what}.marks is a list of marks`)
		clip.marks = data.marks.map((mark, i) => {
			if (!isObject(mark)) throw new Error(`${what}.marks[${i}] is a mark: { name, at }`)
			return { name: text(mark.name, `${what}.marks[${i}].name`), at: share(mark.at, `${what}.marks[${i}].at`) }
		})
	}
	if (data.loop !== undefined) {
		if (!isObject(data.loop)) throw new Error(`${what}.loop is { from, to }, shares of the clip`)
		clip.loop = { from: share(data.loop.from, `${what}.loop.from`), to: share(data.loop.to, `${what}.loop.to`) }
		if (clip.loop.to <= clip.loop.from) throw new Error(`${what}.loop ends before it starts`)
	}
	if (data.mask !== undefined) {
		if (data.mask === 'upper' || data.mask === 'lower') clip.mask = data.mask
		else if (Array.isArray(data.mask) && data.mask.length) clip.mask = data.mask.map((bone, i) => text(bone, `${what}.mask[${i}]`))
		else throw new Error(`${what}.mask is 'upper', 'lower' or a list of bones by name`)
	}
	return clip
}

/** Three numbers: a place, a colour, a way */
const triple = (value: unknown, what: string): [number, number, number] => {
	if (!Array.isArray(value) || value.length !== 3) throw new Error(`${what} is three numbers`)
	return [finite(value[0], what), finite(value[1], what), finite(value[2], what)]
}

/** A light of a model as data (`ModelLightDef`), checked: when it is on is said in words here, not in code */
function readLight(data: unknown, what: string): ModelLightDef {
	if (!isObject(data)) throw new Error(`${what} is a light`)
	const light: ModelLightDef = {}
	if (data.name !== undefined) light.name = text(data.name, `${what}.name`)
	if (data.at !== undefined) light.at = text(data.at, `${what}.at`)
	if (data.offset !== undefined) light.offset = triple(data.offset, `${what}.offset`)
	if (data.kind !== undefined) {
		if (data.kind !== 'point' && data.kind !== 'spot') throw new Error(`${what}.kind is point or spot`)
		light.kind = data.kind
	}
	if (data.color !== undefined) light.color = triple(data.color, `${what}.color`)
	if (data.direction !== undefined) light.direction = triple(data.direction, `${what}.direction`)
	for (const key of ['intensity', 'range', 'specular', 'angle', 'focus', 'priority', 'halo'] as const)
		if (data[key] !== undefined) light[key] = finite(data[key], `${what}.${key}`)
	if (data.when !== undefined) {
		if (data.when !== 'night' && data.when !== 'always') throw new Error(`${what}.when is night or always`)
		light.when = data.when
	}
	if (data.on !== undefined) light.on = data.on === true
	if (data.flicker !== undefined) {
		if (typeof data.flicker === 'number') light.flicker = finite(data.flicker, `${what}.flicker`)
		else if (isObject(data.flicker))
			light.flicker = {
				amount: finite(data.flicker.amount, `${what}.flicker.amount`),
				...(data.flicker.speed !== undefined && { speed: finite(data.flicker.speed, `${what}.flicker.speed`) })
			}
		else throw new Error(`${what}.flicker is how much, or how much and how fast`)
	}
	return light
}

/** A value of JSON, checked: numbers, words, yes or no, lists and objects of them, not too deep. Throws on what is not */
function json(value: unknown, what: string, depth = 0): unknown {
	if (depth > 10) throw new Error(`${what} goes too deep`)
	if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
	if (typeof value === 'number') return finite(value, what)
	if (Array.isArray(value)) return value.map((each, i) => json(each, `${what}[${i}]`, depth + 1))
	if (isObject(value)) {
		const out: Record<string, unknown> = {}
		for (const [key, each] of Object.entries(value)) {
			if (key === 'make' || key === 'when') throw new Error(`${what}.${key} is code: it cannot be in looks.json`)
			if (each !== undefined) out[key] = json(each, `${what}.${key}`, depth + 1)
		}
		return out
	}
	throw new Error(`${what} is not data`)
}

/** Data with only the fields it may have: each checked as data, a model as a model */
function fields<T>(data: unknown, what: string, allowed: readonly string[], models: readonly string[] = []): T {
	if (!isObject(data)) throw new Error(`${what} is values by name`)
	const out: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(data)) {
		if (value === undefined) continue
		if (!allowed.includes(key)) throw new Error(`${what}.${key}: there is no such field`)
		out[key] = models.includes(key) && isObject(value) ? readModel(value, `${what}.${key}`) : json(value, `${what}.${key}`)
	}
	return out as T
}

const DEATH_FIELDS = ['clip', 'fx', 'sound', 'shatter', 'debris', 'strength', 'pieces', 'corpse', 'collapse', 'remains', 'keep', 'none', 'how']
const CONSTRUCTION_FIELDS = ['stages', 'clip', 'motion', 'revealColor', 'revealEdge', 'working', 'done', 'cancelled', 'upgrade']
const STAGE_FIELDS = ['at', 'model', 'show', 'hide', 'fx', 'point', 'sound']
const DAMAGED_FIELDS = ['below', 'id', 'fx', 'at', 'params', 'model', 'clip', 'sound']

/** How it dies as data (`DeathDef`), its looks by how dying in the same shape */
function readDeath(data: unknown, what: string): DeathDef {
	const death = fields<DeathDef & Record<string, unknown>>(data, what, DEATH_FIELDS)
	if (death.how !== undefined) {
		if (!isObject(data) || !isObject(data.how)) throw new Error(`${what}.how is deaths by how they happen`)
		death.how = Object.fromEntries(Object.entries(data.how).map(([how, look]) => [how, readDeath(look, `${what}.how.${how}`)]))
	}
	return death
}

/** How it goes up as data (`ConstructionLook`), its stages' models checked as models */
function readConstruction(data: unknown, what: string, upgrade = false): ConstructionLook {
	const look = fields<ConstructionLook & Record<string, unknown>>(
		data,
		what,
		upgrade ? CONSTRUCTION_FIELDS.filter((key) => key !== 'upgrade' && key !== 'cancelled') : CONSTRUCTION_FIELDS
	)
	const raw = data as Record<string, unknown>
	if (look.stages !== undefined) {
		if (!Array.isArray(raw.stages)) throw new Error(`${what}.stages is a list of stages`)
		look.stages = raw.stages.map((stage, i) => {
			const read = fields<{ at: number }>(stage, `${what}.stages[${i}]`, STAGE_FIELDS, ['model'])
			finite(read.at, `${what}.stages[${i}].at`)
			return read
		})
	}
	if (look.motion !== undefined && !['grow', 'rise', 'fade', 'reveal', 'none'].includes(look.motion))
		throw new Error(`${what}.motion is grow, rise, fade, reveal or none`)
	if (raw.upgrade !== undefined) look.upgrade = readConstruction(raw.upgrade, `${what}.upgrade`, true)
	return look
}

const CAST_FIELDS = ['clip', 'order', 'speed', 'fx', 'at', 'sound']
const SHOT_FIELDS = ['color', 'size', 'arc', 'from', 'model', 'trail', 'whileBuff', 'hidden', 'fx', 'impact']
const ATTACK_FIELDS = ['clip', 'order', 'crit', 'speed', 'shot', 'launch', 'from', 'impact', 'sound', 'hitSound', 'trail', 'whileBuff']

/** An attack's shot as data (`ShotDef` without code): its look while a buff is on checked the same way */
function readShot(data: unknown, what: string): NonNullable<AttackLook['shot']> {
	const shot = fields<NonNullable<AttackLook['shot']>>(data, what, SHOT_FIELDS)
	if (shot.whileBuff !== undefined) {
		const raw = (data as Record<string, unknown>).whileBuff
		if (!isObject(raw)) throw new Error(`${what}.whileBuff is shots by buff`)
		shot.whileBuff = Object.fromEntries(
			Object.entries(raw).map(([buff, each]) => [
				buff,
				fields(
					each,
					`${what}.whileBuff.${buff}`,
					SHOT_FIELDS.filter((key) => key !== 'whileBuff')
				)
			])
		)
	}
	return shot
}

/** One attack's look as data (`AttackLook`), and how a buff changes it */
function readAttack(data: unknown, what: string, buffed = false): AttackLook {
	const look = fields<AttackLook & Record<string, unknown>>(data, what, buffed ? ATTACK_FIELDS.filter((key) => key !== 'whileBuff') : ATTACK_FIELDS)
	const raw = data as Record<string, unknown>
	if (look.order !== undefined && look.order !== 'turn' && look.order !== 'random') throw new Error(`${what}.order is turn or random`)
	if (look.speed !== undefined && look.speed !== 'fixed' && !(typeof look.speed === 'number' && look.speed > 0))
		throw new Error(`${what}.speed is a number over 0, or fixed`)
	if (look.clip !== undefined && typeof look.clip !== 'string' && !(Array.isArray(look.clip) && look.clip.every((clip) => typeof clip === 'string')))
		throw new Error(`${what}.clip is a clip's name, or a list of them`)
	if (raw.shot !== undefined) look.shot = readShot(raw.shot, `${what}.shot`)
	if (raw.whileBuff !== undefined) {
		if (!isObject(raw.whileBuff)) throw new Error(`${what}.whileBuff is looks by buff`)
		look.whileBuff = Object.fromEntries(
			Object.entries(raw.whileBuff).map(([buff, each]) => [buff, readAttack(each, `${what}.whileBuff.${buff}`, true)])
		)
	}
	return look
}

/** How it looks as it is hurt as data (`DamagedStage`s) */
function readDamaged(data: unknown, what: string): DamagedStage[] {
	if (!Array.isArray(data)) throw new Error(`${what} is a list of looks by health`)
	return data.map((stage, i) => {
		const read = fields<DamagedStage>(stage, `${what}[${i}]`, DAMAGED_FIELDS, ['model'])
		finite(read.below, `${what}[${i}].below`)
		return read
	})
}

/**
 * What a unit type looks like as data, checked: nothing in it that is not of a `LooksEntry`. Throws on what is wrong
 *
 * @beta
 */
export function readLooksEntry(data: unknown, what = 'it'): LooksEntry {
	if (!isObject(data)) throw new Error(`${what} is what a unit looks like`)
	const entry: LooksEntry = {}
	if (data.height !== undefined) entry.height = finite(data.height, `${what}.height`)
	if (data.altitude !== undefined) entry.altitude = finite(data.altitude, `${what}.altitude`)
	if (data.model !== undefined) entry.model = readModel(data.model, `${what}.model`)
	if (data.death !== undefined) entry.death = readDeath(data.death, `${what}.death`)
	if (data.construction !== undefined) entry.construction = readConstruction(data.construction, `${what}.construction`)
	if (data.damaged !== undefined) entry.damaged = readDamaged(data.damaged, `${what}.damaged`)
	if (data.baked !== undefined) entry.baked = readBaked(data.baked, `${what}.baked`)
	if (data.detail !== undefined) entry.detail = readDetail(data.detail, `${what}.detail`)
	if (data.rallyFlag !== undefined) entry.rallyFlag = readRallyFlag(data.rallyFlag, `${what}.rallyFlag`)
	if (data.icon !== undefined) entry.icon = picture(data.icon, `${what}.icon`)
	if (data.portrait !== undefined) entry.portrait = readPortrait(data.portrait, `${what}.portrait`)
	if (data.sounds !== undefined) entry.sounds = readSounds(data.sounds, `${what}.sounds`)
	if (data.attacks !== undefined) {
		if (!Array.isArray(data.attacks)) throw new Error(`${what}.attacks is a list of looks, one for each attack`)
		entry.attacks = data.attacks.map((attack, i) => readAttack(attack ?? {}, `${what}.attacks[${i}]`))
	}
	if (data.casts !== undefined) {
		if (!isObject(data.casts)) throw new Error(`${what}.casts is looks of casting by ability`)
		entry.casts = Object.fromEntries(
			Object.entries(data.casts).map(([ability, cast]) => {
				const look = fields<CastLook>(cast, `${what}.casts.${ability}`, CAST_FIELDS)
				if (look.order !== undefined && look.order !== 'turn' && look.order !== 'random')
					throw new Error(`${what}.casts.${ability}.order is turn or random`)
				if (look.speed !== undefined && look.speed !== 'fixed' && !(typeof look.speed === 'number' && look.speed > 0))
					throw new Error(`${what}.casts.${ability}.speed is a number over 0, or fixed`)
				return [ability, look]
			})
		)
	}
	return entry
}

const PORTRAIT_FIELDS = [
	'picture',
	'model',
	'distance',
	'height',
	'angle',
	'pitch',
	'fov',
	'frame',
	'scale',
	'light',
	'background',
	'idle',
	'talk',
	'moods'
]
const PORTRAIT_LIGHT_FIELDS = ['color', 'intensity', 'direction', 'ambient']

/** A type's portrait as data (`PortraitLook`): its picture, its model checked as a model, its numbers, light and clips */
function readPortrait(data: unknown, what: string): PortraitLook {
	const look = fields<PortraitLook>(data, what, PORTRAIT_FIELDS, ['model'])
	if (look.picture !== undefined) look.picture = picture(look.picture, `${what}.picture`)
	for (const key of ['distance', 'height', 'angle', 'pitch', 'fov', 'frame', 'scale'] as const)
		if (look[key] !== undefined) finite(look[key], `${what}.${key}`)
	for (const key of ['background', 'idle'] as const) if (look[key] !== undefined) text(look[key], `${what}.${key}`)
	if (look.talk !== undefined && look.talk !== false) text(look.talk, `${what}.talk`)
	if (look.light !== undefined) {
		const light = fields<NonNullable<PortraitLook['light']>>(look.light, `${what}.light`, PORTRAIT_LIGHT_FIELDS)
		for (const key of ['intensity', 'ambient'] as const) if (light[key] !== undefined) finite(light[key], `${what}.light.${key}`)
		for (const key of ['color', 'direction'] as const) {
			const value = light[key]
			if (value !== undefined && (!Array.isArray(value) || value.length !== 3 || value.some((n) => !Number.isFinite(n))))
				throw new Error(`${what}.light.${key} is three numbers`)
		}
		look.light = light
	}
	if (look.moods !== undefined) {
		if (!isObject(look.moods)) throw new Error(`${what}.moods is clips by mood: { "angry": "talk angry" }`)
		for (const [mood, clip] of Object.entries(look.moods)) text(clip, `${what}.moods.${mood}`)
	}
	return look
}

/** A picture by its path in `icons/`, or an address of its own: nothing that leads out of the folder */
function picture(data: unknown, what: string): string {
	const path = text(data, what)
	if (path.includes('..')) throw new Error(`${what} is a picture in icons/`)
	return path
}

/** A sound's name: a word, as the files in `sounds/` are named (`sword` for sword_1.mp3, sword_2.mp3…) */
const soundName = (data: unknown, what: string): string => {
	const name = text(data, what)
	if (!/^[\w./-]+$/.test(name) || name.includes('..')) throw new Error(`${what} is the name of a sound`)
	return name
}

/** What a type sounds like as data: names, what it says by name, nothing in code */
function readSounds(data: unknown, what: string): LooksSounds {
	if (!isObject(data)) throw new Error(`${what} is sounds by what they are for: { select, order, attack, hit, death, voice }`)
	const out: LooksSounds = {}
	for (const key of ['attack', 'hit', 'death', 'select', 'order'] as const)
		if (data[key] !== undefined) out[key] = soundName(data[key], `${what}.${key}`)
	if (data.voice !== undefined) {
		if (!isObject(data.voice)) throw new Error(`${what}.voice is lines by what they are for: { move, attack, death, abilities }`)
		const voice: NonNullable<LooksSounds['voice']> = {}
		for (const key of ['move', 'attack', 'death'] as const)
			if (data.voice[key] !== undefined) voice[key] = soundName(data.voice[key], `${what}.voice.${key}`)
		if (data.voice.abilities !== undefined) voice.abilities = names(data.voice.abilities, `${what}.voice.abilities`)
		out.voice = voice
	}
	return out
}

/** A building's rally flag, as data: `false`, or `{ model, color, scale }` (RV64) */
function readRallyFlag(data: unknown, what: string): RallyFlagLook | false {
	if (data === false) return false
	if (!isObject(data)) throw new Error(`${what} is false, or { model, color, scale }`)
	const flag: RallyFlagLook = {}
	if (data.model !== undefined) flag.model = readModel(data.model, `${what}.model`)
	if (data.color !== undefined) flag.color = triple(data.color, `${what}.color`)
	if (data.scale !== undefined) {
		const scale = finite(data.scale, `${what}.scale`)
		if (scale <= 0) throw new Error(`${what}.scale is a size above 0`)
		flag.scale = scale
	}
	return flag
}

/** The levels a type is drawn at by its distance, as data: numbers and a picture or nothing, no code */
function readDetail(data: unknown, what: string): NonNullable<LooksEntry['detail']> {
	if (!Array.isArray(data)) throw new Error(`${what} is a list of levels`)
	return data.map((level, i) => {
		if (!isObject(level)) throw new Error(`${what}[${i}] is a level: { ratio, from, under, draw }`)
		const out: NonNullable<LooksEntry['detail']>[number] = {}
		for (const key of ['ratio', 'from', 'under'] as const) if (level[key] !== undefined) out[key] = finite(level[key], `${what}[${i}].${key}`)
		if (level.draw !== undefined) {
			if (level.draw !== 'none' && level.draw !== 'impostor') throw new Error(`${what}[${i}].draw is none or impostor`)
			out.draw = level.draw
		}
		return out
	})
}

/** How far off a type is drawn as copies: yes or no, or `{ near }`, a skeleton of its own within so many cells */
function readBaked(data: unknown, what: string): boolean | { near?: number } {
	if (typeof data === 'boolean') return data
	if (!isObject(data)) throw new Error(`${what} is true, false, or { near }`)
	const out: { near?: number } = {}
	if (data.near !== undefined) {
		const near = finite(data.near, `${what}.near`)
		if (near < 0) throw new Error(`${what}.near is cells from the camera, 0 or more`)
		out.near = near
	}
	return out
}

/**
 * A `looks.json`, checked. Throws on what is wrong
 *
 * @beta
 */
export function readLooksFile(data: unknown): LooksFile {
	if (!isObject(data)) throw new Error('looks.json is what unit types look like, by their id')
	const file: LooksFile = {}
	for (const [type, entry] of Object.entries(data)) {
		if (!ID.test(type)) throw new Error(`"${type}" is not the id of a unit type`)
		file[type] = readLooksEntry(entry, type)
	}
	return file
}

/**
 * A `looks.json` as its file has it: by type, in order, a tab in
 *
 * @beta
 */
export function looksText(file: LooksFile): string {
	const sorted = Object.fromEntries(
		Object.keys(file)
			.sort()
			.map((type) => [type, file[type]])
	)
	return `${JSON.stringify(sorted, null, '\t')}\n`
}

/**
 * The looks of a game with what its `looks.json` says laid over them: for each type the file has, its height and
 * altitude, its model over the model in code when it is the same file, and how it dies (in place of the code's `death`
 * and `onDeath`), goes up and looks hurt. What the code says that the file does not stays. A type only the file has is
 * drawn with its model, without parts
 *
 * @beta
 */
export function layLooks<U extends string = string>(given: UnitLooks<U>, file: LooksFile = {}): UnitLooks<U> {
	// by any id from here on: the file may have types the code has no look for
	const looks = given as UnitLooks
	const out: UnitLooks = { ...looks }
	for (const [type, entry] of Object.entries(file)) {
		const base: UnitLook = looks[type] ?? { height: entry.height ?? 1.4, shapes: [] }
		out[type] = {
			...base,
			...(entry.height !== undefined && { height: entry.height }),
			...(entry.altitude !== undefined && { altitude: entry.altitude }),
			// over the code's model when it is the same file; another file is a model of its own, whose meshes are others
			...(entry.model && { model: base.model?.src === entry.model.src ? { ...base.model, ...entry.model } : entry.model }),
			...(entry.death && { death: entry.death, onDeath: undefined }),
			...(entry.construction && { construction: entry.construction }),
			...(entry.damaged && { damaged: entry.damaged }),
			...(entry.baked !== undefined && { baked: entry.baked }),
			...(entry.detail !== undefined && { detail: entry.detail }),
			// each attack's over the code's of the same place, field by field
			...(entry.attacks && { attacks: layAttacks(base.attacks, entry.attacks) }),
			// each cast's over the code's of the same ability, field by field
			...(entry.casts && {
				casts: Object.fromEntries(
					[...new Set([...Object.keys(base.casts ?? {}), ...Object.keys(entry.casts)])].map((ability) => [
						ability,
						{ ...base.casts?.[ability], ...entry.casts![ability] }
					])
				)
			}),
			// the live portrait, field by field over the code's; its picture is the HUD's (`layPicturesAndSounds`)
			...(entry.portrait && { portrait: { ...base.portrait, ...portraitOf(entry.portrait) } })
		}
	}
	return out as UnitLooks<U>
}

/** Attacks' looks of the file over the code's, each of a place over the code's of that place, field by field */
function layAttacks(code: readonly AttackLook[] | undefined, file: readonly AttackLook[]): AttackLook[] {
	const out: AttackLook[] = []
	for (let i = 0; i < Math.max(code?.length ?? 0, file.length); i++) {
		const base = code?.[i] ?? {}
		const over = file[i] ?? {}
		out.push({ ...base, ...over, ...((base.shot || over.shot) && { shot: { ...base.shot, ...over.shot } }) })
	}
	return out
}

/** A portrait as data with its picture taken out (that is the HUD's), and no field left blank */
function portraitOf(portrait: PortraitLook): PortraitLook {
	const { picture: _picture, ...live } = portrait
	return live
}

/**
 * The pictures and sounds a `looks.json` says of its types, laid over the view's (`hud.icons.units`,
 * `hud.icons.portraits`, `sounds.types`, a type's sounds field by field): only the fields it changes
 *
 * @beta
 */
export function layPicturesAndSounds(code: Partial<GameView>, file: LooksFile): Partial<GameView> {
	const entries = Object.entries(file)
	const out: Partial<GameView> = {}
	if (entries.some(([, entry]) => entry.icon !== undefined || entry.portrait?.picture !== undefined)) {
		const icons = { ...code.hud?.icons }
		const units = { ...icons.units }
		const portraits = { ...icons.portraits }
		for (const [type, entry] of entries) {
			if (entry.icon !== undefined) units[type] = entry.icon
			if (entry.portrait?.picture !== undefined) portraits[type] = entry.portrait.picture
		}
		out.hud = { ...code.hud, icons: { ...icons, units, ...(Object.keys(portraits).length && { portraits }) } }
	}
	if (entries.some(([, entry]) => entry.sounds)) {
		const types = { ...code.sounds?.types }
		for (const [type, entry] of entries) {
			if (!entry.sounds) continue
			const { voice, ...rest } = entry.sounds
			const before = types[type] ?? {}
			types[type] = { ...before, ...rest, ...(voice && { voice: { ...before.voice, ...voice } }) }
		}
		out.sounds = { ...code.sounds, types } as GameView['sounds']
	}
	return out
}

/**
 * A game's `looks.json`, laid over the view's `looks` (`layLooks`): in a game played, each type whose look
 * changed is drawn as it says now (its models loaded first). Lay it before `HUD_FILE`, which lays over what it makes
 *
 * @beta
 */
export const LOOKS_FILE = defineViewFile<LooksFile>({
	name: 'looks.json',
	read: readLooksFile,
	text: looksText,
	fields: ['units', 'hud', 'sounds'],
	lay: (code, file) => ({
		units: { ...code.units, looks: layLooks(code.units?.looks ?? {}, file) },
		...layPicturesAndSounds(code, file)
	}),
	game(client, view, before) {
		// a game made of the view has its looks already: only what changes since
		if (!before) return
		const was = before.units?.looks ?? {}
		const now = view.units.looks ?? {}
		for (const type of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[type] !== now[type]) void client.looks.set(type, now[type])
	}
})
