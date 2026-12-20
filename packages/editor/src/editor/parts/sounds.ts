import type { SoundDef, SoundsFile } from '@v12-engine/client'
import { laidFile, SOUNDS_FILE, laySounds, writtenSound } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'

/**
 * What the sounds part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type SoundsHost = Pick<EditorClient, 'assets' | 'changes' | 'drawing' | 'files' | 'history' | 'takeFile' | 'view'>

/**
 * How the game's sounds are played (campaign plan EQ9), as its `sounds.json` says (`SOUNDS_FILE`, `SoundDef`): each
 * sound's volume, how much higher or lower each time, its reach and cutoff, its bus. Read from the game's files, laid
 * at once over the view here and in a game played here, written as a step of the history (a change until the map is
 * saved, Ctrl+S); played as it says. What the Sounds panel does, in code
 *
 * A part of the editor, as it gives it (`editor.sounds`)
 *
 * @beta
 */
export class EditorSounds {
	/** The file as it was read from the game's files, or last written: none until `load` */
	private read?: SoundsFile
	/** What was wrong with the file as it was last read */
	private wrong?: string
	private loading?: Promise<SoundsFile>

	/** @internal */
	constructor(private readonly host: SoundsHost) {}

	/** Every sound there is to define, by name: the game's folder's, the shared ones and the map's (the Assets index's). Known once `assets.ready` */
	names(): string[] {
		return this.host.assets.soundNames()
	}

	/** The game's `sounds.json` as the editor has it: as read or last written, else as the view laid it; empty for none */
	file(): SoundsFile {
		return this.read ?? laidFile(this.host.view, SOUNDS_FILE)?.file ?? {}
	}

	/** What is wrong with the game's `sounds.json`, where it could not be read: none when it reads */
	error(): string | undefined {
		return this.wrong
	}

	/** What the game's `sounds.json` says of a sound: nothing said for one it does not have */
	def(name: string): SoundDef {
		return this.file()[name] ?? {}
	}

	/** How every sound is played as the game's view says with its `sounds.json` over it: what a game played here hears */
	defs(): Record<string, SoundDef> {
		return laySounds(this.host.view.sounds?.defs, this.file())
	}

	/**
	 * Reads the game's `sounds.json` from its files (again, after it changed on disk: `text`, as `files.watch` tells it)
	 * and lays it over the view at once. A file that does not read is left as it was, and what is wrong kept (`error`)
	 */
	load(text?: string): Promise<SoundsFile> {
		const reading = (text !== undefined ? Promise.resolve(text) : this.host.files.read(SOUNDS_FILE.name)).then(
			(found) => {
				try {
					this.take(found ? SOUNDS_FILE.read(JSON.parse(found)) : {})
					this.wrong = undefined
				} catch (problem) {
					this.wrong = problem instanceof Error ? problem.message : String(problem)
					this.host.changes.mark('files')
				}
				return this.file()
			},
			() => (this.take({}), this.file())
		)
		this.loading = reading
		return reading
	}

	/**
	 * Sets how a sound is played, as a step of the history: its fields over what the file says (`undefined` takes a
	 * field out, and a sound with nothing left is out of the file), or `null` for nothing said of it. Changes with the
	 * same `merge` key one after another (a slider dragged) are one step. Settles once the file is read and written
	 */
	async set(name: string, change: SoundDef | null, merge?: string): Promise<void> {
		await (this.loading ?? this.load())
		const before = this.file()
		const def = change === null ? undefined : writtenSound({ ...before[name], ...change })
		const { [name]: _, ...others } = before
		const after: SoundsFile = def ? { ...others, [name]: def } : others
		if (SOUNDS_FILE.text(after) === SOUNDS_FILE.text(before)) return
		this.host.history.step({
			name: change === null ? `Forget how ${name} is played` : `Set how ${name} is played`,
			do: () => this.write(after),
			undo: () => this.write(before),
			merge: merge && `sounds:${name}:${merge}`
		})
	}

	/**
	 * Plays a sound as the file says it (or as `def` says, before it is written), at once and not from a place of the
	 * map: on the map's sounds while they are heard, else on a player of its own. Whether there was a file of it to play
	 */
	play(name: string, def: SoundDef = this.defs()[name] ?? {}): boolean {
		return this.host.drawing.audition(name, def)
	}

	/** The file as it is now, laid over the view here and in a game played here */
	private take(file: SoundsFile): void {
		this.read = file
		this.host.takeFile(SOUNDS_FILE, file)
		this.host.drawing.soundsDefined()
	}

	/** The file as it is now, laid at once and written into the game's files */
	private write(file: SoundsFile): void {
		this.take(file)
		void this.host.files.write(SOUNDS_FILE.name, SOUNDS_FILE.text(file))
	}
}
