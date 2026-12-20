import type { EditorClient, EditorPanel, EditorPanelDef, PanelSearchEntry } from '@v12-engine/editor'
import { filterBy, kit, NumberField } from '@v12-engine/client/kit'
import { createEffect, createRoot, on } from 'solid-js'
import { readWaves, siegeWaves, WAR_CAMP, type Wave, WAVE_UNITS, wavesFile, wavesOf } from './campaign/waves'

/*
 * The waves of the siege, in the campaign's editor: a panel of the game's own that lists them, finds them as they are
 * typed, and changes them: who comes, how often, for how much gold. They are the game's file
 * `src/campaign/waves.json`, written as they change (saved with the map, Ctrl+S), and undone like the rest (Ctrl+Z).
 * It shows where the picked wave comes out, as a ring on the map, moves that place with a click, says
 * how the waves go while the map is played here, and tells the other panels which wave is picked.
 */

/** The waves' file, from the game's folder (`src`) */
const FILE = 'campaign/waves.json'
/** Who can come in a wave */
const INVADERS = WAVE_UNITS

// what the waves panel says to the other panels, and what it offers them: typed for whoever listens or asks
declare module '@v12-engine/editor' {
	interface EditorEvents {
		'campaign.wave.picked': { wave: number }
	}
	interface EditorPanelApis {
		'campaign.waves': { pick(wave: number): void }
	}
}

/** A wave in a few words: "8 skeleton · every 1.2 s · 20 gold" */
const describe = (wave: Wave) =>
	`${wave.units.map((unit) => `${unit.count} ${unit.type}`).join(', ')} · every ${wave.interval} s · ${wave.bonus} gold`

/** The waves as they are, to keep apart from what changes next */
const copy = (waves: readonly Wave[]): Wave[] => waves.map((wave) => ({ ...wave, units: wave.units.map((unit) => ({ ...unit })) }))

/**
 * The waves the editor's game has, and the game played in its page: what each plays (`registry.setFile`), not the
 * game's module, which other worlds of the page and a server share
 */
function useWaves(editor: EditorClient, waves: Wave[]): void {
	editor.registry.setFile(wavesFile, waves)
	editor.world?.registry.setFile(wavesFile, copy(waves))
}

/**
 * The waves changed, as a step of the editor's history: the game plays them (`useWaves`), the file is written, and
 * Ctrl+Z puts back what they were. Steps of one field one after the other (a number dragged) are one step (`merge`)
 */
function change(editor: EditorClient, name: string, make: (waves: Wave[]) => void, merge?: string): void {
	const was = copy(siegeWaves(editor))
	const next = copy(siegeWaves(editor))
	make(next)
	const put = (waves: Wave[]) => {
		useWaves(editor, copy(waves))
		void editor.files.write(FILE, waves)
	}
	editor.history.step({ name, merge, do: () => put(next), undo: () => put(was) })
}

/** The point where the waves come out of the war camp */
const entryOf = (editor: EditorClient) => editor.map.points.find((point) => point.name === WAR_CAMP)

/** Draws the panel into its element, given the editor and its handle */
function mount(element: HTMLElement, editor: EditorClient, panel: EditorPanel): void {
	// kept in this browser with the panel: the wave picked
	const picked = panel.state('picked', 0)
	const filter = panel.filter({ placeholder: 'Find a wave: raider, 3, brute' })
	const pick = (wave: number) => {
		picked.set(Math.max(0, Math.min(wave, siegeWaves(editor).length - 1)))
		editor.bus.emit('campaign.wave.picked', { wave: picked.get() })
		draw()
	}
	// what it offers the other panels; and an entry of the search picked shows its wave
	panel.provide({ pick })
	panel.onReveal((id) => pick(Number(id)))

	const live = document.createElement('p')
	live.className = kit.classes.text({ kind: 'note', class: 'mt-1.5' })
	const list = document.createElement('div')
	list.setAttribute('role', 'listbox')
	list.className = 'mt-2 flex flex-col'
	const details = document.createElement('div')
	details.className = 'mt-3 flex flex-col gap-2'
	element.append(filter.element(), live, list, details)
	/** What the kit's fields drawn into the details take away, as they are drawn again */
	let fields: (() => void)[] = []
	/** A number of the wave's is being changed in its field: what is drawn again leaves the field be */
	let typing = false

	/** The list of waves, those the words typed find */
	const drawList = () => {
		const shown = filterBy(
			siegeWaves(editor).map((wave, index) => ({ wave, index })),
			filter(),
			({ wave, index }) => `wave ${index + 1} ${describe(wave)}${wave.units.some((unit) => unit.type === 'brute') ? ' brute' : ''}`
		)
		list.replaceChildren(
			...shown.map(({ wave, index }) => {
				const row = document.createElement('button')
				row.type = 'button'
				row.setAttribute('role', 'option')
				row.className = kit.classes.option()
				row.dataset.wave = String(index)
				if (index === picked.get()) row.dataset.state = 'checked'
				// (the letters the words typed were found in, marked: the kit's highlight)
				row.replaceChildren(`Wave ${index + 1}: `, kit.highlight(describe(wave), filter()))
				row.addEventListener('click', () => pick(index))
				return row
			})
		)
	}

	/** A number of the picked wave's, as a field of the kit's: each change a step, a drag one step */
	const numberField = (
		label: string,
		value: number,
		set: (wave: Wave, value: number) => void,
		options: { min: number; step: number; merge: string }
	) => {
		const row = document.createElement('label')
		row.className = 'flex items-center justify-between gap-2 text-[13px]'
		row.append(label)
		// the field, and what goes beside it, at the end of the line
		const end = document.createElement('div')
		end.className = 'flex items-center gap-1'
		const field = document.createElement('div')
		field.className = 'w-24'
		end.append(field)
		row.append(end)
		const wave = picked.get()
		fields.push(
			kit.render(field, NumberField, {
				value,
				min: options.min,
				step: options.step,
				size: 'sm',
				onValue: (next: number) => {
					typing = true
					try {
						change(editor, `${label} of wave ${wave + 1}`, (waves) => set(waves[wave], next), `campaign.wave.${wave}.${options.merge}`)
					} finally {
						typing = false
					}
				}
			})
		)
		return row
	}

	/** What the picked wave is, to change */
	const drawDetails = () => {
		const index = picked.get()
		const wave = siegeWaves(editor)[index]
		for (const gone of fields.splice(0)) gone()
		details.replaceChildren()
		if (!wave) return
		const title = document.createElement('h3')
		title.className = kit.classes.text({ kind: 'heading' })
		title.textContent = `Wave ${index + 1}`
		details.append(title)
		for (const [at, unit] of wave.units.entries()) {
			const row = numberField(unit.type, unit.count, (changed, count) => void (changed.units[at].count = count), {
				min: 1,
				step: 1,
				merge: `count.${at}`
			})
			row.lastElementChild!.append(
				kit.button('×', () => change(editor, `Take the ${unit.type} out of wave ${index + 1}`, (waves) => void waves[index].units.splice(at, 1)), {
					variant: 'ghost',
					size: 'icon-sm',
					tip: `Take the ${unit.type} out of this wave`
				})
			)
			details.append(row)
		}
		const more = document.createElement('div')
		more.className = 'flex flex-wrap gap-1'
		for (const type of INVADERS.filter((type) => !wave.units.some((unit) => unit.type === type)))
			more.append(
				kit.button(
					`+ ${type}`,
					() => change(editor, `Add ${type} to wave ${index + 1}`, (waves) => void waves[index].units.push({ type, count: 1 })),
					{
						size: 'sm'
					}
				)
			)
		details.append(more)
		details.append(
			numberField('Seconds between', wave.interval, (changed, value) => void (changed.interval = value), { min: 0.1, step: 0.1, merge: 'interval' })
		)
		details.append(
			numberField('Gold for beating it', wave.bonus, (changed, value) => void (changed.bonus = value), { min: 0, step: 5, merge: 'bonus' })
		)
		const buttons = document.createElement('div')
		buttons.className = 'flex flex-wrap gap-1'
		buttons.append(
			// a click in the scene, asked for by the panel: where the waves come onto the map
			kit.button('Move the war camp', () => moveEntry(), { size: 'sm', tip: 'Then click in the scene, where the waves come out' }),
			kit.button(
				'Take it out',
				() => {
					change(editor, `Take wave ${index + 1} out`, (waves) => void waves.splice(index, 1))
					pick(index)
				},
				{ size: 'sm', variant: 'danger' }
			)
		)
		details.append(buttons)
	}

	const moveEntry = () =>
		panel.pick({
			hint: 'Click where the waves come out (Esc: not now)',
			pick: ({ ground }) => {
				const entry = entryOf(editor)
				if (!ground) return
				if (entry) editor.edit((map) => map.markers.setPoint(entry.id, { x: ground.x, z: ground.z }), 'Move the war camp')
				else editor.edit((map) => void map.markers.addPoint(ground, 0, WAR_CAMP), 'Say where the war camp is')
			}
		})

	/** Where the picked wave comes in, as a ring on the map as big as the wave: made again as it or the points change */
	let undraw = () => {}
	const drawRing = () => {
		undraw()
		undraw = panel.draw(
			(lines) => {
				const entry = entryOf(editor)
				const wave = siegeWaves(editor)[picked.get()]
				if (!entry || !wave) return
				const count = wave.units.reduce((sum, unit) => sum + unit.count, 0)
				const colour = wave.units.some((unit) => unit.type === 'brute') ? [1, 0.3, 0.2] : [1, 0.75, 0.3]
				const middle = { x: entry.x, y: editor.doc.terrain.heightAt(entry.x, entry.z) + 0.3, z: entry.z }
				lines.circle(middle, 1 + Math.sqrt(count) / 2, colour, { width: 3 })
			},
			{ again: (changed) => changed.parts.has('points') }
		)
	}

	/** How the waves go while the map is played here: the running world's */
	const drawLive = () => {
		const world = editor.world
		if (!editor.playing() || !world) return void (live.textContent = `${siegeWaves(editor).length} waves`)
		const state = wavesOf(world)
		live.textContent =
			state.phase === 'idle'
				? `${siegeWaves(editor).length} waves: they come in the siege (the fort)`
				: `Played here: wave ${Math.min(state.wave + 1, siegeWaves(editor).length)} of ${siegeWaves(editor).length}, ${state.phase}`
	}

	const draw = () => {
		drawList()
		if (!typing) drawDetails()
		drawRing()
		drawLive()
		panel.setBadge(siegeWaves(editor).length)
	}
	draw()
	panel.onClose(() => {
		for (const gone of fields.splice(0)) gone()
	})
	// the waves changed (a step done or undone here, the file changed on disk), the words typed, the game played
	const offFile = editor.files.watch(FILE, (text) => {
		if (text !== undefined && text !== `${JSON.stringify(siegeWaves(editor), null, '\t')}\n`) useWaves(editor, readWaves(JSON.parse(text)))
		draw()
	})
	panel.onClose(offFile)
	panel.on('play.started', drawLive)
	panel.on('play.stopped', drawLive)
	panel.on('play.tick', drawLive)
	// the list follows the words typed (the filter is read as a Solid signal)
	createRoot((dispose) => {
		createEffect(on(filter, drawList, { defer: true }))
		panel.onClose(dispose)
	})
}

/** The campaign's waves panel, in the editor's own way of saying a panel */
export const wavesPanel: EditorPanelDef = {
	id: 'campaign.waves',
	name: 'Waves',
	icon: 'campaign.wave',
	side: 'right',
	// opens and closes it, the user's to move: W is the editor's, Shift+W the game's
	key: 'Shift+KeyW',
	// how many waves there are, on its icon, closed too
	badge: (editor) => siegeWaves(editor).length,
	header: {
		mount(element, { editor }) {
			element.append(
				kit.button(
					'Add',
					() => {
						change(editor, 'Add a wave', (waves) => void waves.push({ units: [{ type: 'raider', count: 4 }], interval: 1.5, bonus: 60 }))
						editor.panels.api('campaign.waves')?.pick(siegeWaves(editor).length - 1)
					},
					{ variant: 'ghost', size: 'sm', tip: 'Add a wave after the last' }
				)
			)
		}
	},
	// each wave, in the search of everything (and alone after `w`): picked, it is shown in the panel
	prefix: 'w',
	search: (editor): PanelSearchEntry[] =>
		siegeWaves(editor).map((wave, index) => ({
			id: String(index),
			label: `Wave ${index + 1}`,
			detail: describe(wave),
			words: `${wave.units.map((unit) => unit.type).join(' ')}${wave.units.some((unit) => unit.type === 'brute') ? ' brute' : ''}`
		})),
	mount
}
