import { errorFields, type Logger } from '@v12-engine/engine'
import type { UnitHudContext, UnitHudSystem, UnitHudSource } from './game/unitHud'
import type { ViewListener, ViewListeners } from './gameEvents'
import type { GameClientApi } from './clientApi'
import type { RendererFactory } from './render/kit'
import type { GameView } from './view'

/**
 * Keeps the frame going when a game's own code in it throws. The client runs the game's view every frame: its
 * renderers, its plates, the words it floats, its status lines, its card. One of them that throws is said once in
 * the log (category `view`), by its name, and is skipped from then on: what it decided is decided as if the game had
 * said nothing (the client's own plate, no status lines, the card as the client makes it), and the rest is drawn.
 *
 * Skipped for good, not tried again every frame: what throws once throws sixty times a second, and the log, and the
 * frame, would be full of it.
 *
 * @beta
 */
export class ViewGuard {
	/** The parts of the view skipped since they threw, by name: `status`, `renderers[0]`, `on[1] (waveStarted)` */
	readonly failed = new Set<string>()

	constructor(private readonly log: Logger) {}

	/** Says that `part` threw, the first time, and skips it from then on */
	fail(part: string, error: unknown): void {
		if (this.failed.has(part)) return
		this.failed.add(part)
		const { message } = errorFields(error)
		this.log.error('view', `the view's ${part} threw, and is skipped from now on: ${message}`, { part, error: errorFields(error) })
	}

	/**
	 * A function of the view, guarded: what it gives back while it works, what `fallback` gives back once it has thrown.
	 * Up to three arguments, passed on as they are (no array made for them: some are asked hundreds of times a frame)
	 */
	wrap<F extends (...args: any[]) => any>(part: string, run: F, fallback: F): F {
		let off = false
		return ((a?: unknown, b?: unknown, c?: unknown) => {
			if (off) return fallback(a, b, c)
			try {
				return run(a, b, c)
			} catch (error) {
				off = true
				this.fail(part, error)
				return fallback(a, b, c)
			}
		}) as F
	}

	/** Runs `run` unless `part` threw before; says so and skips it from then on when it throws now */
	run(part: string, run: () => void): void {
		if (this.failed.has(part)) return
		try {
			run()
		} catch (error) {
			this.fail(part, error)
		}
	}
}

const nothing = () => undefined

/**
 * The view, with what of it runs in the frame guarded (see `ViewGuard`): a copy, the game's own left as it is. What
 * runs when the player does something (`onPress`, `onKey`, `beforeSend`) is not: it is not the frame's, and an error
 * there is the page's to hear (`GameMount` logs it)
 */
export function guardView(view: GameView, guard: ViewGuard): GameView {
	// a function of the view guarded under its name (`hud.status`, `units.ring`), anything else as it is
	const wrap = <F>(part: string, run: F, fallback: NonNullable<F>): F =>
		typeof run === 'function' ? guard.wrap(part, run as any, fallback as any) : run
	const { hud, input, units } = view
	const selection = input?.selection
	return {
		...view,
		hud: hud && {
			...hud,
			cardButtons: wrap('hud.cardButtons', hud.cardButtons, () => []),
			editCard: wrap('hud.editCard', hud.editCard, (buttons) => buttons),
			status: wrap('hud.status', hud.status, () => []),
			actions: hud.actions?.map((action) => ({
				...action,
				enabled: action.enabled && guard.wrap(`hud.actions.${action.id}.enabled`, action.enabled, () => true),
				visible: action.visible && guard.wrap(`hud.actions.${action.id}.visible`, action.visible, () => true)
			})),
			stats: wrap('hud.stats', hud.stats, (_entity, lines) => lines),
			activity: wrap('hud.activity', hud.activity, nothing),
			alertFor: wrap('hud.alertFor', hud.alertFor, nothing),
			chatFor: wrap('hud.chatFor', hud.chatFor, nothing),
			onMessage: wrap('hud.onMessage', hud.onMessage, nothing)
		},
		input: input && {
			...input,
			selection: selection && {
				...selection,
				box: selection.box && guard.wrap('input.selection.box', selection.box, (inside) => inside),
				primary: selection.primary && guard.wrap('input.selection.primary', selection.primary, nothing),
				order: selection.order && guard.wrap('input.selection.order', selection.order, () => 0)
			},
			cursor: wrap('input.cursor', input.cursor, nothing)
		},
		units: {
			...units,
			hud: units.hud && {
				...units.hud,
				def: guardUnitHud('units.hud.def', units.hud.def, guard),
				system: units.hud.system && ((kit) => guardUnitHudSystem(units.hud!.system!(kit), guard)),
				bars: wrap('units.hud.bars', units.hud.bars, nothing)
			},
			ring: wrap('units.ring', units.ring, nothing),
			bloodFor: wrap('units.bloodFor', units.bloodFor, nothing),
			deathFor: wrap('units.deathFor', units.deathFor, nothing),
			constructionFor: wrap('units.constructionFor', units.constructionFor, nothing)
		},
		world: view.world && { ...view.world, lighting: wrap('world.lighting', view.world.lighting, nothing) },
		fx: view.fx && {
			...view.fx,
			for: wrap('fx.for', view.fx.for, nothing),
			abilities: view.fx.abilities && { ...view.fx.abilities, for: wrap('fx.abilities.for', view.fx.abilities.for, nothing) }
		},
		renderers: view.renderers?.map((make, index) => guardRenderer(make, `renderers[${index}]${make.name ? ` (${make.name})` : ''}`, guard)),
		on: guardListeners(view.on, guard)
	}
}

/** A plate or a HUD decided in code, guarded: the client's own for a unit, once it has thrown */
export function guardUnitHud<S extends UnitHudSource>(part: string, source: S | undefined, guard: ViewGuard): S | undefined {
	return typeof source === 'function'
		? (guard.wrap(part, source as any, ((_entity: unknown, context: UnitHudContext) => context.default()) as any) as S)
		: source
}

function guardUnitHudSystem(system: UnitHudSystem, guard: ViewGuard): UnitHudSystem {
	return {
		frame: (entries, dt) => guard.run('units.hud.system', () => system.frame(entries, dt)),
		dispose: system.dispose && (() => system.dispose!())
	}
}

/** A renderer of the game's own: made as it was (one that cannot be made is a game that cannot start), then guarded */
function guardRenderer(make: RendererFactory, part: string, guard: ViewGuard): RendererFactory {
	return (kit) => {
		const renderer = make(kit)
		return {
			sync: renderer.sync && ((changes) => guard.run(part, () => renderer.sync!(changes))),
			frame: (alpha, dt) => guard.run(part, () => renderer.frame(alpha, dt)),
			dispose: () => renderer.dispose()
		}
	}
}

/** The view's reactions to its events, each guarded: one that throws is said, and the others go on */
function guardListeners(on: ViewListeners | undefined, guard: ViewGuard): ViewListeners | undefined {
	if (!on) return on
	if (Array.isArray(on)) return on.map((listener, index) => guardListener(listener, `on[${index}] (${listener.event.id})`, guard))
	return Object.fromEntries(
		Object.entries(on).map(([id, reaction]) => [
			id,
			typeof reaction === 'function'
				? (payload: unknown, client: GameClientApi) => guard.run(`on.${id}`, () => reaction(payload, client))
				: {
						...reaction,
						params:
							typeof reaction.params === 'function'
								? guard.wrap(`on.${id}.params`, reaction.params as (payload: unknown) => undefined, () => undefined)
								: reaction.params,
						where: reaction.where && guard.wrap(`on.${id}.where`, reaction.where, () => undefined)
					}
		])
	)
}

function guardListener(listener: ViewListener, part: string, guard: ViewGuard): ViewListener {
	return { event: listener.event, run: (payload, client) => guard.run(part, () => listener.run(payload, client)) }
}
