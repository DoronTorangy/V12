import type { MapSymmetry } from '@v12-engine/engine'

/**
 * The ways a map is kept fair, by what each is called: the editor's Map › Symmetry, and the generator's form
 *
 * @beta
 */
export const SYMMETRY_LABELS: readonly { symmetry: MapSymmetry; label: string }[] = [
	{ symmetry: 'none', label: 'None' },
	{ symmetry: 'x', label: 'Mirrored across x' },
	{ symmetry: 'z', label: 'Mirrored across z' },
	{ symmetry: 'both', label: 'Mirrored both ways' },
	{ symmetry: 'half', label: 'A half turn' },
	{ symmetry: 'quarter', label: 'Quarter turns' }
]
