/**
 * The command line (`cli.mjs`): its help and its list, a project made from flags alone in a child process as `npm
 * create` runs it, and the questions a person answers, answered here by a stand-in for clack
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error: a module of plain JavaScript, as it is published
import { needsShell, packageManagerOf, run } from '../cli.mjs'

const bin = fileURLToPath(new URL('../bin.mjs', import.meta.url))
const made: string[] = []
const folder = () => {
	const where = mkdtempSync(join(tmpdir(), 'v12-cli-'))
	made.push(where)
	return where
}
afterEach(() => made.splice(0).forEach((where) => rmSync(where, { recursive: true, force: true })))

/** Who commits, for git where the machine running the tests has nobody set */
const who = { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com' }

/** The command as a person's shell runs it, with nobody to answer (no terminal) */
const command = (args: string[], cwd = tmpdir()) =>
	execFileSync('node', [bin, ...args], {
		cwd,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
		env: { ...process.env, ...who, npm_config_user_agent: '' }
	})

/** Commands run in a folder, kept in place of running them */
const commands = () => {
	const ran: string[] = []
	const exec = (command: string, args: string[]) => {
		ran.push([command, ...args].join(' '))
		return command === 'git' && args[0] === 'rev-parse' ? 'false' : ''
	}
	return { ran, exec }
}

const CANCEL = Symbol('cancel')
/** Clack with its questions answered in turn from `answers`, and what it was asked kept */
const prompts = (answers: unknown[]) => {
	const asked: string[] = []
	const said: string[] = []
	const answer = async ({ message }: { message: string }) => {
		asked.push(message)
		return answers.shift()
	}
	return {
		asked,
		said,
		intro: (text: string) => said.push(text),
		outro: (text: string) => said.push(text),
		note: (text: string) => said.push(text),
		cancel: (text: string) => said.push(text),
		log: { step: (text: string) => said.push(text), warn: (text: string) => said.push(text) },
		isCancel: (value: unknown) => value === CANCEL,
		text: answer,
		select: answer,
		multiselect: answer,
		confirm: answer
	}
}

describe('the command line', () => {
	it('says what it takes, with the starters and examples', () => {
		const help = command(['--help'])
		for (const flag of [
			'--starter',
			'--name',
			'--editor',
			'--no-editor',
			'--server',
			'--tests',
			'--no-tests',
			'--desktop',
			'--no-desktop',
			'--git',
			'--no-git',
			'--install',
			'--no-install',
			'--source',
			'--package-manager',
			'--yes',
			'--list',
			'--version',
			'--help'
		])
			expect(help).toContain(flag)
		expect(help).toMatch(/Servers:\n {2}single/)
		expect(help).toMatch(/Starters:\n {2}empty [^]*\n {2}melee /)
		expect(help).toContain('Examples:')
		for (const line of help.split('\n')) expect(line.length, line).toBeLessThanOrEqual(80)
	})

	it('lists the starters and makes nothing', () => {
		const where = folder()
		expect(command(['--list'], where)).toMatch(/^empty +Hello world: .*\n(.*\n)*melee +Melee(.*\n)*campaign +A campaign/)
		expect(existsSync(join(where, 'my-game'))).toBe(false)
	})

	it('makes a project from flags alone, asking nothing where nobody can answer', () => {
		const where = folder()
		const said = command(['orc-wars', '--starter', 'melee', '--name', 'Orc Wars', '--no-git'], where)
		expect(said).toContain('Orc Wars, in orc-wars')
		const project = JSON.parse(readFileSync(join(where, 'orc-wars/package.json'), 'utf8'))
		expect(project.name).toBe('orc-wars')
		expect(readFileSync(join(where, 'orc-wars/src/melee/index.ts'), 'utf8')).toContain("name: 'Orc Wars'")
		expect(readFileSync(join(where, 'orc-wars/src/maps/bay.vgmap.json'), 'utf8')).toContain('"game": "orc-wars"')
	})

	it('refuses a starter there is not, and a name it cannot write, before making anything', () => {
		const where = folder()
		expect(() => command(['game', '--starter', 'chess'], where)).toThrow(/no starter "chess"/)
		expect(() => command(['game', '--name', "Bob's war"], where)).toThrow(/without quotes/)
		expect(existsSync(join(where, 'game'))).toBe(false)
	})

	it('asks a person for the folder, the starter, the name, the parts, a repository and an install', async () => {
		const where = folder()
		const asked = prompts([join(where, 'mine'), 'melee', 'The Last Knight', ['editor', 'tests'], 'none', false, true])
		const { ran, exec } = commands()
		const project = await run(['node', 'create'], { ask: true, prompts: asked, log: () => {}, exec })
		// no ratings asked of a game with no server
		expect(asked.asked).toHaveLength(7)
		expect(project).toMatchObject({
			title: 'The Last Knight',
			editor: true,
			server: 'none',
			tests: true,
			desktop: false,
			git: false,
			installed: true
		})
		expect(ran).toContain('npm install')
		expect(readFileSync(join(where, 'mine/index.html'), 'utf8')).toContain('<title>The Last Knight</title>')
		expect(existsSync(join(where, 'mine/server.ts'))).toBe(false)
	})

	it('asks only for what the flags did not say', async () => {
		const where = folder()
		const asked = prompts(['Duel'])
		const { exec } = commands()
		await run(
			[
				'node',
				'create',
				join(where, 'duel'),
				'--starter',
				'melee',
				'--editor',
				'--server',
				'single',
				'--no-ratings',
				'--no-tests',
				'--assets',
				'--no-desktop',
				'--no-git',
				'--no-install'
			],
			{
				ask: true,
				prompts: asked,
				log: () => {},
				exec
			}
		)
		expect(asked.asked).toEqual([expect.stringMatching(/called/)])
	})

	it('makes nothing when a question is cancelled', async () => {
		const where = folder()
		const asked = prompts([join(where, 'mine'), CANCEL])
		expect(await run(['node', 'create'], { ask: true, prompts: asked, log: () => {} })).toBeUndefined()
		expect(asked.said).toContain('Nothing was made.')
		expect(existsSync(join(where, 'mine'))).toBe(false)
	})

	it('takes the shared art unless told not to, and cannot leave it out of melee', async () => {
		const where = folder()
		const quiet = { ask: false, log: () => {}, exec: commands().exec }
		const plain = await run(['node', 'create', join(where, 'plain'), '--yes', '--no-git'], quiet)
		expect(plain).toMatchObject({ assets: true })
		const bare = await run(['node', 'create', join(where, 'bare'), '--yes', '--no-git', '--no-assets'], quiet)
		expect(bare).toMatchObject({ assets: false })
		await expect(run(['node', 'create', join(where, 'melee'), '--yes', '--no-git', '--starter', 'melee', '--no-assets'], quiet)).rejects.toThrow(
			/--no-assets cannot go with it/
		)
		expect(existsSync(join(where, 'melee'))).toBe(false)
	})

	it('asks nothing with --yes', async () => {
		const where = folder()
		const asked = prompts([])
		const { ran, exec } = commands()
		const project = await run(['node', 'create', join(where, 'quick'), '--yes'], { ask: true, prompts: asked, log: () => {}, exec })
		expect(asked.asked).toEqual([])
		// the command line's starter is the smallest, with every part, a repository, and no install
		expect(project).toMatchObject({ title: 'Quick', starter: 'empty', editor: true, server: 'single', tests: true, git: true, installed: false })
		expect(ran).toContain('git init --quiet')
		expect(ran).not.toContain('npm install')
	})

	it('says nothing is made in a folder with something in it, before it asks', async () => {
		const where = folder()
		writeFileSync(join(where, 'mine.txt'), 'mine')
		const asked = prompts([])
		await expect(run(['node', 'create', where], { ask: true, prompts: asked, log: () => {} })).rejects.toThrow(/not empty/)
		expect(asked.asked).toEqual([])
	})

	it('leaves out the parts it is told to', () => {
		const where = folder()
		command(['bare', '--no-editor', '--server', 'none', '--no-tests', '--no-git'], where)
		for (const file of ['server.ts', 'src/editor.ts', 'tests', '.git']) expect(existsSync(join(where, 'bare', file)), file).toBe(false)
		expect(() => command(['other', '--server', 'mmo'], where)).toThrow(/Allowed choices are single, rooms, none/)
	})

	it('makes a desktop app only when asked, and says how it opens', () => {
		const where = folder()
		const said = command(['quest', '--desktop', '--no-git'], where)
		expect(said).toContain('npm run app opens it in a window of its own')
		expect(existsSync(join(where, 'quest/electron/main.mjs'))).toBe(true)
		expect(JSON.parse(readFileSync(join(where, 'quest/package.json'), 'utf8')).scripts.app).toBe('node electron/dev.mjs')
		const plain = command(['plain', '--no-git'], where)
		expect(plain).not.toContain('npm run app')
		expect(existsSync(join(where, 'plain/electron'))).toBe(false)
	})

	it('makes a server of rooms, with ratings, and the page finds its games', () => {
		const where = folder()
		const said = command(['arena', '--starter', 'melee', '--server', 'rooms', '--ratings', '--no-git'], where)
		expect(said).toContain('/?find-game finds games on its server')
		const server = readFileSync(join(where, 'arena/server.ts'), 'utf8')
		expect(server).toContain('GameRooms.start')
		expect(server).toContain("createRatings({ file: 'ratings.json' })")
		const main = readFileSync(join(where, 'arena/src/main.ts'), 'utf8')
		expect(main).toContain('server: { rooms: true },')
		expect(main).not.toContain('server: true,')
		expect(readFileSync(join(where, 'arena/.gitignore'), 'utf8')).toMatch(/^ratings\.json$/m)
		expect(readFileSync(join(where, 'arena/README.md'), 'utf8')).toContain('`/?find-game`')
	})

	it('makes a git repository with a first commit, where it is not inside one', () => {
		const where = folder()
		command(['repo', '-y'], where)
		const log = execFileSync('git', ['log', '--oneline'], { cwd: join(where, 'repo'), encoding: 'utf8' })
		expect(log.trim().split('\n')).toHaveLength(1)
		expect(execFileSync('git', ['status', '--porcelain'], { cwd: join(where, 'repo'), encoding: 'utf8' })).toBe('')
		// inside it, a second project is not made a repository of its own
		command(['repo/games/second', '-y'], where)
		expect(existsSync(join(where, 'repo/games/second/.git'))).toBe(false)
	})

	it('runs git without a shell on Windows, whose commit message a shell would split', () => {
		expect(needsShell('git', 'win32')).toBe(false)
		expect(needsShell('npm', 'win32')).toBe(true)
		expect(needsShell('npm', 'linux')).toBe(false)
	})

	it('makes a project in the folder of a fresh git init', () => {
		const where = folder()
		execFileSync('git', ['init', '--quiet', 'fresh'], { cwd: where })
		const said = command(['fresh', '-y'], where)
		expect(said).toContain('in fresh')
		expect(existsSync(join(where, 'fresh/package.json'))).toBe(true)
	})

	it('says /?find-game, the address of the page, in the rooms server', () => {
		const where = folder()
		command(['arena', '--server', 'rooms', '--no-git'], where)
		expect(readFileSync(join(where, 'arena/server.ts'), 'utf8')).toContain('/?find-game')
		expect(readFileSync(join(where, 'arena/server.ts'), 'utf8')).not.toContain('/?online')
	})

	it('says and writes the words of the package manager it was run with, or was told', () => {
		expect(packageManagerOf('pnpm/9.12.0 npm/? node/v22.12.0 darwin arm64')).toBe('pnpm')
		expect(packageManagerOf('yarn/4.5.0 npm/? node/v22.12.0')).toBe('yarn')
		expect(packageManagerOf('bun/1.2.0')).toBe('bun')
		expect(packageManagerOf('')).toBe('npm')
		const where = folder()
		const said = command(['p', '--package-manager', 'pnpm', '--no-git'], where)
		expect(said).toMatch(/pnpm install\n {2}pnpm dev/)
		const readme = readFileSync(join(where, 'p/README.md'), 'utf8')
		expect(readme).toContain('`pnpm dev`')
		expect(readme).toContain('`pnpm test`')
		expect(readme).not.toMatch(/\bnpm (run|test|install)/)
		const project = JSON.parse(readFileSync(join(where, 'p/package.json'), 'utf8'))
		expect(project.scripts.server).toBe('tsx server.ts')
	})
})
