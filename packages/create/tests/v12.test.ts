/**
 * The project's own commands (`v12.mjs`) that need no game: `v12 save diff`, run as a person's shell runs it
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const bin = fileURLToPath(new URL('../v12.mjs', import.meta.url))
// the engine is found from the project it runs in: this package, in the repository's workspaces
const project = fileURLToPath(new URL('..', import.meta.url))
const made: string[] = []
afterEach(() => made.splice(0).forEach((where) => rmSync(where, { recursive: true, force: true })))

/** The command, its exit code and what it said */
function v12(args: string[]): { code: number; out: string } {
	try {
		return { code: 0, out: execFileSync('node', [bin, ...args], { cwd: project, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }
	} catch (error) {
		const failed = error as { status: number; stdout: string; stderr: string }
		return { code: failed.status, out: failed.stdout + failed.stderr }
	}
}

/** A save of a world with a footman, as `encodeSave` writes one (the parts a comparison reads) */
const saveOf = (health: number, hash = 'rules') => ({
	format: 1,
	game: 'test',
	hash,
	tick: 30,
	rng: 7,
	state: {},
	players: [{ init: { id: 1 }, resources: { gold: 500 }, state: {} }],
	entities: [{ id: 4, type: 'footman', owner: 1, health, pos: { x: 10, z: 10 } }]
})

function files(...saves: object[]): string[] {
	const where = mkdtempSync(join(tmpdir(), 'v12-save-'))
	made.push(where)
	return saves.map((save, i) => {
		const path = join(where, `${i}.json`)
		writeFileSync(path, JSON.stringify(save))
		return path
	})
}

describe('v12 save diff', () => {
	it('names the entity and field two saves first differ in, and exits 1', () => {
		const [a, b] = files(saveOf(420), saveOf(380))
		const { code, out } = v12(['save', 'diff', a, b])
		expect(code).toBe(1)
		expect(out).toContain(`They differ first at entities[id 4].health: 420 in ${a}, 380 in ${b}`)
	})

	it('says two saves are the same, the rules they were made with apart, and exits 0; a saved game holds its save as text', () => {
		const [a, b] = files(saveOf(420), { id: 'save-1', name: 'Before the wave', save: JSON.stringify(saveOf(420, 'other rules')) })
		expect(v12(['save', 'diff', a, b])).toEqual({ code: 0, out: 'The two saves are the same\n' })
	})

	it('says how it is used when it is not given two saves', () => {
		const { code, out } = v12(['save', 'diff', 'one.json'])
		expect(code).toBe(1)
		expect(out).toContain('v12 save diff <a> <b>')
	})
})
