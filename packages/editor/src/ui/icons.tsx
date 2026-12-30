import { createContext, type JSX, Match, Switch, useContext } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import ArrowLeft from 'lucide-solid/icons/arrow-left'
import Box from 'lucide-solid/icons/box'
import CircleHelp from 'lucide-solid/icons/circle-question-mark'
import Images from 'lucide-solid/icons/images'
import Sparkle from 'lucide-solid/icons/sparkle'
import Sparkles from 'lucide-solid/icons/sparkles'
import SwatchBook from 'lucide-solid/icons/swatch-book'
import Upload from 'lucide-solid/icons/upload'
import ExternalLink from 'lucide-solid/icons/external-link'
import RotateCcw from 'lucide-solid/icons/rotate-ccw'
import SunDim from 'lucide-solid/icons/sun-dim'
import Binoculars from 'lucide-solid/icons/binoculars'
import ScanEye from 'lucide-solid/icons/scan-eye'
import Aperture from 'lucide-solid/icons/aperture'
import LayoutGrid from 'lucide-solid/icons/layout-grid'
import List from 'lucide-solid/icons/list'
import Star from 'lucide-solid/icons/star'
import SquareTerminal from 'lucide-solid/icons/square-terminal'
import Gauge from 'lucide-solid/icons/gauge'
import Database from 'lucide-solid/icons/database'
import Check from 'lucide-solid/icons/check'
import ChevronRight from 'lucide-solid/icons/chevron-right'
import CircleDashed from 'lucide-solid/icons/circle-dashed'
import CirclePlay from 'lucide-solid/icons/circle-play'
import CircleQuestionMark from 'lucide-solid/icons/circle-question-mark'
import Clapperboard from 'lucide-solid/icons/clapperboard'
import PersonStanding from 'lucide-solid/icons/person-arms-spread'
import Droplets from 'lucide-solid/icons/droplets'
import Ellipsis from 'lucide-solid/icons/ellipsis'
import Eraser from 'lucide-solid/icons/eraser'
import Flag from 'lucide-solid/icons/flag'
import WandSparkles from 'lucide-solid/icons/wand-sparkles'
import ListChecks from 'lucide-solid/icons/list-checks'
import Workflow from 'lucide-solid/icons/workflow'
import Focus from 'lucide-solid/icons/focus'
import Folder from 'lucide-solid/icons/folder'
import FolderOpen from 'lucide-solid/icons/folder-open'
import Layers from 'lucide-solid/icons/layers'
import ListTree from 'lucide-solid/icons/list-tree'
import Map from 'lucide-solid/icons/map'
import MapPin from 'lucide-solid/icons/map-pin'
import Lightbulb from 'lucide-solid/icons/lightbulb'
import MonitorCog from 'lucide-solid/icons/monitor-cog'
import Mountain from 'lucide-solid/icons/mountain'
import MountainSnow from 'lucide-solid/icons/mountain-snow'
import Pentagon from 'lucide-solid/icons/pentagon'
import MousePointer from 'lucide-solid/icons/mouse-pointer-2'
import Move from 'lucide-solid/icons/move'
import PackagePlus from 'lucide-solid/icons/package-plus'
import PaintBucket from 'lucide-solid/icons/paint-bucket'
import Paintbrush from 'lucide-solid/icons/paintbrush'
import PictureInPicture from 'lucide-solid/icons/picture-in-picture-2'
import Pin from 'lucide-solid/icons/pin'
import PinOff from 'lucide-solid/icons/pin-off'
import Pause from 'lucide-solid/icons/pause'
import Play from 'lucide-solid/icons/play'
import Rocket from 'lucide-solid/icons/rocket'
import Square from 'lucide-solid/icons/square'
import StepForward from 'lucide-solid/icons/step-forward'
import StepBack from 'lucide-solid/icons/step-back'
import SkipBack from 'lucide-solid/icons/skip-back'
import Repeat from 'lucide-solid/icons/repeat'
import Puzzle from 'lucide-solid/icons/puzzle'
import Redo from 'lucide-solid/icons/redo-2'
import RotateCcwClock from 'lucide-solid/icons/rotate-ccw-clock'
import FileClock from 'lucide-solid/icons/file-clock'
import ArrowDownAZ from 'lucide-solid/icons/arrow-down-a-z'
import RotateCw from 'lucide-solid/icons/rotate-cw'
import Route from 'lucide-solid/icons/route'
import Ruler from 'lucide-solid/icons/ruler'
import Save from 'lucide-solid/icons/save'
import Scaling from 'lucide-solid/icons/scaling'
import Search from 'lucide-solid/icons/search'
import SlidersHorizontal from 'lucide-solid/icons/sliders-horizontal'
import SquareDashed from 'lucide-solid/icons/square-dashed'
import SquareSplitHorizontal from 'lucide-solid/icons/square-axis-vertical'
import SunMedium from 'lucide-solid/icons/sun-medium'
import Tent from 'lucide-solid/icons/tent'
import Trees from 'lucide-solid/icons/trees'
import TriangleAlert from 'lucide-solid/icons/triangle-exclamation-point'
import Undo from 'lucide-solid/icons/undo-2'
import Wrench from 'lucide-solid/icons/wrench'
import X from 'lucide-solid/icons/x'
import ChevronsUp from 'lucide-solid/icons/chevrons-up'
import ChevronsDown from 'lucide-solid/icons/chevrons-down'
import Spline from 'lucide-solid/icons/spline'
import Minus from 'lucide-solid/icons/minus'
import MoveVertical from 'lucide-solid/icons/move-vertical'
import HeartPulse from 'lucide-solid/icons/heart-pulse'
import MessageSquareText from 'lucide-solid/icons/message-square-text'
import Grip from 'lucide-solid/icons/grip'
import ArrowUpToLine from 'lucide-solid/icons/arrow-up-to-line'
import ArrowDownToLine from 'lucide-solid/icons/arrow-down-to-line'
import TrendingUp from 'lucide-solid/icons/trending-up'
import ArrowRight from 'lucide-solid/icons/arrow-right'
import Waves from 'lucide-solid/icons/waves-horizontal'
import WavesLadder from 'lucide-solid/icons/waves-ladder'
import Droplet from 'lucide-solid/icons/droplet'
import Sun from 'lucide-solid/icons/sun'
import BrickWall from 'lucide-solid/icons/brick-wall'
import Layers2 from 'lucide-solid/icons/layers-2'
import ImagePlus from 'lucide-solid/icons/image-plus'
import Shapes from 'lucide-solid/icons/shapes'
import Blend from 'lucide-solid/icons/blend'
import Cloudy from 'lucide-solid/icons/cloudy'
import CloudFog from 'lucide-solid/icons/cloud-fog'
import Wind from 'lucide-solid/icons/wind'
import AudioLines from 'lucide-solid/icons/audio-lines'
import ChartColumn from 'lucide-solid/icons/chart-column'
import Music from 'lucide-solid/icons/eighth-notes'
import CloudRain from 'lucide-solid/icons/cloud-rain'
import Clock from 'lucide-solid/icons/clock'
import Plus from 'lucide-solid/icons/plus'
import CopyPlus from 'lucide-solid/icons/copy-plus'
import Copy from 'lucide-solid/icons/copy'
import Trash2 from 'lucide-solid/icons/trash'
import SquareArrowOutUpRight from 'lucide-solid/icons/square-arrow-up-right-exit'
import PanelLeft from 'lucide-solid/icons/panel-left'
import PanelBottom from 'lucide-solid/icons/panel-bottom'
import PanelRight from 'lucide-solid/icons/panel-right'
import Circle from 'lucide-solid/icons/circle'
import ChevronDown from 'lucide-solid/icons/chevron-down'
import CircleAlert from 'lucide-solid/icons/circle-exclamation-point'
import Eye from 'lucide-solid/icons/eye'
import EyeOff from 'lucide-solid/icons/eye-off'
import Lock from 'lucide-solid/icons/lock'
import LockOpen from 'lucide-solid/icons/lock-open'
import SquareMousePointer from 'lucide-solid/icons/square-mouse-pointer'
import LocateFixed from 'lucide-solid/icons/locate-fixed'
import ArrowUp from 'lucide-solid/icons/arrow-up'
import ArrowDown from 'lucide-solid/icons/arrow-down'
import Maximize from 'lucide-solid/icons/maximize'
import Minimize from 'lucide-solid/icons/minimize'
import ArrowLeftRight from 'lucide-solid/icons/arrow-left-right'
import MapMinus from 'lucide-solid/icons/map-minus'
import Video from 'lucide-solid/icons/video'
import MessageSquare from 'lucide-solid/icons/message-square'
import Code from 'lucide-solid/icons/code'
import FolderGit2 from 'lucide-solid/icons/folder-git-2'
import ImageIcon from 'lucide-solid/icons/image'
import Monitor from 'lucide-solid/icons/monitor'
import User from 'lucide-solid/icons/user'
import Volume2 from 'lucide-solid/icons/volume-2'
import Scissors from 'lucide-solid/icons/scissors'
import Bookmark from 'lucide-solid/icons/bookmark'
import ZoomIn from 'lucide-solid/icons/zoom-in'
import ZoomOut from 'lucide-solid/icons/zoom-out'
import GripVertical from 'lucide-solid/icons/grip-vertical'
import Pencil from 'lucide-solid/icons/pencil'
import Info from 'lucide-solid/icons/info'
import ScrollText from 'lucide-solid/icons/scroll-text'
import CircleDot from 'lucide-solid/icons/circle-dot'
import Captions from 'lucide-solid/icons/captions'
import Milestone from 'lucide-solid/icons/milestone'
import Film from 'lucide-solid/icons/film'
import LanguagesIcon from 'lucide-solid/icons/languages'
import type { EditorIcon } from '#editor/editor/icons'

/** Lucide's way of drawing, for the few icons Lucide has none of */
const drawn = (paths: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
const STAIRS = drawn('<path d="M3 20h5v-5h5v-5h5V5h3"/>')
const NO_BUILDING = drawn('<path d="M9 21v-7h6v7"/><path d="M5 10.5 12 4.5l7 6V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="m3 3 18 18"/>')

/*
 * The editor's icons (S22): one set, Lucide's (ISC), behind a table of names. The editor names what an icon is for
 * (`terrain`, `save`, `tool.select`), never which drawing it is, so that a game puts its own in the place of any
 * (`EditorOptions.icons`, `editor.setIcon`) and adds those of its panels and tools under names of its own.
 */

/**
 * The editor's own icons, by what each is for
 *
 * @beta
 */
export const EDITOR_ICONS: Readonly<Record<string, EditorIcon>> = {
	// the panels, on the rails
	hierarchy: ListTree,
	place: PackagePlus,
	terrain: MountainSnow,
	markers: MapPin,
	inspector: SlidersHorizontal,
	look: SunMedium,
	map: Map,
	content: FolderOpen,
	assets: Images,
	problems: TriangleAlert,
	history: RotateCcwClock,
	versions: FileClock,
	cinematic: Clapperboard,
	animation: PersonStanding,
	// what the drawer of cinematic tracks had, before the Cinematic panel
	timeline: Clapperboard,
	console: SquareTerminal,
	metrics: Gauge,
	cheats: WandSparkles,
	objectives: ListChecks,
	rules: Workflow,
	sounds: AudioLines,
	campaign: Milestone,
	project: FolderGit2,
	run: Rocket,
	languages: LanguagesIcon,
	statistics: ChartColumn,
	data: Database,
	fx: Sparkles,
	material: SwatchBook,
	unitHud: HeartPulse,
	floats: MessageSquareText,
	// the Content drawer's
	grid: LayoutGrid,
	list: List,
	favourite: Star,
	// what a game's panel and tool have when it gives none
	panel: Puzzle,
	tool: Wrench,
	// the tools, on the strip in the scene
	'tool.select': MousePointer,
	'tool.move': Move,
	'tool.turn': RotateCw,
	'tool.resize': Scaling,
	'tool.height': Mountain,
	'tool.cliffs': Layers,
	'tool.water': Droplets,
	'tool.paint': Paintbrush,
	'tool.fill': PaintBucket,
	'tool.things': Trees,
	'tool.erase': Eraser,
	'tool.region': SquareDashed,
	'tool.circle': CircleDashed,
	'tool.polygon': Pentagon,
	'tool.point': MapPin,
	'tool.light': Lightbulb,
	'tool.effect': Sparkles,
	'look.lights': Lightbulb,
	'look.glow': Sparkle,
	'look.shadows': SunDim,
	'look.seeThrough': ScanEye,
	'look.detail': Binoculars,
	'look.picture': Aperture,
	'tool.path': Route,
	'tool.measure': Ruler,
	'tool.start': Flag,
	'tool.camp': Tent,
	'tool.place': Box,
	// the brushes, by their names (`BrushTool`)
	'brush.raise': ChevronsUp,
	'brush.lower': ChevronsDown,
	'brush.smooth': Spline,
	'brush.flatten': Minus,
	'brush.setHeight': MoveVertical,
	'brush.noise': Grip,
	'brush.terrace': STAIRS,
	'brush.erode': MountainSnow,
	'brush.cliffUp': ArrowUpToLine,
	'brush.cliffDown': ArrowDownToLine,
	'brush.ramp': TrendingUp,
	'brush.unramp': ArrowRight,
	'brush.deepWater': Waves,
	'brush.shallowWater': Droplet,
	'brush.dry': Sun,
	'brush.flood': WavesLadder,
	'brush.scatter': Trees,
	'brush.erase': Eraser,
	'brush.paint': Paintbrush,
	'brush.fill': PaintBucket,
	'brush.cells': Layers2,
	'brush.clear': Eraser,
	'pathing.no-building': NO_BUILDING,
	'pathing.wall': BrickWall,
	// grounds of the map's own, made
	'ground.picture': ImagePlus,
	'ground.pattern': Shapes,
	'ground.mix': Blend,
	// the parts of the Look panel
	'look.borders': SquareDashed,
	'look.cliffs': Mountain,
	'look.quality': MonitorCog,
	'look.water': Waves,
	'look.light': Sun,
	'look.sky': CloudFog,
	'look.clouds': Cloudy,
	'look.wind': Wind,
	'look.sounds': AudioLines,
	'look.music': Music,
	'look.pings': MapPin,
	'look.weather': CloudRain,
	'look.time': Clock,
	// the lanes of a cinematic, by the icons their editors name (`LaneEditor.icon`), and what the Cinematic panel does
	camera: Video,
	dialog: MessageSquare,
	code: Code,
	sun: Sun,
	clock: Clock,
	picture: ImageIcon,
	screen: Monitor,
	unit: User,
	flag: Flag,
	sound: Volume2,
	split: Scissors,
	marker: Bookmark,
	'zoom-in': ZoomIn,
	'zoom-out': ZoomOut,
	grip: GripVertical,
	rename: Pencil,
	edit: Pencil,
	refresh: RotateCw,
	info: Info,
	script: ScrollText,
	record: CircleDot,
	subtitles: Captions,
	// what is done in the panels
	add: Plus,
	duplicate: CopyPlus,
	copy: Copy,
	delete: Trash2,
	'open-data': SquareArrowOutUpRight,
	// the model something is drawn with, looked into
	model: Box,
	'select-all': SquareMousePointer,
	// the order a list is in
	sort: ArrowDownAZ,
	shown: Eye,
	hidden: EyeOff,
	locked: Lock,
	unlocked: LockOpen,
	folder: Folder,
	help: CircleHelp,
	isolate: Focus,
	locate: LocateFixed,
	up: ArrowUp,
	down: ArrowDown,
	error: CircleAlert,
	warning: TriangleAlert,
	dot: Circle,
	fold: ChevronDown,
	'minimap-corner': ArrowLeftRight,
	'minimap-hide': MapMinus,
	'full-screen': Maximize,
	'leave-full-screen': Minimize,
	// the bar's buttons for the panels of a side
	'side.left': PanelLeft,
	'side.bottom': PanelBottom,
	'side.right': PanelRight,
	// the bar, and what panels have in their corners
	back: ArrowLeft,
	save: Save,
	undo: Undo,
	redo: Redo,
	search: Search,
	play: Play,
	restart: RotateCcw,
	import: Upload,
	external: ExternalLink,
	pause: Pause,
	stop: Square,
	step: StepForward,
	'step-back': StepBack,
	'to-start': SkipBack,
	loop: Repeat,
	params: SlidersHorizontal,
	'play-here': CirclePlay,
	film: Film,
	'reset-view': Focus,
	symmetry: SquareSplitHorizontal,
	pin: Pin,
	unpin: PinOff,
	float: PictureInPicture,
	close: X,
	more: Ellipsis,
	check: Check,
	submenu: ChevronRight,
	unknown: CircleQuestionMark
}

/** The icons a game gave, over the editor's: what `Icon` looks a name up in first */
export const IconsContext = createContext<() => Record<string, EditorIcon>>(() => ({}))

/** The icon of a name, as it is now: the game's, the editor's, or the one for a name nobody knows */
export function iconOf(name: string, own: Record<string, EditorIcon> = {}): EditorIcon {
	return own[name] ?? EDITOR_ICONS[name] ?? EDITOR_ICONS.unknown
}

/**
 * An icon of the editor, by name: drawn in the colour of the words around it, `size` pixels wide and high (16 when
 * left out). Without words of its own: what it is on says what it is (a tooltip, a label)
 *
 * @beta
 */
export function Icon(props: { name: string; size?: number; class?: string }): JSX.Element {
	const own = useContext(IconsContext)
	const icon = () => iconOf(props.name, own())
	const size = () => props.size ?? 16
	return (
		<Switch>
			<Match when={typeof icon() === 'function'}>
				<Dynamic component={icon() as Exclude<EditorIcon, string>} size={size()} class={props.class} aria-hidden='true' />
			</Match>
			{/* the markup of an SVG, as the game wrote it */}
			<Match when={(icon() as string).trimStart().startsWith('<')}>
				<span
					class={`inline-grid flex-none place-content-center [&>svg]:size-full ${props.class ?? ''}`}
					style={{ width: `${size()}px`, height: `${size()}px` }}
					aria-hidden='true'
					innerHTML={icon() as string}
				/>
			</Match>
			<Match when={true}>
				<img class={`flex-none ${props.class ?? ''}`} src={icon() as string} width={size()} height={size()} alt='' draggable={false} />
			</Match>
		</Switch>
	)
}
