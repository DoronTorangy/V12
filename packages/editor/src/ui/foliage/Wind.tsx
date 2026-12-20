import { createSignal, onCleanup, Show } from 'solid-js'
import { Button } from '@v12-engine/client/kit'
import { asPercent, SliderRow } from '../rows'
import { note } from '../shared'
import { lookAt } from '#editor/editor/foliageLook'
import { LookFold, LookMore, LookNumber, useLook } from './lookRows'

/** The fields of how it moves in the wind (`FoliageWind`), each a row: what it is, what it is when not said, its range */
const FIELDS = [
	{ field: 'sway', label: 'Sway', hint: 'How much it sways in the wind: 0 for not at all', fallback: 1, max: 3 },
	{
		field: 'stiffness',
		label: 'Stiffness',
		hint: 'How little the wind bends it: 0 soft as a meadow, 100% a reed that hardly moves',
		fallback: 0.4,
		max: 1
	},
	{ field: 'waves', label: 'Waves', hint: 'How much it joins the waves that roll downwind over a field: 0 for not at all', fallback: 1, max: 2 },
	{ field: 'flutter', label: 'Flutter', hint: 'How much its tips shiver in a strong wind: 0 for not at all', fallback: 0.3, max: 1 },
	{ field: 'lean', label: 'Leans downwind', hint: 'How far it leans downwind as the wind gets up: 0 for not at all', fallback: 1, max: 2 },
	{ field: 'speed', label: 'Speed', hint: 'How fast it sways, of as made', fallback: 1, max: 3 },
	{
		field: 'sheen',
		label: 'Sheen',
		hint: 'How much lighter the tips are as the blades lie over in a wave: what shows the wind from above',
		fallback: 0.3,
		max: 1
	}
] as const

/**
 * Grass and bushes › Wind: how it moves in the map's wind and its gusts, and a wind to see it in here (the preview's
 * alone: the map's wind is the Look panel's)
 */
export function Wind() {
	const look = useLook()
	const share = (field: string, fallback: number) => {
		const value = lookAt(look.look(), ['wind', field])
		return Math.round((typeof value === 'number' ? value : fallback) * 100)
	}
	const row = (each: (typeof FIELDS)[number]) => (
		<LookNumber
			path={['wind', each.field]}
			label={each.label}
			hint={each.hint}
			min={0}
			max={each.max}
			step={0.05}
			fallback={each.fallback}
			shown={asPercent}
		/>
	)
	return (
		<LookFold title='Wind' paths={[['wind']]} summary={() => `sway ${share('sway', 1)}% · stiff ${share('stiffness', 0.4)}%`}>
			{FIELDS.slice(0, 2).map(row)}
			<PreviewWind />
			<LookMore>{FIELDS.slice(2).map(row)}</LookMore>
		</LookFold>
	)
}

/** A wind to see the grass sway in, the editor's view's alone (`EditorScreen.showWind`): gone with the rows */
function PreviewWind() {
	const look = useLook()
	const screen = look.client.screen
	const [blowing, setBlowing] = createSignal(screen.windShown?.strength ?? 0)
	const blow = (strength: number) => {
		setBlowing(strength)
		const map = look.client.map.environment?.wind
		screen.showWind(strength > 0 ? { around: map?.around ?? 45, strength, gusts: map?.gusts ?? 0.3 } : undefined)
	}
	// the preview's wind goes as its rows do: the map is seen in its own again
	onCleanup(() => screen.windShown && screen.showWind(undefined))
	return (
		<div data-look-preview-wind>
			<SliderRow
				label='Preview wind'
				title='A wind to see it sway in, here alone: never saved, nor the wind of a game played here. 0 for the map’s own wind'
				value={blowing()}
				min={0}
				max={1}
				step={0.05}
				shown={(value) => (value === 0 ? 'The map’s' : asPercent(value))}
				onChange={blow}
			/>
			<Show when={screen.foliage}>
				<Button
					size='sm'
					variant='ghost'
					tip='A gust of wind blows out over the patch nearest the camera (or the cells picked): the view’s alone'
					data-look-gust
					onClick={() => {
						const area = screen.foliage?.area(look.layer, look.style)
						if (area) screen.foliage?.gust(area)
					}}
				>
					Gust
				</Button>
			</Show>
			<p class={note}>The preview wind is not saved: the map’s own is set in the Look panel</p>
		</div>
	)
}
