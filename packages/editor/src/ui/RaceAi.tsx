import { For } from 'solid-js'
import type { AiFlags, AiProfile, BuildOrderItem, AttackWave } from '@v12-engine/engine/ai'
import type { PanelClient } from '#editor/editor/panels'
import { Button, Label } from '@v12-engine/client/kit'
import { NumberField, SearchSelect, Select } from '@v12-engine/client/kit'
import { AiFields, type AiFieldsPart } from './AiFields'
import { Icon } from './icons'
import { follow, iconButton, note, row, rowName, title } from './shared'

/*
 * How the game's computers play a race (campaign plan AR4, `Rules.ai.races`), in the Data panel's Races: the
 * brain it plays with (AR3), the fields a map's computer has (`AiFields`), and what only a race says, the army it wants
 * (`plans.production.composition`) and where it builds what (`plans.build.placement`). Kept in `data.json`'s
 * `ai.races` with the rest of the data (Keep, Undo all)
 */

/** The buildings' roles a placement may be said for, beside the types themselves */
const BUILDING_ROLES = ['hall', 'supply', 'barracks', 'altar', 'workshop', 'tower', 'shop', 'topper']

/** The placements by name, with what each does */
const PLACEMENTS = [
	{ value: 'nearHome', label: 'Near home', detail: 'Rings around the base, the way to the mine kept clear' },
	{ value: 'byResource', label: 'On a deposit', detail: 'On the nearest deposit it is built on' },
	{ value: 'atEdge', label: 'At the edge', detail: 'At the base’s edge, the side the enemy comes from' },
	{ value: 'behind', label: 'Behind', detail: 'Away from the enemy' },
	{ value: 'cluster', label: 'Beside its kind', detail: 'Beside another of its type' }
]

/** A whole profile with a part put in place: what is left empty taken away */
function withPart(profile: AiProfile, path: readonly string[], value: unknown): AiProfile {
	const empty = (each: unknown) => each === undefined || (typeof each === 'object' && each !== null && !Object.keys(each).length)
	const put = (into: Record<string, unknown> | undefined, at: number): Record<string, unknown> | undefined => {
		const next: Record<string, unknown> = { ...into }
		const key = path[at]
		const inner = at === path.length - 1 ? value : put(next[key] as Record<string, unknown> | undefined, at + 1)
		if (empty(inner)) delete next[key]
		else next[key] = inner
		return Object.keys(next).length ? next : undefined
	}
	return (put(profile as Record<string, unknown>, 0) ?? {}) as AiProfile
}

const PARTS: Record<AiFieldsPart, readonly string[]> = { flags: ['flags'], order: ['plans', 'order'], waves: ['waves', 'waves'] }

/** The AI of a race in the Data panel: how the game's computers play it */
export function RaceAi(props: { client: PanelClient; race: string }) {
	const client = follow(props.client, 'data')
	const data = () => client().data
	const profile = (): AiProfile => data().raceAi(props.race)
	const save = (next: AiProfile) => data().setRaceAi(props.race, next)
	const setAt = (path: readonly string[], value: unknown) => save(withPart(profile(), path, value))
	const { registry } = props.client
	const types = () => registry.units.all().map((def) => ({ value: def.id, label: def.name, detail: def.kind }))
	const nameOf = (id: string) => (registry.units.has(id) ? registry.unit(id).name : id)
	const brains = () => (registry.module?.brains ?? []).map((brain) => ({ value: brain.id, label: brain.id }))
	const composition = (): Record<string, number> => {
		const said = profile().plans?.production?.composition
		return typeof said === 'object' ? said : {}
	}
	const placement = (): Record<string, string> => {
		const said = profile().plans?.build?.placement ?? {}
		return Object.fromEntries(Object.entries(said).filter(([, value]) => typeof value === 'string')) as Record<string, string>
	}
	const placements = () => [
		...PLACEMENTS,
		...registry.cellLayers.map((layer) => ({
			value: `onLayer:${layer.id}`,
			label: `On ${layer.id}`,
			detail: 'Where its whole footprint is on the layer'
		}))
	]
	const listOf = (part: 'order' | 'waves') =>
		part === 'order' ? (profile().plans?.order ?? []) : ((profile().waves?.waves as AttackWave[] | undefined) ?? [])

	return (
		<div class='mt-2 grid grid-cols-1 gap-1 border-t border-border pt-1.5' data-race-ai={props.race}>
			<h4 class='mb-0.5 text-[12px] font-semibold text-muted-foreground'>AI</h4>
			<p class={`${note} mt-0!`}>How the game’s computers play this race, over the game’s defaults and under the lobby’s difficulty</p>
			<Label class={row} data-tip='The brain its computers play with (Rules.brains), where the seat and the map name none'>
				<span class={`${rowName} flex-1`}>Brain</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					aria-label='Brain'
					value={profile().brain}
					none='The game’s first'
					options={brains()}
					onValue={(value) => setAt(['brain'], value || undefined)}
					data-race-ai-brain
				/>
			</Label>
			<AiFields
				client={props.client}
				chosen={profile}
				settings={profile}
				choose={(change) => save(Object.entries(change).reduce((next, [field, value]) => withPart(next, [field], value), profile()))}
				setPart={(part, value: AiFlags | readonly unknown[]) => setAt(PARTS[part], value)}
				move={(part, from, to) => {
					const items = [...(listOf(part) as (BuildOrderItem | AttackWave)[])]
					if (from === to || !items[from] || to < 0 || to >= items.length) return
					items.splice(to, 0, ...items.splice(from, 1))
					setAt(PARTS[part], items)
				}}
			/>

			<h3 class={`${title} mt-1`}>Army</h3>
			<p class={`${note} mt-0!`}>The share of each soldier it trains: even shares of all it can when empty</p>
			<div class='grid grid-cols-1 gap-[3px]' data-race-ai-composition>
				<For each={Object.entries(composition())}>
					{([type, share]) => (
						<div class='flex items-center gap-1' data-race-ai-share={type}>
							<span class='min-w-0 flex-1 truncate'>{nameOf(type)}</span>
							<NumberField
								size='sm'
								class='w-[64px]'
								min={0}
								step={0.5}
								value={share}
								aria-label={`Share of ${nameOf(type)}`}
								data-tip='Its share of the army, against the others’'
								onValue={(next) => setAt(['plans', 'production', 'composition'], { ...composition(), [type]: Math.max(0, next) })}
							/>
							<Button
								variant='bare'
								class={iconButton}
								aria-label={`No ${nameOf(type)}`}
								tip='Takes it out of the army'
								onClick={() =>
									setAt(['plans', 'production', 'composition'], Object.fromEntries(Object.entries(composition()).filter(([each]) => each !== type)))
								}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
					)}
				</For>
				<SearchSelect
					size='sm'
					aria-label='Add to the army'
					data-tip='A soldier it trains a share of: type to find one'
					placeholder='Add a soldier…'
					value={undefined}
					options={types().filter((type) => !(type.value in composition()))}
					onValue={(type: string) => type && setAt(['plans', 'production', 'composition'], { ...composition(), [type]: 1 })}
					data-race-ai-composition-add
				/>
			</div>

			<h3 class={`${title} mt-1`}>Where it builds</h3>
			<p class={`${note} mt-0!`}>By type or by role: what a type declares goes over it, the role’s own where it says nothing</p>
			<div class='grid grid-cols-1 gap-[3px]' data-race-ai-placement>
				<For each={Object.entries(placement())}>
					{([what, how]) => (
						<div class='flex items-center gap-1' data-race-ai-place={what}>
							<span class='min-w-0 flex-1 truncate' data-tip={what}>
								{BUILDING_ROLES.includes(what) ? `Any ${what}` : nameOf(what)}
							</span>
							<Select
								size='sm'
								class='w-[120px]'
								wide={false}
								aria-label={`Where ${what} goes`}
								value={how}
								options={placements()}
								onValue={(value) => value && setAt(['plans', 'build', 'placement'], { ...placement(), [what]: value })}
							/>
							<Button
								variant='bare'
								class={iconButton}
								aria-label={`Not ${what}`}
								tip='Takes it out of the table'
								onClick={() =>
									setAt(['plans', 'build', 'placement'], Object.fromEntries(Object.entries(placement()).filter(([each]) => each !== what)))
								}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
					)}
				</For>
				<SearchSelect
					size='sm'
					aria-label='Add to where it builds'
					data-tip='A building, or a role of buildings, to say where it goes: type to find one'
					placeholder='Add a building or a role…'
					value={undefined}
					options={[
						...BUILDING_ROLES.map((role) => ({ value: role, label: `Any ${role}`, detail: 'role' })),
						...types().filter((type) => type.detail === 'building')
					].filter((each) => !(each.value in placement()))}
					onValue={(what: string) => what && setAt(['plans', 'build', 'placement'], { ...placement(), [what]: 'nearHome' })}
					data-race-ai-placement-add
				/>
			</div>
		</div>
	)
}
