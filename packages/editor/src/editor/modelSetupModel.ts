import { createResource, createSignal } from 'solid-js'
import type { AnimationKind, ModelDef, ModelLightDef, PointDef } from '@v12-engine/client'
import { hitAtOf } from '#editor/editor/sides'
import { swingTiming } from '@v12-engine/engine'
import { withClipDef, withMark } from '#editor/clipEdit'
import { createClipImport } from '#editor/editor/clipImport'
import type { EditorClient } from '#editor/editor/EditorClient'
import { MADE_LEVELS } from '#editor/editor/lookSettings'
import type { BoneInfo, ModelStage } from '#editor/editor/ModelStage'

/*
 * The model of the Set up dialog (design review D18): a model file made what a unit type looks like. The type it is
 * the look of and a unit next to it for its size; its scale, turn and health bar; how it is drawn far off and by its
 * distance; which clip is each animation (guessed from the file's names), its stride and where the blow lands; its
 * skeleton, points, lights and glow; the meshes left out and the cells in the owner's colour; written into the game's
 * `looks.json`. The clips' keys and what the model says of them (marks, loops, blends) are the Animation panel's (E2E plan
 * AN4), linked to from the dialog. The attack's timing (GF6) against its clip: the type's windup, period and recovery, its damage point set
 * from the clip (into `data.json`, as the Data panel keeps it) or the clip fitted to it. What it shows plays on a stage
 * handed to it (`attach`). No JSX: the dialog (`ModelSetup`) draws it
 */

/**
 * Where the blow lands in an attack clip when it has no `hit` mark (`ClipDef.marks`): the client's own
 *
 * @internal
 */
export const DEFAULT_HIT_AT = 0.4

/**
 * The timing of a unit type's first attack at the speed it starts with (GF6): the windup to the blow, the period from
 * one swing to the next, the recovery after the blow (`AttackDef.recovery`). None for a type that does not attack
 *
 * @internal
 */
export function typeAttackTiming(def: {
	stats: Partial<Record<string, number>>
	attacks?: readonly { damagePoint: number; recovery?: number; stats?: { speed?: string } }[]
}): { swing: number; period: number; recovery: number } | undefined {
	const attack = def.attacks?.[0]
	if (!attack) return undefined
	const speed = def.stats[attack.stats?.speed ?? 'attackSpeed'] ?? 0
	return swingTiming(attack.damagePoint, speed, speed, attack.recovery)
}

/**
 * The animations a model is set up with, each with what it is called and when it plays
 *
 * @internal
 */
export const SETUP_ANIMATIONS: readonly { kind: AnimationKind; label: string; hint: string }[] = [
	{ kind: 'idle', label: 'Standing', hint: 'Played while it does nothing' },
	{ kind: 'walk', label: 'Walking', hint: 'Played while it moves, as fast as its stride says' },
	{ kind: 'attack', label: 'Attacking', hint: 'Played for each attack: the blow lands where Hit at says' },
	{ kind: 'cast', label: 'Casting', hint: 'Played when it casts an ability' },
	{ kind: 'channel', label: 'Channeling', hint: 'Played while it keeps a spell going' },
	{ kind: 'work', label: 'Working', hint: 'Played while a worker gathers or builds' },
	{ kind: 'death', label: 'Dying', hint: 'Played once when it dies' },
	{ kind: 'sleep', label: 'Sleeping', hint: 'Played while it sleeps, like creeps at night' }
]

/**
 * Points most models want, offered first: what the client and games look for by these names
 *
 * @internal
 */
export const USUAL_POINTS: readonly { name: string; hint: string }[] = [
	{ name: 'launch', hint: 'Where its shots leave from: a bow, a staff, the top of a tower' },
	{ name: 'overhead', hint: 'Over its head, for what floats there' },
	{ name: 'chest', hint: 'Its middle, for what plays on it' },
	{ name: 'hand.right', hint: 'Its right hand, for what it holds' },
	{ name: 'hand.left', hint: 'Its left hand, for what it holds' }
]

/**
 * The grid of the picture whose cells take the colour of the owner (see `ModelDef.team`)
 *
 * @internal
 */
export const TEAM_GRID: [number, number] = [8, 4]

/**
 * What the file's own names say each clip is, when they are like the usual ones
 *
 * @internal
 */
export function guessClip(kind: AnimationKind, clips: readonly string[]): string | undefined {
	// the likeliest first: a walk before a run
	const words: Record<AnimationKind, RegExp[]> = {
		idle: [/^idle/i, /idle/i],
		walk: [/walk/i, /run/i],
		attack: [/attack/i, /slash|chop|stab|shoot/i],
		cast: [/cast|spell/i],
		channel: [/channel/i, /spellcast_long/i, /cast|spell/i],
		work: [/work|interact|gather/i, /chop/i],
		death: [/death|die/i],
		sleep: [/sleep/i, /lie/i]
	}
	for (const word of words[kind]) {
		const clip = clips.find((name) => word.test(name))
		if (clip) return clip
	}
	return undefined
}

/**
 * What the Set up dialog's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type ModelSetupHost = Pick<EditorClient, 'registry' | 'saveLook' | 'view' | 'data' | 'modelAnatomy' | 'writeClips' | 'modelBytes' | 'project'>

/**
 * The Set up dialog's model, for the model file `src`
 *
 * @internal
 */
export function createModelSetupModel(editor: ModelSetupHost, src: string) {
	const { registry } = editor
	// units and buildings: a building's model is set up the same way, and how it goes up and comes down with it
	const units = registry.units.all().filter((unit) => unit.kind === 'unit' || unit.kind === 'building')
	const looks = editor.view.units.looks
	let stage: ModelStage | undefined
	const [staged, setStaged] = createSignal<ModelStage>()

	const lookOf = units.find((unit) => looks[unit.id]?.model?.src === src)?.id
	const [type, setType] = createSignal(lookOf ?? units[0]?.id ?? '')
	/** Whether the type is known: the look of it is this model, or it was picked here. Its attack's timing is shown then */
	const [typeKnown, setTypeKnown] = createSignal(lookOf !== undefined)
	/** Counts the changes made here to the type's data (its damage point), for its timing to be read again */
	const [dataChanged, setDataChanged] = createSignal(0)
	const [model, setModel] = createSignal<ModelDef>({ src, scale: 1 })
	const [height, setHeight] = createSignal(1.4)
	/** Far off: as the game has it (copies past 25 cells unless it says otherwise), copies past `near` cells, or its own skeleton always */
	const [copies, setCopies] = createSignal<'default' | 'copies' | 'own'>('default')
	/** How it is drawn by its distance: as the game and the map say, with lighter files, or at full always */
	const [levels, setLevels] = createSignal<'game' | 'lighter' | 'full'>('game')
	const [near, setNear] = createSignal(25)
	const [clips, setClips] = createSignal<string[]>([])
	const [meshes, setMeshes] = createSignal<string[]>([])
	const [reference, setReference] = createSignal(units.find((unit) => looks[unit.id]?.model && looks[unit.id]?.model?.src !== src)?.id ?? '')
	const [texture, setTexture] = createSignal<{ url: string; width: number; height: number }>()
	const [playing, setPlaying] = createSignal<AnimationKind>()
	const [message, setMessage] = createSignal('')
	const [bones, setBones] = createSignal<BoneInfo[]>([])
	const [showBones, setShowBones] = createSignal(false)
	const [bone, setBone] = createSignal<string>()
	const [boneSearch, setBoneSearch] = createSignal('')
	const [point, setPoint] = createSignal<string>()
	const [newPoint, setNewPoint] = createSignal('')
	const [light, setLight] = createSignal<number>()
	const [night, setNight] = createSignal(false)

	const speed = () => (registry.units.has(type()) ? (registry.unit(type()).stats.moveSpeed ?? 0) : 0)
	const clip = (kind: AnimationKind) => model().animations?.[kind]

	/** Shows the model as it is set up now. Its clips and meshes are known after the first time */
	const show = async () => {
		if (!stage) return
		try {
			const found = await stage.setModel(model())
			setClips(found.animations)
			setMeshes(found.meshes)
			setBones(stage.bones())
			stage.setShowBones(showBones())
			stage.pickBone(bone())
			stage.pickPoint(point())
			setTexture(stage.texture(src))
			stage.setBar(height())
			const kind = playing()
			if (kind) play(kind)
		} catch (error) {
			setMessage(`The model did not load: ${error instanceof Error ? error.message : error}`)
		}
	}
	/** Which way is up in the file, told from its shape (`modelAnatomy`): Turn upright is offered for a Z-up one first */
	const [fileUp] = createResource(
		() => src,
		async (path): Promise<'y' | 'z'> => {
			try {
				return (await editor.modelAnatomy(path)).up
			} catch {
				return 'y'
			}
		}
	)
	/** A change of the model def, shown again */
	const change = (next: Partial<ModelDef>) => {
		setModel({ ...model(), ...next })
		void show()
	}
	/** Plays an animation: its clip, or the one its name guesses; a walk as fast as the type moves */
	const play = (kind: AnimationKind) => {
		setPlaying(kind)
		const name = clip(kind) ?? guessClip(kind, clips())
		if (kind === 'walk' && model().stride) stage?.play(name, speed() / model().stride!, speed())
		else stage?.play(name)
	}

	/** Starts from what the type looks like now, when that is this model; from the file's own names otherwise */
	const startFrom = (id: string) => {
		const visual = looks[id]
		if (visual?.model?.src === src) {
			setModel({ ...visual.model })
			setHeight(visual.height)
			const baked = visual.baked
			setCopies(baked === undefined ? 'default' : baked === false ? 'own' : 'copies')
			setNear(typeof baked === 'object' ? (baked.near ?? 0) : baked === true ? 0 : 25)
			setLevels(visual.detail === undefined ? 'game' : visual.detail.length <= 1 ? 'full' : 'lighter')
		} else setModel({ src, scale: model().scale, ...(model().clipsFile && { clipsFile: model().clipsFile }) })
	}
	startFrom(type())

	/** The stage it is shown on, once made: the model shown, the unit next to it, each animation's clip guessed, standing */
	const attach = async (made: ModelStage) => {
		stage = made
		await show()
		if (made.gone) return
		setStaged(made)
		try {
			await made.setReference(looks[reference()]?.model)
		} catch (error) {
			// closed while the unit beside it loaded: nothing more to show
			if (made.gone) return
			throw error
		}
		// the usual names of the file, for what has none yet
		const named = { ...model().animations }
		for (const { kind } of SETUP_ANIMATIONS) named[kind] ??= guessClip(kind, clips())
		setModel({ ...model(), animations: Object.fromEntries(Object.entries(named).filter(([, name]) => name)) })
		play('idle')
	}

	// ---- what it is, and how it stands

	/** Another type it is the look of: started from what that type looks like */
	const pickType = (id: string) => {
		setType(id)
		setTypeKnown(true)
		startFrom(id)
		void show()
	}
	/** Another unit next to it, for its size */
	const pickReference = (id: string) => {
		setReference(id)
		void stage?.setReference(looks[id]?.model)
	}
	/** Where its health bar is */
	const setBar = (value: number) => {
		setHeight(value)
		stage?.setBar(height())
	}

	// ---- animations and skeleton

	/** An animation's clip, or none; then played */
	const setClip = (kind: AnimationKind, name: string) => {
		const animations = { ...model().animations }
		if (name) animations[kind] = name
		else delete animations[kind]
		setModel({ ...model(), animations })
		play(kind)
	}
	/** How far it gets in a second with the walk played as it was made; then walking */
	const setStride = (value: number) => {
		setModel({ ...model(), stride: value })
		play('walk')
	}
	/** How far into the attack the blow lands, as the attack clip's `hit` mark (`ClipDef.marks`): the attack held there */
	const setHitAt = (value: number) => {
		const attack = clip('attack')
		if (!attack) return
		setModel(withClipDef(model(), attack, withMark(model().clips?.[attack], 'hit', value)))
		setPlaying(undefined)
		stage?.scrub(attack, hitAt())
	}

	// ---- the attack's timing against its clip (GF6)

	/** Where the blow lands in the attack clip, as a share of it: its `hit` mark, two fifths in without one */
	const hitAt = () => {
		const attack = clip('attack')
		return attack ? hitAtOf(model(), attack) : DEFAULT_HIT_AT
	}
	/** Seconds of the attack clip as it was made: 0 until the stage has the model, or with no attack clip */
	const attackLength = () => {
		const name = clip('attack')
		// (the clips known: the model shown)
		clips()
		return name ? (staged()?.length(name) ?? 0) : 0
	}
	/**
	 * The timing of the type's first attack at the speed it starts with: none where the dialog was not opened from a
	 * type (nor one picked here), or the type does not attack
	 */
	const attackTiming = () => {
		// (the type's data changed here: read again)
		dataChanged()
		if (!typeKnown() || !registry.units.has(type())) return undefined
		return typeAttackTiming(registry.unit(type()))
	}
	/**
	 * The type's damage point set to where the clip, played as it was made, lands its blow: written into the game's
	 * `data.json` as the Data panel keeps a change (`editor.data`)
	 */
	const damagePointFromClip = async () => {
		const length = attackLength()
		if (!attackTiming() || !length) return
		const value = Math.round(length * hitAt() * 1000) / 1000
		const set = editor.data.set('units', type(), 'attacks.0.damagePoint', value)
		if (!set.ok) return setMessage(set.why)
		setDataChanged(dataChanged() + 1)
		setMessage(await editor.data.keep())
	}
	/**
	 * The clip fitted to the attack: its blow (`hitAt`) where the windup ends with the clip played as it was made, so
	 * that the part before the blow is played at its own speed. Written into `looks.json` with the rest (Save)
	 */
	const fitClipToAttack = () => {
		const timing = attackTiming()
		const length = attackLength()
		if (!timing || !length) return
		setHitAt(Math.min(Math.round((timing.swing / length) * 100) / 100, 1))
		setMessage(`The blow at ${Math.round(hitAt() * 100)}% of the clip: ${timing.swing.toFixed(2)} s in, as the attack's windup. Save writes it`)
	}
	/** Its bones shown over it, or not */
	const bonesShown = (on: boolean) => {
		setShowBones(on)
		stage?.setShowBones(showBones())
	}
	/** A bone marked on it, or unmarked */
	const pickBone = (name: string) => {
		setBone(bone() === name ? undefined : name)
		stage?.pickBone(bone())
	}
	/** A bone marked on it by name, or none */
	const markBone = (name: string | undefined) => {
		setBone(name)
		stage?.pickBone(name)
	}

	// ---- points

	const points = () => Object.keys(model().points ?? {})
	const setPoints = (next: Record<string, PointDef>) => change({ points: next })
	/** A point added on the bone marked in the skeleton, else at the model's origin */
	const addPoint = (name: string) => {
		if (!name || model().points?.[name]) return
		setPoints({ ...model().points, [name]: bone() ? { at: bone() } : {} })
		setPoint(name)
		stage?.pickPoint(name)
		setNewPoint('')
	}
	const editPoint = (name: string, next: PointDef) => setPoints({ ...model().points, [name]: next })
	const removePoint = (name: string) => {
		const { [name]: _, ...rest } = model().points ?? {}
		setPoints(rest)
		if (point() === name) setPoint(undefined)
	}
	/** A point marked on it, or unmarked */
	const pickPoint = (name: string) => {
		setPoint(point() === name ? undefined : name)
		stage?.pickPoint(point())
	}

	// ---- lights: set on the stage at once, without making the model again

	const lights = () => model().lights ?? []
	const setLights = (next: ModelLightDef[]) => {
		setModel({ ...model(), lights: next.length ? next : undefined })
		stage?.setLights(next)
	}
	/** A light on the point or bone marked, or at its feet */
	const addLight = () => {
		const at = point() ?? bone()
		setLights([...lights(), { name: `light ${lights().length + 1}`, ...(at && { at }), offset: at ? [0, 0, 0] : [0, 1, 0], range: 6 }])
		setLight(lights().length - 1)
		stage?.pickLight(lights().length - 1)
	}
	const editLight = (index: number, change: Partial<ModelLightDef>) =>
		setLights(lights().map((each, i) => (i === index ? { ...each, ...change } : each)))
	/** A light marked on it, or unmarked */
	const pickLight = (index: number) => {
		setLight(light() === index ? undefined : index)
		stage?.pickLight(light())
	}
	/** The stage at night, or by day */
	const nightOn = (on: boolean) => {
		setNight(on)
		stage?.setNight(on)
	}

	// ---- how what it is made to shine glows past its edges: by day, at night, in a colour of its own

	const glow = () => {
		const said = model().glow
		if (said === false) return { on: false, day: 1, night: 1, color: undefined }
		if (typeof said === 'number') return { on: true, day: said, night: said, color: undefined }
		const day = said?.day ?? 1
		return { on: true, day, night: said?.night ?? day, color: said?.color }
	}
	const setGlow = (change: Partial<ReturnType<typeof glow>>) => {
		const next = { ...glow(), ...change }
		const said: ModelDef['glow'] = !next.on
			? false
			: next.color || next.day !== next.night
				? { day: next.day, night: next.night, ...(next.color && { color: next.color }) }
				: next.day === 1
					? undefined
					: next.day
		setModel({ ...model(), glow: said })
		stage?.setGlow(said)
	}

	// ---- its meshes and the owner's colour

	/** A mesh of it shown or left out */
	const showMesh = (mesh: string, shown: boolean) => {
		const hide = (model().hide ?? []).filter((name) => name !== mesh)
		change({ hide: shown ? hide : [...hide, mesh] })
	}
	/** A cell of its picture in the owner's colour, or not */
	const toggleTeam = (cell: [number, number]) => {
		const team = model().team ?? []
		const has = team.some(([x, y]) => x === cell[0] && y === cell[1])
		change({ team: has ? team.filter(([x, y]) => x !== cell[0] || y !== cell[1]) : [...team, cell] })
	}

	// ---- clips of another file (E2E plan AN1)

	/** Bringing clips of another file on: what shows them is this dialog's */
	const imports = createClipImport(editor, {
		src,
		stage: () => stage,
		clipsFile: () => model().clipsFile,
		setClipsFile: (file) => setModel({ ...model(), clipsFile: file }),
		show,
		playClip: (name) => {
			setPlaying(undefined)
			stage?.play(name)
		},
		say: setMessage
	})

	/** Written into the game's `looks.json`, as what the type looks like */
	const save = async () => {
		try {
			const kept = { ...model() }
			if (kept.hide && !kept.hide.length) delete kept.hide
			if (kept.team && !kept.team.length) delete kept.team
			if (kept.points && !Object.keys(kept.points).length) delete kept.points
			const baked = copies() === 'default' ? undefined : copies() === 'own' ? false : { near: near() }
			const detail = levels() === 'game' ? undefined : levels() === 'full' ? [{}] : MADE_LEVELS
			await editor.saveLook(type(), { height: height(), model: kept, baked, detail })
			setMessage(`Written: ${type()} looks like this now`)
		} catch (error) {
			setMessage(error instanceof Error ? error.message : String(error))
		}
	}

	return {
		src,
		units,
		looks,
		staged,
		attach,
		type,
		pickType,
		reference,
		pickReference,
		model,
		change,
		fileUp,
		/** Stands a Z-up file upright, or lets it lie as it is made again */
		turnUpright: () => change({ up: model().up === 'z' ? undefined : 'z' }),
		height,
		setBar,
		copies,
		setCopies,
		near,
		setNear,
		levels,
		setLevels,
		clips,
		clip,
		playing,
		play,
		setClip,
		speed,
		setStride,
		setHitAt,
		hitAt,
		attackLength,
		attackTiming,
		damagePointFromClip,
		fitClipToAttack,
		bones,
		showBones,
		bonesShown,
		bone,
		pickBone,
		boneSearch,
		setBoneSearch,
		points,
		point,
		pickPoint,
		addPoint,
		editPoint,
		removePoint,
		newPoint,
		setNewPoint,
		lights,
		setLights,
		light,
		pickLight,
		addLight,
		editLight,
		night,
		nightOn,
		glow,
		setGlow,
		meshes,
		showMesh,
		texture,
		toggleTeam,
		imports,
		markBone,
		message,
		save
	}
}

/**
 * The Set up dialog's model (`createModelSetupModel`)
 *
 * @internal
 */
export type ModelSetupModel = ReturnType<typeof createModelSetupModel>
