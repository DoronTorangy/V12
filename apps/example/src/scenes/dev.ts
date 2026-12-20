import { composeGame, type ModDef, type WorkerSession } from '@v12-engine/engine'
import type { GameClient, GameView } from '@v12-engine/client'
import { asGameScene, type GameScene, type SceneContext } from '@v12-engine/client/app'
import { pickFiles } from '@v12-engine/client/kit'
import { assembleClient, importMap, type LiteViewParts, liteView, loadMap, loadPack, prepareGame, saveMap } from '@v12-engine/client'
import { goldRush } from '#example/games/goldRush/index'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import { type DevAbout, devAbout, devMap, devWorld, type DevWorldArgs } from './devWorld'
import { checkSandboxMap, SANDBOX_MAP } from './sandboxMap'
import { aiCommand, destroyBaseCommand, gustCommand, sandboxTools, seersDustCommand, targetsCommand, waveCommand } from './sandboxCommands'
import { MEADOW, SANDBOX_GRASS } from './sandboxGrass'
import { sandboxGrassView } from './grassLook'
import { experienceCommand, foliageCommand, type FoliageBrushAct, giveCommand, killCommand } from '@v12-engine/engine/debug'
import { SANDBOX_LAMPS } from './sandboxWorld'

/**
 * The dev sandbox: melee with a bit of everything (its own map file with a district for each part of the engine, a map
 * of the editor's, `?stress` and `?plain`, the Gold rush mod), played in the page or in the sandbox's worker
 * (`?worker`), with the debug panel's buttons and toggles (`sandboxPanel` below), a map file tested from the panel
 * among them (kept as the editor keeps it, and opened as the sandbox's map)
 */

/** A map's file picked, checked for the sandbox, kept under the sandbox's name and played */
function pickMapFile(say: (text: string) => void, openSandbox: (map: string) => void): void {
	void pickFiles({ accept: '.json,application/json' }).then(async ([file]) => {
		if (!file) return
		try {
			const map = await importMap(file)
			const { error } = checkSandboxMap(map)
			if (error) return say(error)
			await saveMap(map, SANDBOX_MAP)
			openSandbox(SANDBOX_MAP)
		} catch (reason) {
			say(reason instanceof Error ? reason.message : String(reason))
		}
	})
}

/** The sandbox's worker (`dev.worker.ts`), made at the first sandbox played in it and kept for the next */
let sandboxWorker: Worker | undefined
const workerOfSandbox = () => (sandboxWorker ??= new Worker(new URL('./dev.worker.ts', import.meta.url), { type: 'module' }))

const lite = (meleeView as GameView & { lite?: LiteViewParts }).lite ?? {}

/** The sandbox's view: melee's at the screen's own resolution, with the sandbox's grass beside melee's layers */
const sandboxView: GameView = liteView(
	{
		...meleeView,
		world: {
			...meleeView.world,
			sceneryBatching: { ...(typeof meleeView.world?.sceneryBatching === 'object' ? meleeView.world.sceneryBatching : {}), staticChunk: 64 },
			quality: { ...meleeView.world?.quality, pixels: 0, presets: { low: { renderScale: 1 }, medium: { renderScale: 1 }, high: { renderScale: 1 } } }
		}
	},
	{ ...lite, layers: { ...lite.layers, [SANDBOX_GRASS]: sandboxGrassView } }
)

/** The mods the sandbox can be played with, by id (`SceneArgs.mods`: the menu's Gold rush) */
const MODS: ModDef[] = [goldRush]

function modById(id: string): ModDef {
	const mod = MODS.find((candidate) => candidate.id === id)
	if (!mod) throw new Error(`There is no mod "${id}". There are: ${MODS.map((candidate) => candidate.id).join(', ')}`)
	return mod
}

export const devScene: GameScene = asGameScene({
	id: 'dev',
	name: 'Dev sandbox',
	async load({ canvas, overlay, args, goTo, client: asked }) {
		const mapId = args.map
		const game = composeGame(melee, [...(args.mods ?? []).map(modById), sandboxTools])
		const address = typeof location !== 'undefined' ? new URLSearchParams(location.search) : undefined
		const old = address?.has('plain') ? 'plain' : address?.has('stress') ? 'full' : undefined
		let map: DevWorldArgs['map']
		if (mapId) {
			map = (await loadMap(mapId)) ?? undefined
			if (!map) throw new Error('There is no such map in this browser. Open it in the editor and save it first, or load its file from the sandbox')
			const { error } = checkSandboxMap(map)
			if (error) throw new Error(error)
		}
		const worldArgs: DevWorldArgs = { map, mapId, old }
		const pack = mapId ? await loadPack(mapId) : undefined
		const inWorker = !!address?.has('worker') && !args.mods?.length && typeof Worker !== 'undefined'
		let ground: DevAbout
		let prepared: Awaited<ReturnType<typeof prepareGame>>
		if (inWorker) {
			prepared = await prepareGame({
				game: { id: game.id, rules: game, view: sandboxView },
				worker: workerOfSandbox(),
				workerArgs: worldArgs,
				debug: true,
				pack
			})
			ground = (prepared.session as WorkerSession).about as DevAbout
			prepared.lookAt = ground.base
		} else {
			const made = await devWorld(game, worldArgs)
			ground = devAbout(made)
			prepared = await prepareGame({
				game: { id: game.id, rules: game, view: sandboxView },
				world: () => made.world,
				player: made.human,
				debug: true,
				lookAt: made.base,
				pack
			})
		}
		const client = await assembleClient(prepared, { ...asked, canvas, overlay, view: sandboxView })
		client.renderScale = 1
		// the sandbox's own: torches along the road out of the base on its old map, lit at night
		if (old) for (const doodad of SANDBOX_LAMPS) client.doodads.add(doodad)
		if (ground.warning) {
			client.log.warn('game', ground.warning)
			client.ui.pushMessage(ground.warning, 'error', 15)
		}
		sandboxPanel(client, ground, prepared.session, { old: !!old, goTo, openSandbox: (map) => goTo('dev', { map, mods: args.mods }) })
		return client
	}
})

/** What the lights' toggle reads and writes: the world's lamps (`LiteWorldView.lights`) */
type Lamps = { lamps: { brightness?: number } | undefined }

/**
 * The sandbox's buttons and toggles on the debug panel, as `dev.ts` gives them (the enemy's AI, the map's lights out,
 * the editor, the districts' cameras, the tree brush, the grass, the cheats, the waves). They send the sandbox's
 * commands, the same wherever the world runs
 */
function sandboxPanel(
	client: GameClient,
	ground: DevAbout,
	session: { send(command: never): void },
	{ old, goTo, openSandbox }: { old: boolean; goTo: SceneContext['goTo']; openSandbox: (map?: string) => void }
): void {
	const { human, base } = ground
	const foe = ground.enemy ?? ground.creeps
	const rival = ground.enemy !== undefined && ground.enemyBase ? { id: ground.enemy, base: ground.enemyBase } : undefined
	const send = (command: unknown) => session.send(command as never)
	const tools = client.debugTools
	if (ground.enemy !== undefined) {
		const ai = ground.enemy
		let on = true
		tools.toggles.unshift({
			id: 'ai',
			label: 'Enemy AI',
			get: () => on,
			set: (value) => {
				on = value
				send(aiCommand.make({ owner: ai, on: value }))
			}
		})
	}
	// the map's lights out: the world's lamps dimmed to nothing
	{
		const lights = (client as unknown as { world: { lights: Lamps } }).world.lights
		let before: Lamps['lamps']
		tools.toggles.push({
			id: 'lights-off',
			label: 'Map lights off',
			get: () => before !== undefined,
			set: (value) => {
				if (value === (before !== undefined)) return
				if (value) {
					before = { ...lights.lamps }
					lights.lamps = { ...before, brightness: 0 }
					return
				}
				lights.lamps = before
				before = undefined
			}
		})
	}
	tools.actions.push({ id: 'editor', label: 'Map editor', run: () => goTo('editor') })
	tools.actions.push({ id: 'map-file', label: 'Test on a map file…', run: () => pickMapFile((text) => client.ui.pushMessage(text, 'error', 8), openSandbox) })
	if (ground.mapId) {
		const { mapId } = ground
		tools.actions.push(
			{ id: 'map-own', label: "Back to the sandbox's own map", run: () => openSandbox() },
			{ id: 'map-edit', label: 'Open this map in the editor', run: () => goTo('editor', { map: mapId }) }
		)
	}
	if (ground.devMap)
		for (const camera of devMap().cameras)
			tools.actions.push({
				id: `go-${camera.name}`,
				label: `Go to: ${camera.name}`,
				run: () => {
					client.camera.distance = camera.distance
					client.camera.lookAt(camera)
				}
			})
	tools.actions.push({
		id: 'trees',
		label: 'Tree brush',
		run: () => tools.setSpawnTool({ player: ground.neutral, unitType: 'tree', count: 1, brush: 4 })
	})
	const onGrass = (act: FoliageBrushAct, radius: number) => () => {
		const { x, z } = client.camera.focus
		send(foliageCommand.make({ act, layer: SANDBOX_GRASS, point: { x, z }, radius }))
	}
	const grassActions = [
		...(old ? [{ id: 'grass-go', label: 'Grass: go to the meadow', run: () => client.camera.lookAt(MEADOW) }] : []),
		{ id: 'grass-ignite', label: 'Grass: set alight where the camera looks', run: onGrass('ignite', 1.5) },
		{ id: 'grass-extinguish', label: 'Grass: put the fire out where the camera looks', run: onGrass('extinguish', 12) },
		{ id: 'grass-cut', label: 'Grass: cut where the camera looks', run: onGrass('cut', 4) },
		{ id: 'grass-regrow', label: 'Grass: grow back where the camera looks', run: onGrass('regrow', 12) },
		{
			id: 'grass-gust',
			label: 'Grass: a gust of wind where the camera looks',
			run: () => {
				const { x, z } = client.camera.focus
				send(gustCommand.make({ at: { x, z }, radius: 10, strength: 1.5 }))
			}
		}
	]
	const heroAt = () => {
		for (const entity of client.state.entities.values()) if (entity.owner === human && entity.level && !entity.hidden) return entity.pos
		return undefined
	}
	tools.actions.push(
		{ id: 'gold', label: 'Give 1000 of every resource', run: () => send(giveCommand.make({ amount: 1000 })) },
		{ id: 'xp', label: 'Give heroes 500 experience', run: () => send(experienceCommand.make({ amount: 500 })) },
		{
			id: 'targets',
			label: 'Practice targets: footmen and gryphons',
			run: () => {
				const hero = heroAt()
				send(targetsCommand.make({ owner: foe, at: hero ? { x: hero.x - 9, z: hero.z + 2 } : { x: base.x + 10, z: base.z + 8 } }))
			}
		},
		{
			id: 'ward',
			label: 'Hidden enemy ward, and Seer’s Dust',
			run: () => {
				send(seersDustCommand.make({}))
				tools.setSpawnTool({ player: foe, unitType: 'ward', count: 1, hidden: true })
			}
		},
		...(rival
			? [
					{
						id: 'wave',
						label: 'Send enemy attack wave',
						run: () => {
							const gap = Math.hypot(base.x - rival.base.x, base.z - rival.base.z) || 1
							const from = { x: rival.base.x + ((base.x - rival.base.x) / gap) * 17, z: rival.base.z + ((base.z - rival.base.z) / gap) * 17 }
							send(waveCommand.make({ owner: rival.id, from, to: base }))
						}
					},
					{ id: 'win', label: 'Destroy the enemy base', run: () => send(destroyBaseCommand.make({ owner: rival.id })) }
				]
			: []),
		{ id: 'lose', label: 'Destroy my base', run: () => send(destroyBaseCommand.make({ owner: human })) },
		...(ground.mapId ? [] : grassActions),
		{ id: 'kill', label: 'Kill selected', run: () => send(killCommand.make({ entities: [...client.controller.selection] })) }
	)
}
