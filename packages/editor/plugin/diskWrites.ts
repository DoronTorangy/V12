/**
 * How the dev server's plugins write the project's files (RV39): whole or not at all, and one at a time for each file.
 * A file is written beside itself under a name of its own, then put in its place (`rename`), so a reader (the dev
 * server, the game, a crash halfway) never sees half of it; and what reads a file, changes it and writes it back
 * (the data, the tuning, `assets.json`) waits for the one before on the same file, so two saves at once do not lose one
 */
import { randomBytes } from 'node:crypto'
import { rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'

/** What the files written on the way are called: hidden, and nothing a glob of the game's files takes */
const TEMP = /(^|[\\/])\.[^\\/]+\.[0-9a-f]{12}\.writing$/

/** Whether a file is one written on the way to its place (`writeWhole`): nothing to tell a page of, nor to load again */
export const isWriting = (file: string): boolean => TEMP.test(file)

/**
 * `rename` over a file: Windows refuses (`EPERM`, `EACCES`, `EBUSY`) while another rename or a reader has the file for
 * a moment, which a try again a few milliseconds later gets past; any other error, or the last try's, is thrown
 */
async function putInPlace(from: string, to: string): Promise<void> {
	for (let tries = 0; ; tries++) {
		try {
			return await rename(from, to)
		} catch (error) {
			const code = (error as NodeJS.ErrnoException).code
			if (tries >= 10 || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) throw error
			await new Promise((resolve) => setTimeout(resolve, 5 * (tries + 1)))
		}
	}
}

/** Writes a file whole: beside it first, then in its place. Nothing of it is there until all of it is */
export async function writeWhole(file: string, data: string | Uint8Array): Promise<void> {
	const writing = join(dirname(file), `.${basename(file)}.${randomBytes(6).toString('hex')}.writing`)
	try {
		await writeFile(writing, data)
		await putInPlace(writing, file)
	} catch (error) {
		await rm(writing, { force: true })
		throw error
	}
}

/** The last thing done to each file, by its path: what the next waits for */
const queued = new Map<string, Promise<unknown>>()

/**
 * Does `work` once what was asked of the same file before is done, and resolves as it does: a read, a change and a
 * write of one file never run into another's. Not to be nested on one file: the inner would wait for the outer
 */
export function oneAtATime<T>(file: string, work: () => Promise<T>): Promise<T> {
	const key = resolve(file)
	const before = queued.get(key) ?? Promise.resolve()
	const done = before.then(work, work)
	const settled = done.then(
		() => undefined,
		() => undefined
	)
	queued.set(key, settled)
	// let go of the file once nothing more waits on it
	void settled.then(() => {
		if (queued.get(key) === settled) queued.delete(key)
	})
	return done
}
