/*
 * The HUD's pieces: components that know nothing of the client, only what they are given. The client's HUD is made of
 * them (`ui/hud/*`), and a game makes its own of them with its own data, or with the client's model
 * (`client.ui`, `useHud`). Their looks are functions of classes too (`frame`, `badge`; a face to press is the kit's `Button`, `variant: 'face'`), and every colour
 * is the theme's.
 */
export { Bar, type BarProps, type BarSize } from './Bar'
export { Ring, type RingProps } from './Ring'
export { Slot, type SlotProps, type SlotSize } from './Slot'
export { StatGrid, type StatRow } from './StatGrid'
export { BuffRow, type BuffChip } from './BuffRow'
export { UnitTile, type UnitTileProps } from './UnitTile'
export { Chips, type Chip } from './Chips'
export { Callings } from './Callings'
export { TipCard, type TipCardProps, type TipFact } from './TipCard'
export { Badge, Corners, Frame, KeyButton, SquareButton } from './Buttons'
export { Glyph, type GlyphComponent, glyphOf, Picture, registerGlyph } from './glyphs'
export { badge, frame, healthTone, keyCap, type HudTone, toneColor } from './looks'
