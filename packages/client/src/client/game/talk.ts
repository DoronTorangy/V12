import type { ChatAudience } from '@v12-engine/engine'
import type { Message, ObjectiveState, ObjectiveStatus, SaidLine } from '@v12-engine/engine'
import { DialogQueue } from '../dialog'
import { FrameList } from '../frameList'
import type { GameClient } from '../GameClient'
import type { MapPing } from '../Minimap'
import type { ScreenText } from '../Overlay'
import type { PingDef } from './pingDefs'
import { PING_LIFT } from './pingLift'
import { alertWords, UnderAttack } from './alerts'
import { FloatingText, type FloatingOptions } from './floatingText'
import type { FloatDef } from './floats'
import type { SessionEventHandlers } from './frame'
import type { ProjectTo } from './unitHud'
import type { ShownPing } from './pingDefs'
import { cssOf, type PlayerPing, rgbOf } from './pings'

/** Seconds a ping's mark stays over its spot, where its def does not say */
const PING_SECONDS = 5

/**
 * What the player is told through reaches of the client: the game as this screen knows it, the HUD's state, the
 * sounds, the renderer's kit (a ping's rings and effect), the camera (taken to the last alert), the kinds of ping,
 * where a point of the world is on the screen, and the layer of what is pinned to the world (the floating words' HTML)
 */
export type ClientTalkHost = Pick<
	GameClient,
	'state' | 'session' | 'view' | 'ui' | 'sounds' | 'renderer' | 'camera' | 'pings' | 'pins' | 'guard' | 'project' | 'words'
>

/** What is said to the player is given of the client's own besides the host: the canvas of the view, whose size says what is in sight */
export interface ClientTalkParts {
	canvas: HTMLCanvasElement
	/**
	 * The pings' marks over the map, in the world (`FxPings` of the effects), made by what draws the world: none, a ping
	 * with `render: 'scene'` has no mark
	 */
	pingMarks?: () => PingMarks
	/** What the floating words are drawn with besides the overlay and the page: in the world (`FloatingOptions`) @internal */
	floats?: Pick<FloatingOptions, 'scene' | 'world'>
}

/** The pings' marks over the map in the world (`ClientTalkParts.pingMarks`) */
export interface PingMarks {
	/** A mark of a kind, in a colour (CSS), over a spot, for so many seconds */
	show(def: PingDef, color: string, x: number, z: number, seconds: number): void
	/** Pixels of the page from a mark's middle to its edge on the screen: what the label under it is put below */
	screenRadius(): number
	/** Moves time on */
	frame(dt: number): void
	dispose(): void
}

/** How long a spot marked on the minimap is kept for it, in milliseconds: longer than any is drawn */
const MAP_PING_KEPT = 10_000

/** The colour a line or a ping of one who watches is said in: no player's */
const WATCHER_COLOR = '#b9b4a6'

/**
 * What is said to the player (C1): the words and marks the game's events put up for them. An attack where they are not
 * looking (`alert`, `alerts`, `toLastAlert`), a ping heard (its rings, its mark and label, its line of chat, its sound), a
 * line of chat, a message, an objective given, done or failed, and a line of the rules' said through the dialog's queue
 * (`dialog`); the spots marked on the minimap (`mapPings`, `minimapPing`) and the words floated over the world
 * (`floating`, `client.floats`). Its `events` are the client's handlers of those events; its `frame` moves the marks
 * and the words on and gives the words over the world this frame, for the overlay
 */
export class ClientTalk {
	/** What of the player's is under attack where they are not looking, and the last of it (`toLastAlert`) */
	readonly alerts: UnderAttack
	/** Spots marked on the minimap (`minimapPing`). The minimap takes them away when they are done */
	readonly mapPings: MapPing[] = []
	/**
	 * The dialog said to the player (`DialogQueue`): a queue of lines with the first showing in the dialog box, the
	 * rules' lines (`talk`, `world.dialog.say`) and a cinematic's (`cut.say`, the dialog lane) in one, a cinematic's
	 * first while it plays; what was said (`history`), Enter (`next`)
	 */
	readonly dialog: DialogQueue
	/** The words and numbers floated over the world (`client.floats`): what the events float, and what code puts up @internal */
	readonly floating: FloatingText
	/** The pings' marks over the map, in the scene */
	private readonly pingMarks?: Pick<PingMarks, 'show' | 'screenRadius' | 'frame' | 'dispose'>
	/** The marks of pings the game draws itself (`PingDef.render`), until they say they are done */
	private readonly ownPings: { update(dt: number): boolean | void; dispose(): void }[] = []
	/** The words over the world this frame: the same list every frame */
	private readonly texts = new FrameList<ScreenText>()

	constructor(
		private readonly client: ClientTalkHost,
		parts: ClientTalkParts
	) {
		const { state, session, view, renderer, guard } = client
		const { terrain } = session
		const { canvas } = parts
		this.alerts = new UnderAttack(
			(entity) => state.mayCommand(entity),
			(x, z) => {
				const at = client.project(x, terrain.heightAt(x, z), z)
				return !!at && at.x >= 0 && at.y >= 0 && at.x <= canvas.clientWidth && at.y <= canvas.clientHeight
			},
			view.hud?.alertTiming
		)
		this.pingMarks = parts.pingMarks?.()
		this.floating = new FloatingText(state, terrain, {
			heightOf: (id) => renderer.heightOf(id),
			eases: (ease) => renderer.kit.eases.of(ease),
			focus: () => client.camera.focus,
			layer: () => client.pins.layer,
			...parts.floats,
			set: view.hud?.floats,
			fail: (part, error) => guard.fail(part, error)
		})
		this.dialog = new DialogQueue(
			{
				show: (line) => {
					const { ui, sounds } = client
					ui.setLine(line)
					sounds.say(line.voice, line.id, { always: true })
					return () => {
						if (ui.line()?.id === line.id) ui.setLine(null)
					}
				}
			},
			{
				speakers: () => client.view.cinematics?.speakers,
				// who speaks, called as the player's language calls them (`speaker.<id>`)
				name: (speaker, named) => client.words.name('speaker', speaker, named),
				look: () => client.ui.dialogLook(),
				speed: () => client.ui.dialogPrefs().textSpeed
			}
		)
	}

	/** What the client does with each of the game's events that is said to the player, by the event's type */
	readonly events: SessionEventHandlers = {
		damage: (event) => this.alert(event.id),
		ping: (event) => this.showPing(event),
		chat: (event) => this.showChat(event),
		message: (event) => this.client.ui.pushMessage(this.words(event.message), event.kind, event.seconds),
		objective: (event) => this.announce(event.objective, event.was),
		line: (event) => this.showLine(event.line),
		lineEnded: (event) => this.dialog.remove(event.id)
	}

	/** A message of the game's in the player's words and language, as the game's view has them */
	private words(message: Message): string {
		return this.client.words.message(message, this.client.state.viewer)
	}

	/** Marks a spot on the minimap for a few seconds (3, or `seconds`), in a CSS colour: an attack on the base, an objective */
	minimapPing(x: number, z: number, color = '#ffd23c', seconds?: number): void {
		this.mapPings.push({ x, z, color, at: performance.now(), ...(seconds !== undefined && { seconds }) })
	}

	/**
	 * Something of the player's was hit: told, where they are not looking, the way the game's view likes. What the client
	 * does for every hit it is told of; call it from code for one the game decides is an attack too (a spell landing near)
	 */
	alert(id: number): void {
		const { state, view, ui, sounds } = this.client
		const entity = state.get(id)
		const alert = entity && this.alerts.damaged(entity)
		if (!alert) return
		const look = view.hud?.alertFor?.(alert)
		if (look === null) {
			// no alert after all: nor one to go to
			this.alerts.last = undefined
			return
		}
		ui.pushMessage(look?.message ?? alertWords[alert.kind], 'error')
		sounds.play(look?.sound ?? view.sounds?.alert ?? view.sounds?.error, undefined, 0.8, 0, 'interface')
		this.minimapPing(alert.x, alert.z, look?.color ?? '#ff4b3a')
	}

	/** Takes the view to where the last alert was. Whether there was one */
	toLastAlert(): boolean {
		const alert = this.alerts.last
		if (!alert) return false
		this.client.camera.lookAt({ x: alert.x, z: alert.z })
		return true
	}

	/**
	 * A ping heard (indicators-plan P3), as its kind's def says (`client.pings`): nothing for a kind with no def. Its
	 * effect at the spot (two rings of its colour where it has none), its mark over the spot (in the scene over
	 * everything, on the overlay, or the game's own) with its label under it, its ring on the minimap, its sound, and
	 * its line in the chat, a click on which looks there
	 */
	private showPing(ping: PlayerPing): void {
		const { state, view, ui, sounds, pings, renderer } = this.client
		const def = pings.def(ping.kind)
		if (!def) return
		const player = state.player(ping.player)
		// one who watches pinged it: by their name, in the colour of no player's
		const name = ping.by ?? player.name
		const color = def.color ?? (ping.by !== undefined ? WATCHER_COLOR : cssOf(player.color))
		const rgb = rgbOf(color) ?? player.color
		const { x, z } = ping
		const seconds = def.seconds ?? PING_SECONDS
		const { kit } = renderer
		if (def.fx) kit.fx.play(def.fx, { at: { x, z }, params: { color }, overFog: true })
		else {
			kit.ring(x, z, rgb, 0.4, 3)
			kit.ring(x, z, rgb, 0.2, 1.6)
		}
		// as long on the minimap as over the spot (`PingDef.seconds`)
		this.minimapPing(x, z, color, seconds)
		const shown: ShownPing = { def, player: ping.player, name, color, x, z, to: ping.to }
		const render = def.render ?? 'scene'
		if (render === 'scene') this.pingMarks?.show(def, color, x, z, seconds)
		else if (render === 'overlay')
			this.floating.show(
				{
					text: def.glyph ?? def.short ?? def.label,
					style: { color, size: 24, background: { color: 'rgba(10, 10, 14, 0.82)', padding: 7, radius: 18 }, icon: def.icon },
					motion: [{ pop: { from: 1.6, seconds: 0.2, ease: 'outBack' } }],
					seconds
				},
				{ kind: 'ping', x, z }
			)
		else this.ownPings.push(render(shown, kit as never))
		// what it is, under the mark: at its height, as far below as the mark is wide (the same at every zoom)
		const under = render === 'scene' ? { lift: PING_LIFT, below: (this.pingMarks?.screenRadius() ?? 14) + 16 } : { lift: undefined, below: 30 }
		this.floating.show(this.pingLabel(def, color, seconds, under.below), { kind: 'ping', x, z, lift: under.lift })
		sounds.play(def.sound ?? view.sounds?.ping ?? view.sounds?.click, undefined, 0.7, 0, 'interface')
		if (def.says !== false)
			ui.pushChat({
				name,
				color: ping.by !== undefined ? WATCHER_COLOR : cssOf(player.color),
				text: def.says ?? def.label,
				to: ping.to,
				at: def.focus === false ? undefined : { x, z }
			})
		pings.heard(shown)
	}

	/** The word under a ping's mark: its label in its colour, standing, fading out at the end */
	private pingLabel(def: { label: string; short?: string }, color: string, seconds: number, below: number): FloatDef {
		return { text: def.label, style: { color, size: 14 }, motion: [], seconds, offset: { y: below }, follow: false }
	}

	/** A line of chat: who said it, in their colour, through the game's view where it has a say */
	private showChat(said: { player: number; text: string; to: ChatAudience; by?: string }): void {
		const { state, view, ui, sounds } = this.client
		const player = state.player(said.player)
		// one who watches said it: by their name, in the colour of no player's
		const name = said.by ?? player.name
		const text = view.hud?.chatFor ? view.hud.chatFor({ player: said.player, text: said.text, to: said.to, name }) : said.text
		if (text === null) return
		ui.pushChat({ name, color: said.by !== undefined ? WATCHER_COLOR : cssOf(player.color), text: text ?? said.text, to: said.to })
		sounds.play(view.sounds?.chat, undefined, 0.5, 0, 'interface')
	}

	/**
	 * Says a line of the rules' to the player, through the dialog's queue: shown now, or after a cinematic's lines
	 * while one plays, with its voice (its recording, or what its speaker sounds like) as it shows. It lasts its
	 * seconds of the game's time from when it shows; one of `Infinity` waits to be moved on
	 */
	private showLine(line: SaidLine): void {
		const { session, state, view } = this.client
		const { tickRate } = session
		// the unit that says it: its face, framed as the speaker's portrait says where that is a face
		const look = view.cinematics?.speakers?.[line.speaker]?.portrait
		const face = line.unit === undefined ? undefined : { ...(typeof look === 'object' && look), unit: line.unit }
		this.dialog.say(
			{
				speaker: line.speaker,
				text: this.words(line.text),
				voice: view.cinematics?.voices?.[line.text.key],
				...(face && { portrait: face }),
				...(line.emotion !== undefined && { emotion: line.emotion }),
				...(!Number.isFinite(line.seconds) && { waits: true })
			},
			{
				from: 'rules',
				id: line.id,
				clock: () => state.tick / tickRate,
				onShow: (info) => {
					info.endsAt = state.tick + Math.round(line.seconds * tickRate)
				},
				// the rules said it, the rules end it: they hear the player asked
				onNext: () => session.send({ type: 'skipLine' })
			}
		)
	}

	/** Says when an objective is given, done or failed. How far along one is shows on its panel, and is not said */
	private announce(objective: ObjectiveState, was: ObjectiveStatus | undefined): void {
		const key =
			was === undefined
				? 'objectiveNew'
				: objective.status === 'done'
					? 'objectiveDone'
					: objective.status === 'failed'
						? 'objectiveFailed'
						: undefined
		if (!key) return
		this.client.ui.pushMessage(this.words({ key, params: { text: this.words(objective.text) } }), objective.status === 'failed' ? 'error' : 'info', 5)
	}

	/**
	 * The marks and the words moved on by the frame: the pings' marks, the game's own marks (taken down once they say
	 * they are done), and the floating words, given back as the words over the world this frame, for the overlay
	 */
	frame(dt: number, projectTo: ProjectTo): FrameList<ScreenText> {
		const { texts, ownPings, mapPings } = this
		this.pingMarks?.frame(dt)
		// a minimap takes its pings off as it draws them; without one drawn they would pile up for the whole game
		const now = performance.now()
		while (mapPings.length && mapPings[0].at + Math.max(MAP_PING_KEPT, (mapPings[0].seconds ?? 0) * 1000) < now) mapPings.shift()
		for (let i = ownPings.length - 1; i >= 0; i--) {
			if (ownPings[i].update(dt) !== false) continue
			ownPings[i].dispose()
			ownPings.splice(i, 1)
		}
		const floating = this.floating.update(dt, projectTo)
		texts.clear()
		for (let i = 0; i < floating.count; i++) texts.add(floating.items[i])
		return texts
	}

	/** The pings' marks, the game's own and the floating words taken down */
	dispose(): void {
		this.pingMarks?.dispose()
		for (const own of this.ownPings.splice(0)) own.dispose()
		this.mapPings.length = 0
		this.floating.dispose()
	}
}
