/** Outlines of the name in letter units, y down: a lightning S and letters cut as blades. */

type Point = readonly [x: number, y: number]
export type Edge = readonly [ax: number, ay: number, bx: number, by: number]

const GAP = 0.2

const LETTERS: readonly (readonly Point[])[] = [
	[
		[0.68, -0.12],
		[0, 0.5],
		[0.4, 0.56],
		[0, 1.12],
		[0.68, 0.5],
		[0.28, 0.44],
	],
	[
		[0, 1.08],
		[0, -0.08],
		[0.34, 0.5],
		[0.68, -0.08],
		[0.68, 1.08],
		[0.575, 0.3],
		[0.34, 0.72],
		[0.105, 0.3],
	],
	[
		[0, -0.08],
		[0.35, 0.4],
		[0.7, -0.08],
		[0.405, 0.56],
		[0.35, 1.08],
		[0.295, 0.56],
	],
	[
		[0.07, -0.08],
		[0.125, 0.5],
		[0.055, 1.08],
		[0, 0.5],
	],
	[
		[0, -0.08],
		[0.105, 0.885],
		[0.62, 1],
		[0, 1],
	],
	[
		[0, 0],
		[0.6, 0],
		[0.105, 0.115],
		[0.105, 0.445],
		[0.5, 0.5],
		[0.105, 0.555],
		[0.105, 0.885],
		[0.6, 1],
		[0, 1],
	],
]

const widths = LETTERS.map((letter) => Math.max(...letter.map(([x]) => x)))

const starts = widths.map((_, i) => widths.slice(0, i).reduce((sum, width) => sum + width + GAP, 0))

export const NAME_WIDTH = starts[starts.length - 1] + widths[widths.length - 1]

/** Halfway between the S and the next letter. */
export const BOLT_END = widths[0] + GAP / 2

export const EDGES: readonly Edge[] = LETTERS.flatMap((letter, i) =>
	letter.map(([ax, ay], j): Edge => {
		const [bx, by] = letter[(j + 1) % letter.length]
		return [ax + starts[i], ay, bx + starts[i], by]
	}),
)

/** Index just past the last edge of each letter, in the order of `EDGES`. */
export const LETTER_ENDS: readonly number[] = LETTERS.map((_, i) =>
	LETTERS.slice(0, i + 1).reduce((sum, letter) => sum + letter.length, 0),
)
