// What the page may ask of the disk, on the main process's side: records in the folders named here, and the two log
// files, nothing else. The page's words are not trusted as a path. No Electron here, so that the tests run it in Node.
import { mkdir, readdir, readFile, rename, rm, stat, writeFile, appendFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

/** The folders of records a page may name */
export const RECORD_FOLDERS = ['saves', 'settings']
/** The files of the log a page may name */
export const LOG_FILES = ['errors.log', 'errors.old.log']

function folderIn(base, folder) {
	if (!RECORD_FOLDERS.includes(folder)) throw new Error(`"${folder}" is not a folder of the app's`)
	return join(base, folder)
}

/**
 * The name of a record's file, from its id: the id itself where it is a plain name (letters, digits, `_`, `-` and dots,
 * not first), and otherwise the id written in letters and digits (base64url) after a `~`, which no plain name has: a
 * checkpoint's id has colons and braces in it. Nothing that moves out of the folder either way. A very long id is
 * named by its hash
 */
export function fileNameOf(id) {
	if (typeof id !== 'string' || !id) throw new Error(`"${id}" is not the id of a record`)
	if (/^[\w-][\w.-]{0,119}$/.test(id)) return id
	const written = Buffer.from(id).toString('base64url')
	return written.length <= 160 ? `~${written}` : `~h${createHash('sha256').update(id).digest('base64url')}`
}

function recordIn(base, folder, id) {
	return join(folderIn(base, folder), `${fileNameOf(id)}.json`)
}

function logIn(base, file) {
	if (!LOG_FILES.includes(file)) throw new Error(`"${file}" is not a file of the log`)
	return join(base, file)
}

/** The records under the app's data folder, as text, each whole on the disk or not at all */
export function recordFiles(base) {
	return {
		async list(folder) {
			const path = folderIn(base, folder)
			let names
			try {
				names = await readdir(path)
			} catch {
				return []
			}
			const texts = await Promise.all(
				names.filter((name) => name.endsWith('.json')).map((name) => readFile(join(path, name), 'utf8').catch(() => undefined))
			)
			return texts.filter((text) => text !== undefined)
		},
		read: (folder, id) => readFile(recordIn(base, folder, id), 'utf8').catch(() => undefined),
		async write(folder, id, text) {
			const file = recordIn(base, folder, id)
			await mkdir(folderIn(base, folder), { recursive: true })
			const partial = `${file}.tmp`
			try {
				await writeFile(partial, text)
				await rename(partial, file)
			} catch (error) {
				await rm(partial, { force: true })
				throw error
			}
		},
		remove: (folder, id) => rm(recordIn(base, folder, id), { force: true })
	}
}

/** The two files of the error log, in the system's folder of the app's logs */
export function logFiles(base) {
	return {
		async append(file, text) {
			await mkdir(base, { recursive: true })
			await appendFile(logIn(base, file), text)
		},
		size: (file) =>
			stat(logIn(base, file)).then(
				(found) => found.size,
				() => 0
			),
		rename: async (from, to) => rename(logIn(base, from), logIn(base, to))
	}
}
