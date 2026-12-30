import { type Component, type JSX, Show } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import Activity from 'lucide-solid/icons/activity'
import Anchor from 'lucide-solid/icons/anchor'
import Axe from 'lucide-solid/icons/axe'
import BowArrow from 'lucide-solid/icons/bow-arrow'
import Compass from 'lucide-solid/icons/compass'
import Eye from 'lucide-solid/icons/eye'
import HeartHandshake from 'lucide-solid/icons/heart-handshake'
import Link from 'lucide-solid/icons/link'
import WandSparkles from 'lucide-solid/icons/wand-sparkles'
import Bug from 'lucide-solid/icons/bug'
import DoorOpen from 'lucide-solid/icons/door-open'
import Keyboard from 'lucide-solid/icons/keyboard'
import LayoutDashboard from 'lucide-solid/icons/layout-dashboard'
import Maximize from 'lucide-solid/icons/maximize'
import Minimize from 'lucide-solid/icons/minimize'
import Save from 'lucide-solid/icons/save'
import Zap from 'lucide-solid/icons/zap'
import ArrowRight from 'lucide-solid/icons/arrow-right'
import Coins from 'lucide-solid/icons/coins'
import Crosshair from 'lucide-solid/icons/crosshair'
import Flag from 'lucide-solid/icons/flag'
import Footprints from 'lucide-solid/icons/footprints'
import Gem from 'lucide-solid/icons/gem'
import Droplet from 'lucide-solid/icons/droplet'
import Hammer from 'lucide-solid/icons/hammer'
import Heart from 'lucide-solid/icons/heart'
import Hourglass from 'lucide-solid/icons/hourglass'
import House from 'lucide-solid/icons/house'
import Layers from 'lucide-solid/icons/layers'
import LayoutGrid from 'lucide-solid/icons/layout-grid'
import MessageSquare from 'lucide-solid/icons/message-square'
import Moon from 'lucide-solid/icons/moon'
import MoveHorizontal from 'lucide-solid/icons/move-horizontal'
import Octagon from 'lucide-solid/icons/octagon'
import Package from 'lucide-solid/icons/package'
import Pickaxe from 'lucide-solid/icons/pickaxe'
import Radio from 'lucide-solid/icons/radio'
import Repeat from 'lucide-solid/icons/repeat'
import ScrollText from 'lucide-solid/icons/scroll-text'
import Settings from 'lucide-solid/icons/settings'
import Shield from 'lucide-solid/icons/shield'
import Sparkles from 'lucide-solid/icons/sparkles'
import Sun from 'lucide-solid/icons/sun'
import Sword from 'lucide-solid/icons/sword'
import TreePine from 'lucide-solid/icons/tree-pine'
import Undo2 from 'lucide-solid/icons/undo-2'
import Users from 'lucide-solid/icons/users'
import Volume2 from 'lucide-solid/icons/volume-2'
import VolumeX from 'lucide-solid/icons/volume-x'
import Wrench from 'lucide-solid/icons/wrench'
import X from 'lucide-solid/icons/x'
import Swords from 'lucide-solid/icons/swords'
import Target from 'lucide-solid/icons/target'
import ShieldOff from 'lucide-solid/icons/shield-off'
import Skull from 'lucide-solid/icons/skull'
import ShieldX from 'lucide-solid/icons/shield-x'
import HeartPulse from 'lucide-solid/icons/heart-pulse'
import ShieldPlus from 'lucide-solid/icons/shield-plus'
import { cn } from '#client/ui/kit/cn'

/**
 * The HUD's little pictures where the game gives none (`IconSet`): drawn shapes, in the colour of the text, by a name.
 * The card's commands by their id (`move`, `attack`...), the bars' things (`gold`, `lumber`, `supply`, `idle`), the
 * buttons' (`allies`, `chat`, `sound`, `settings`, `ping`...), the engine's callings (`vanguard`, `keeper`...). A game adds its own or puts its own in the place of one
 * (`registerGlyph`); a picture of the game's (`IconSet.commands`, `.units`) always comes first.
 */

/** A picture drawn in the colour of the text: what `registerGlyph` takes, the way lucide's icons are @beta */
export type GlyphComponent = Component<{ size?: number | string; class?: string; 'stroke-width'?: number | string }>

const glyphs = new Map<string, GlyphComponent>([
	// the card's commands
	['move', ArrowRight],
	['stop', Octagon],
	['hold', Anchor],
	['attack', Sword],
	['attackGround', Crosshair],
	['patrol', Repeat],
	['follow', Footprints],
	['repair', Wrench],
	['harvest', Pickaxe],
	['return', Package],
	['build-menu', Hammer],
	['skills-menu', Sparkles],
	['rally', Flag],
	['shop', Coins],
	['unload', Undo2],
	['cancel', X],
	['defend', Shield],
	// what the bars count
	['gold', Coins],
	['lumber', TreePine],
	['wood', TreePine],
	['gems', Gem],
	['supply', House],
	['idle', Pickaxe],
	// what a tooltip counts: what a cast costs, how long until the next, how far it reaches
	['mana', Droplet],
	['health', Heart],
	['cooldown', Hourglass],
	['range', MoveHorizontal],
	// a unit's stats, by their keys (`StatGrid`'s icons)
	['attackDamage', Sword],
	['abilityPower', WandSparkles],
	['attackSpeed', Swords],
	['attackRange', BowArrow],
	['critChance', Crosshair],
	['critDamage', Target],
	['armorPenetration', ShieldOff],
	['lethality', Skull],
	['magicPenetrationPercent', ShieldX],
	['magicPenetration', ShieldX],
	['lifeSteal', HeartPulse],
	['omnivamp', HeartPulse],
	['armor', Shield],
	['magicResist', ShieldPlus],
	['tenacity', Anchor],
	['slowResist', Anchor],
	['healthRegen', Heart],
	['manaRegen', Droplet],
	['healShieldPower', HeartHandshake],
	['moveSpeed', Footprints],
	['abilityHaste', Hourglass],
	['sight', Eye],
	['attackTiming', Hourglass],
	['incomingDamage', ShieldOff],
	['incomingPhysicalDamage', ShieldOff],
	['incomingMagicDamage', ShieldX],
	['incomingTrueDamage', Skull],
	['outgoingDamage', Swords],
	['incomingHealing', HeartHandshake],
	// the buttons'
	['allies', Users],
	['chat', MessageSquare],
	['sound', Volume2],
	['muted', VolumeX],
	['settings', Settings],
	['ping', Radio],
	['terrain', Layers],
	['allyColors', Users],
	['formation', LayoutGrid],
	['objectives', ScrollText],
	['day', Sun],
	['night', Moon],
	['save', Save],
	['leave', DoorOpen],
	['layout', LayoutDashboard],
	['debug', Bug],
	['legend', Keyboard],
	['stats', Activity],
	['quickCast', Zap],
	['fullscreen', Maximize],
	['fullscreenOff', Minimize],
	// the engine's callings (`defaultCallings`), by their ids
	['vanguard', Shield],
	['keeper', HeartHandshake],
	['binder', Link],
	['reaver', Axe],
	['stalker', Eye],
	['ranger', BowArrow],
	['arcanist', WandSparkles],
	['roamer', Compass]
])

/** Puts a picture of the game's own under a name, for every HUD of the page: its own, or in the place of the client's @beta */
export function registerGlyph(name: string, glyph: GlyphComponent): void {
	glyphs.set(name, glyph)
}

/** The picture under a name, or none @beta */
export function glyphOf(name: string | undefined): GlyphComponent | undefined {
	return name === undefined ? undefined : (glyphs.get(name) ?? glyphs.get(name.slice(name.indexOf(':') + 1)))
}

/** A picture by name, drawn in the colour of the text: nothing (or `fallback`) for a name with none @beta */
export function Glyph(props: { name?: string; size?: number; class?: string; fallback?: JSX.Element }): JSX.Element {
	return (
		<Show when={glyphOf(props.name)} fallback={props.fallback}>
			{(glyph) => <Dynamic component={glyph()} size={props.size ?? 20} stroke-width={1.9} class={cn('shrink-0', props.class)} aria-hidden='true' />}
		</Show>
	)
}

/**
 * What stands for a thing: its picture where it has one (an address), else its glyph by name, else the first letter
 * of its name: everything the HUD shows something by goes through it
 *
 * @beta
 */
export function Picture(props: { src?: string; glyph?: string; name: string; size?: number; class?: string }): JSX.Element {
	return (
		<Show
			when={props.src}
			fallback={
				<Glyph
					name={props.glyph}
					size={props.size}
					class={props.class}
					fallback={<span class={cn('font-display leading-none font-bold', props.class)}>{props.name.slice(0, 1).toUpperCase()}</span>}
				/>
			}
		>
			<img class={cn('size-full object-cover', props.class)} src={props.src} alt='' draggable={false} />
		</Show>
	)
}
