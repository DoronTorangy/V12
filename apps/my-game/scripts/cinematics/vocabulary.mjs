/**
 * What the game's cinematics are written with (`book-one.md` §7, `book-two.md` §7): each a list of beats, a shot and
 * the lines said over it, its timing worked out (a line stays 0.06 s a letter and 1.5 more), letterboxed at 2.39 and
 * faded in and out, and on a beat the spectacle the engine's lanes play (`docs/cinematics/`):
 *
 * | On a beat                                   | Lane     | What it does                                                         |
 * | ------------------------------------------- | -------- | -------------------------------------------------------------------- |
 * | `fx: [{ fx, at \| on, params, for, delay }]` | `fx`     | an effect at a point of the map or on a named unit                   |
 * | `shake: amount`, `handheld: amount`         | `camera` | the view shaken as the beat starts; held by hand over all of it      |
 * | `flash: colour`                             | `screen` | a flash clearing over the beat's first half-second                   |
 * | `slow: rate` (`freeze` for 0)               | `time`   | slow motion over the beat's first two seconds at the most (D15)      |
 * | `run: seconds`                              | `time`   | the world goes on though the cinematic holds it (the tide's flood)   |
 * | `hour: h \| [from, to]`, `weather`, `wind`   | `env`    | the hour, the weather and the wind, eased in over the beat           |
 * | `kill: [{ unit, how }]`                     | `units`  | a named unit killed as the beat starts, its death of that `how`      |
 * | `hide`, `show`, `tint`, `clip`               | `units`  | units hidden, shown, tinted, a clip played                           |
 * | `transition: { kind, seconds, angle }`      | `camera` | the cut to the beat: dissolve (as when left out), wipe, iris, fade… |
 * | `title: key`                                | `ui`     | a title card over black (`look/titleCard.ts`)                        |
 *
 * A place a beat gives is a point or a region of the map by its name, or `{ x, z }` in the play area's own cells (a
 * framed map's bounds' corner at 0, 0), as the shots are. Every line is a message of the game's by its key
 * (`src/words/en.ts`), its English words in the file beside it
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { en } from '../../src/words/en.ts'

const project = join(dirname(fileURLToPath(import.meta.url)), '../..')

/** Seconds a line stays up: long enough to read it */
export const seconds = (text) => Math.round((0.06 * text.length + 1.5) * 10) / 10
/** The pause between two lines */
const GAP = 0.3
/** How long a title card stays: in, held, out */
const TITLE = 6
/** The longest slow motion of the game (`book-two.md` D15) */
const SLOWEST = 2

/** A line: who says it, and its message key. `when` plays it only under a condition (a param's value) */
export const line = (speaker, key, when) => ({ speaker: `warden.${speaker}`, key, ...(when && { when }) })
/**
 * A page of the Ledger in Edrin's hand: put up on parchment by the `ui` lane (`look/ledgerPage.ts`), not said. `scroll`
 * is how many seconds a long page takes to scroll past (II.8's ninety names), its time on the screen that long
 */
export const page = (key, when, options = {}) => ({ page: true, key, ...(when && { when }), ...(options.scroll && { scroll: options.scroll }) })
/** Only when a param of the cinematic is a value: the outros' variants */
export const given = (param, equals) => ({ param, equals })

/** A shot: where the camera stands, and how far it drifts over the beat (a part of its distance) */
export const shot = (x, z, distance, yaw, pitch, drift = 0.9) => ({ x, z, distance, yaw, pitch, drift })

/** Each mission's map, by the mission's short name: a cinematic `b1.<mission>.<beat>` is shot on it */
export const MAP_OF = {
	firstship: 'b1-01-firstship',
	saltground: 'b1-02-saltground',
	herd: 'b1-03-kraal',
	fever: 'b1-04-spirehalls',
	fire: 'b1-05-firstfire',
	gift: 'b1-06-queensgift',
	flood: 'b1-07-caulflood',
	compact: 'b1-08-compact',
	fences: 'b2-01-fences',
	well: 'b2-02-well',
	thirdship: 'b2-03-thirdship',
	dykecut: 'b2-04-dykecut',
	spire: 'b2-05-spire',
	moot: 'b2-06-moot',
	harvest: 'b2-07-harvest',
	after: 'b2-08-after',
	watch: 'b2-09-watch'
}

/** A cinematic's map as its file has it, or none where it is not made yet */
function mapOf(id) {
	const name = MAP_OF[id.split('.')[1]]
	const file = name && join(project, `src/maps/${name}.vgmap.json`)
	return file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined
}

/**
 * The places of a cinematic's map: its points and regions' middles by name as they are, and `{ x, z }` given in the play
 * area's own cells moved onto it by the bounds' corner (`book-two.md` §4: a map framed by a margin of scenery)
 */
function placesOf(id) {
	const map = mapOf(id)
	const corner = { x: map?.bounds?.x ?? 0, z: map?.bounds?.z ?? 0 }
	const named = new Map([
		...(map?.points ?? []).map((each) => [each.name, { x: each.x, z: each.z }]),
		...(map?.regions ?? []).map((each) => [each.name, { x: each.shape.x, z: each.shape.z }])
	])
	return {
		corner,
		at(place) {
			if (typeof place !== 'string') return { x: place.x + corner.x, z: place.z + corner.z }
			const found = named.get(place)
			if (!found && map) throw new Error(`${id}: its map has no point or region "${place}"`)
			return found ?? { x: 0, z: 0 }
		}
	}
}

/** The deaths of a kind the cinematics give their units (`kill`), by cinematic and unit: `src/game/hows.json` */
export const HOWS = {}

/** A number of a tenth */
const tenth = (value) => Math.round(value * 10) / 10

/**
 * A cinematic of beats. Each beat: a `shot` (or a `rail` along a path of the map), its `lines`, and maybe a `choice`
 * (`{ name, question, options: [[id, key]…] }`) asked once its lines are said, and the spectacle of the table above
 */
export function cinematic(id, { name, beats, hour, params }) {
	const camera = []
	const dialog = []
	const ui = []
	const screen = []
	const fx = []
	const time = []
	const env = []
	const units = []
	const places = placesOf(id)
	let t = 1
	beats.forEach((beat, i) => {
		const start = t
		const cut = beat.transition
			? {
					transition: {
						id: beat.transition.kind,
						...(beat.transition.seconds && { seconds: beat.transition.seconds }),
						...(beat.transition.angle !== undefined && { angle: beat.transition.angle })
					}
				}
			: i > 0
				? { transition: 'dissolve' }
				: {}
		if (beat.rail)
			camera.push({
				at: start,
				value: { rail: beat.rail, from: 0, to: 1, distance: beat.distance ?? 16, pitch: beat.pitch ?? 0.7, yaw: 'along', smooth: true },
				...cut
			})
		else {
			const { drift, ...shotAt } = beat.shot
			const pose = { ...shotAt, ...places.at({ x: shotAt.x, z: shotAt.z }) }
			camera.push({ at: start, value: pose, ...cut })
			beat.drift = { ...pose, distance: tenth(pose.distance * drift) }
		}
		// a title card first: over black, before the beat's own lines
		if (beat.title) {
			const text = en[beat.title]
			if (text === undefined) throw new Error(`${id}: there are no words for ${beat.title}`)
			ui.push({ at: tenth(t), for: TITLE, ui: 'titleCard', layer: 'screen', props: { key: beat.title, text } })
			t += TITLE + GAP
		}
		for (const each of beat.lines ?? []) {
			const text = en[each.key]
			if (text === undefined) throw new Error(`${id}: there are no words for ${each.key}`)
			// a page stays a while longer: it is read, not heard; a long one as long as it takes to scroll
			const length = each.page ? (each.scroll ?? seconds(text) + 2) : seconds(text)
			if (each.page)
				ui.push({
					at: tenth(t),
					for: length,
					ui: 'ledgerPage',
					layer: 'screen',
					props: { key: each.key, text, ...(each.scroll && { scroll: each.scroll }) },
					...(each.when && { when: each.when })
				})
			else dialog.push({ at: tenth(t), for: length, speaker: each.speaker, text, key: each.key, ...(each.when && { when: each.when }) })
			// a variant's line takes its time only once: the lines of one beat under conditions are said at the same time
			if (!each.when || !beat.together) t += length + GAP
		}
		if (beat.together) t += Math.max(...beat.lines.map((each) => seconds(en[each.key]))) + GAP
		if (beat.choice) {
			const { name: choice, question, options } = beat.choice
			dialog.push({
				at: tenth(t),
				choice,
				question: en[question],
				options: options.map(([option, key]) => ({ id: option, label: en[key] })),
				then: Object.fromEntries(options.map(([option]) => [option, 'continue']))
			})
			t += 0.5
		}
		t += beat.hold ?? 0.8
		const length = t - start
		if (!beat.rail && beat.drift) camera.push({ at: tenth(t - 0.2), value: beat.drift, path: 'smooth', ease: 'inOutSine' })

		// ---- the spectacle
		for (const each of beat.fx ?? []) {
			const where = each.on ?? places.at(each.at)
			fx.push({
				at: tenth(start + (each.delay ?? 0)),
				...(each.for !== null && { for: tenth(each.for ?? length - (each.delay ?? 0)) }),
				fx: each.fx,
				where,
				...(each.params && { params: each.params }),
				...(each.scale && { scale: each.scale })
			})
		}
		if (beat.shake) camera.push({ at: tenth(start + (beat.shakeAt ?? 0)), shake: beat.shake })
		if (beat.handheld) camera.push({ at: tenth(start), for: tenth(length), handheld: beat.handheld })
		if (beat.flash) screen.push({ at: tenth(start + (beat.flashAt ?? 0)), for: 0.6, flash: beat.flash, in: 0, out: 0.6 })
		if (beat.slow !== undefined) time.push({ at: tenth(start + (beat.slowAt ?? 0)), for: tenth(Math.min(SLOWEST, length)), rate: beat.slow })
		if (beat.run) time.push({ at: tenth(start), for: tenth(Math.min(beat.run, length)), rate: 1, run: true })
		const look = {
			...(beat.weather !== undefined && { weather: beat.weather }),
			...(beat.wind !== undefined && { wind: beat.wind }),
			...(beat.fog !== undefined && { fog: beat.fog })
		}
		if (Array.isArray(beat.hour)) {
			env.push({ at: tenth(start), value: { hour: beat.hour[0], ...look, over: tenth(length) } })
			env.push({ at: tenth(t), value: { hour: beat.hour[1] }, ease: 'inOutSine' })
		} else if (beat.hour !== undefined || Object.keys(look).length)
			env.push({ at: tenth(start), value: { ...(beat.hour !== undefined && { hour: beat.hour }), ...look, over: tenth(Math.min(length, 4)) } })
		for (const each of beat.kill ?? []) {
			units.push({ at: tenth(start), unit: each.unit, kill: true })
			if (each.how) (HOWS[id] ??= {})[each.unit] = each.how
		}
		for (const unit of beat.hide ?? []) units.push({ at: tenth(start), unit, hidden: true })
		for (const unit of beat.show ?? []) units.push({ at: tenth(start), unit, hidden: false })
		for (const each of beat.tint ?? []) units.push({ at: tenth(start), for: tenth(each.for ?? length), unit: each.unit, tint: each.color })
		for (const each of beat.clip ?? []) units.push({ at: tenth(start + (each.delay ?? 0)), unit: each.unit, clip: each.clip })
	})
	const length = tenth(t + 1)
	screen.unshift(
		{ at: 0, for: length, letterbox: 2.39, vignette: 0.25, in: 0.6, out: 0.8 },
		{ at: 0, for: 1.4, fade: 1, in: 0, out: 1.4 },
		{ at: length - 1, for: 1, fade: 1, in: 1, out: 0 }
	)
	if (hour !== undefined) env.unshift({ at: 0, value: { hour } })
	const lanes = [
		{ id: 'camera', kind: 'camera', items: camera.sort((a, b) => a.at - b.at) },
		{ id: 'screen', kind: 'screen', items: screen },
		{ id: 'dialog', kind: 'dialog', items: dialog },
		...(ui.length ? [{ id: 'ui', kind: 'ui', items: ui }] : []),
		...(env.length ? [{ id: 'env', kind: 'env', items: env }] : []),
		...(fx.length ? [{ id: 'fx', kind: 'fx', items: fx }] : []),
		...(time.length ? [{ id: 'time', kind: 'time', items: time }] : []),
		...(units.length ? [{ id: 'units', kind: 'units', items: units }] : [])
	]
	return { id, name, length, lanes, ...(params && { params }), play: { hold: true, back: true } }
}
