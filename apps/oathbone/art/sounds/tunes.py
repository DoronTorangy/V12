"""
What the music of the land is made of: notes by their names, and the themes. All of it stands on D, so that any of it can be laid over any
other: the four themes are four modes of the one note, as the four countries stand round the one stone.
"""

STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def hz(note):
	"""`D4`, `Eb5`, `F#3` in Hz"""
	name, octave = note[:-1], int(note[-1])
	half = STEPS[name[0]] + name.count('#') - name[1:].count('b')
	return 440 * 2 ** ((half - 9) / 12 + octave - 4)


def tune(line):
	"""`'D4:1.5 E4:.5 -:1'` as (note or None, beats)"""
	out = []
	for word in line.split():
		note, beats = word.split(':')
		out.append((None if note == '-' else note, float(beats)))
	return out


def beats(line):
	return sum(long for _, long in line)


def moved(line, octaves):
	"""The same tune so many octaves up or down"""
	return [(note and f'{note[:-1]}{int(note[-1]) + octaves}', long) for note, long in line]


THEMES = {
	# the tide: in three, unhurried, comes in and goes out (D Dorian)
	'brinehold': tune('D4:1.5 E4:.5 F4:1 A4:2 G4:1 F4:1 E4:1 C4:1 D4:3 D4:1.5 E4:.5 F4:1 A4:2 C5:1 B4:1 G4:1 A4:1 A4:3'),
	# a hammer: the same three notes until they give (D Phrygian)
	'coldforge': tune('D4:1 D4:.5 Eb4:.5 D4:1 C4:1 D4:1 F4:.5 Eb4:.5 D4:2 D4:1 D4:.5 Eb4:.5 F4:1 A4:1 G4:.5 F4:.5 Eb4:1 D4:2'),
	# the herd: five notes, open, running (D minor pentatonic, in six)
	'windhollow': tune('A4:1 C5:.5 D5:1 C5:.5 A4:1 G4:.5 A4:1.5 F4:1 G4:.5 A4:1 G4:.5 F4:1 C4:.5 D4:1.5'),
	# a lullaby with one note wrong (D, its third major and its second flat)
	'mothveil': tune('D5:2 A4:1 C5:2 F#4:1 G4:1 A4:1 Bb4:1 A4:3 D5:2 A4:1 C5:2 F#4:1 G4:1 Eb4:1 F#4:1 D4:3'),
	# the stone in the middle: a fifth, an octave, and home. What the land is when nobody is fighting over it
	'land': tune('D4:3 A4:1 D5:2 C5:1 A4:1 G4:3 F4:1 A4:4 D4:3 A4:1 D5:2 E5:1 F5:1 E5:1.5 D5:.5 C5:1 A4:1 D5:4')
}
