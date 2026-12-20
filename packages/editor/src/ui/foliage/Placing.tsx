import { For } from 'solid-js'
import { Button } from '@v12-engine/client/kit'
import { randomLookSeed } from '#editor/editor/foliageLook'
import { asDegrees, asPercent } from '../rows'
import { lookAt } from '#editor/editor/foliageLook'
import { LookFold, LookMore, LookNumber, LookRange, LookText, LookToggle, LookWhole, useLook } from './lookRows'

/** What grass keeps off, each a field of `placing.keepOff` */
const KEEPS_OFF = [
	{ sub: 'water', label: 'Off water', hint: 'Grows nowhere under water' },
	{ sub: 'cliffs', label: 'Off cliffs', hint: 'Grows nowhere on the walls of cliffs' },
	{ sub: 'buildings', label: 'Off buildings', hint: 'Grows nowhere under a building, laid again as buildings come and go' },
	{ sub: 'doodads', label: 'Off scenery', hint: 'Grows nowhere under scenery that blocks, nor where the map keeps units off by hand' },
	{ sub: 'roads', label: 'Off roads', hint: 'Grows nowhere on the game’s road (the tile road)', on: false }
] as const

/**
 * Grass and bushes › Placing: how thick it grows, thicker in clumps and thinner at the edge, how far from rows it is
 * scattered, the slopes and tiles it grows on, what it keeps off, the seed its layout is drawn from (the same seed lays
 * the same field) and how far across its patches are
 */
export function Placing() {
	const look = useLook()
	const models = () => look.kind() === 'models'
	/** How thick it grows, in a line */
	const summary = () => {
		const density = lookAt(look.look(), ['density'])
		const clump = (lookAt(look.look(), ['placing', 'clump']) as { amount?: number } | undefined)?.amount
		const each = typeof density === 'number' ? density : models() ? 0.7 : 3
		return `${each} a cell${typeof clump === 'number' && clump > 0 ? ` · clumps ${Math.round(clump * 100)}%` : ''}`
	}
	return (
		<LookFold title='Placing' paths={[['density'], ['placing'], ['seed'], ['noise']]} summary={summary}>
			<LookNumber
				path={['density']}
				label='Density'
				hint={models() ? 'Models to a cell: a part of one is a chance of one. Fewer on low graphics' : 'Tufts to a cell. Fewer on low graphics'}
				min={0}
				max={models() ? 3 : 8}
				step={models() ? 0.05 : 1}
				fallback={models() ? 0.7 : 3}
			/>
			<LookNumber
				path={['placing', 'clump']}
				sub='amount'
				label='Clumps'
				hint='Thicker in places and thinner in others, by patches: how much, 0 for even all over'
				min={0}
				max={1}
				step={0.05}
				fallback={0}
				shown={asPercent}
			/>
			<LookMore>
				<LookNumber
					path={['placing', 'clump']}
					sub='scale'
					base={{ amount: 0.3 }}
					label='Clumps across'
					hint='How far across a clump is, in cells: the patches below when not said'
					min={1}
					max={64}
					step={1}
					fallback={8}
				/>
				<LookNumber
					path={['placing', 'edge']}
					sub='cells'
					base={{ to: 0.5 }}
					label='Thinner at the edge'
					hint='Thinner towards the edge of where it grows: over how many cells from the edge, 0 for not at all'
					min={0}
					max={8}
					step={0.5}
					fallback={0}
				/>
				<LookNumber
					path={['placing', 'edge']}
					sub='to'
					base={{ cells: 2 }}
					label='Thickness at the edge'
					hint='How thick it grows at the very edge, of its density'
					min={0}
					max={1}
					step={0.05}
					fallback={1}
					shown={asPercent}
				/>
				<LookNumber
					path={['placing', 'jitter']}
					label='Scattered'
					hint='How far from a grid each is put: 0 in rows, 100% anywhere in its cell'
					min={0}
					max={1}
					step={0.05}
					fallback={0.8}
					shown={asPercent}
				/>
				<LookRange
					path={['placing', 'slope']}
					label='Slopes'
					hint='The slopes it grows on, the least and the steepest, in degrees'
					min={0}
					max={90}
					step={1}
					fallback={[0, 90]}
					shown={asDegrees}
				/>
				<LookText
					path={['placing', 'tiles']}
					label='Only on tiles'
					hint='The tiles of the ground it grows on alone, by id, with commas between: every tile when empty'
					placeholder='every tile'
					list
				/>
				<LookText
					path={['placing', 'notTiles']}
					label='Never on tiles'
					hint='The tiles of the ground it never grows on, by id, with commas between'
					placeholder='none'
					list
				/>
				<For each={KEEPS_OFF}>
					{(each) => (
						<LookToggle path={['placing', 'keepOff']} sub={each.sub} label={each.label} hint={`${each.hint}. Off: it grows through`} fallback={!('on' in each)} />
					)}
				</For>
				<LookWhole path={['seed']} label='Seed' hint='What its layout is drawn from: the same seed lays the same field, on every screen' fallback={0}>
					<Button
						size='icon-sm'
						variant='ghost'
						aria-label='Another seed'
						tip='Another seed at random: the same grass laid another way'
						data-look-dice
						onClick={() => look.set(['seed'], randomLookSeed(), `Lay ${look.name.toLowerCase()} another way`)}
					>
						⚄
					</Button>
				</LookWhole>
				<LookNumber
					path={['noise']}
					label='Patches across'
					hint='How far across the patches of size, colour and clumps are where they do not say, in cells: one for all, so that they agree'
					min={1}
					max={64}
					step={1}
					fallback={8}
				/>
			</LookMore>
		</LookFold>
	)
}
