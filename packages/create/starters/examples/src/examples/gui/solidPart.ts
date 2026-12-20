/**
 * A part of the HUD written in Solid: a component, given to the HUD as a widget (`HudWidgetDef.component`). No JSX:
 * a project made from this starter has no Solid compiler in its build, so the markup is Solid's tagged template
 * (`solid-js/html`), which is the same components and signals with nothing to compile. It is built from the client's
 * kit (`@v12-engine/client/kit`: `Panel`, `Meter`, `Button`), so it takes the HUD's theme, and from the HUD's own
 * signals (`client.ui.selection()`), so it changes as they do
 */
import { Button, Meter, Panel } from '@v12-engine/client/kit'
import type { GameClientApi, HudWidgetDef } from '@v12-engine/client'
import { createSignal, For, Index, onCleanup, Show } from 'solid-js'
import html from 'solid-js/html'
import { ENEMY, PLAYER } from '../common/units'
import { charge, resetCamp } from './index'

/** A side as the part shows it: how many stand, their health and the most they had */
interface Side {
	name: string
	owner: number
	alive: number
	health: number
	most: number
}

/** Each side's strength now, from the snapshot the screen was sent last */
function sides(client: GameClientApi, most: Map<number, number>): Side[] {
	const { entities } = client.session.snapshot()
	return [
		{ name: 'Yours', owner: PLAYER },
		{ name: 'Theirs', owner: ENEMY }
	].map(({ name, owner }) => {
		const units = entities.filter((each) => each.owner === owner && each.health > 0)
		const health = units.reduce((sum, each) => sum + each.health, 0)
		// the most a side had since it was last laid out: what its meter is full at
		const full = units.reduce((sum, each) => sum + (each.maxHealth ?? each.health), 0)
		most.set(owner, Math.max(most.get(owner) ?? 0, full))
		if (units.length && health >= (most.get(owner) ?? 0)) most.set(owner, full)
		return { name, owner, alive: units.length, health, most: most.get(owner) || 1 }
	})
}

/**
 * The army's part: each side's strength as a meter, what is selected counted by type (a button for each selects just
 * those), and the two orders of the camp. Solid runs it once; what it reads of signals (`client.ui.selection()`,
 * `strength()`) it keeps up to date by itself
 */
function ArmyPart(props: { client: GameClientApi }) {
	const { client } = props
	const most = new Map<number, number>()
	const [strength, setStrength] = createSignal(sides(client, most))
	const timer = setInterval(() => setStrength(sides(client, most)), 250)
	onCleanup(() => clearInterval(timer))

	/** What is selected, by type: its name, how many, and their ids */
	const picked = () => {
		const groups = new Map<string, { name: string; ids: number[] }>()
		for (const item of client.ui.selection()) {
			const group = groups.get(item.typeId) ?? { name: item.name, ids: [] }
			group.ids.push(item.id)
			groups.set(item.typeId, group)
		}
		return [...groups.values()]
	}

	// styled with the theme's variables (`--vg-accent`, `--vg-muted-foreground`): it follows the HUD's theme as the kit does
	return html`
		<${Panel} padding="md" style="width:260px;pointer-events:auto;display:flex;flex-direction:column;gap:8px">
			<div style="font-family:var(--vg-typeface-display);color:var(--vg-accent);font-size:17px;letter-spacing:.04em">The army</div>
			<div style="font-size:11px;color:var(--vg-muted-foreground);margin-top:-4px">A Solid component, in the HUD's place on the left</div>
			<${Index} each=${strength}>
				${(side: () => Side) => html`
					<div style="display:flex;flex-direction:column;gap:4px">
						<div style="display:flex;justify-content:space-between;font-size:13px">
							<span>${() => side().name}</span>
							<span style="color:var(--vg-muted-foreground)">${() => side().alive} standing</span>
						</div>
						<${Meter} value=${() => side().health} max=${() => side().most} kind=${() => (side().owner === PLAYER ? 'health' : 'health-low')} />
					</div>
				`}
			<//>
			<div style="font-size:12px;color:var(--vg-muted-foreground);margin-top:4px">Selected</div>
			<${Show}
				when=${() => picked().length > 0}
				fallback=${html`<div style="font-size:12px;color:var(--vg-faint-foreground)">nothing: drag a box round some</div>`}
			>
				<div style="display:flex;flex-wrap:wrap;gap:4px">
					<${For} each=${picked}>
						${(group: { name: string; ids: number[] }) =>
							html`<${Button} size="sm" onClick=${() => client.controller.select(group.ids)} tip="Select just these"
								>${group.ids.length} × ${group.name}<//
							>`}
					<//>
				</div>
			<//>
			<div style="display:flex;gap:8px;margin-top:4px">
				<${Button} variant="primary" onClick=${() => client.session.send(charge.make({}))}>Charge<//>
				<${Button} onClick=${() => client.session.send(resetCamp.make({}))}>Lay out again<//>
			</div>
		<//>
	`
}

/** The part as the HUD takes it: on the left over the map, drawn by the component above */
export const armyPart = (client: GameClientApi): HudWidgetDef => ({
	id: 'gui.army',
	place: 'left',
	component: () => ArmyPart({ client }) as ReturnType<NonNullable<HudWidgetDef['component']>>
})
