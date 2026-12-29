const CRUISE = 2.8
const SURGE = 4.6
const SURGE_AT = 0.24
const SURGE_WIDTH = 0.13
const STREAK_FROM = 6.4
const TURN_PER_S = 0.1
const TURN_HELD_PER_S = 0.2

/** A short dive on entry settles to a little over one bay per second. */
export function baseSpeed(seconds: number): number {
	return CRUISE + 11 * Math.exp(-seconds / 0.65)
}

export function fadeIn(seconds: number): number {
	const t = Math.min(1, seconds / 0.65)
	return t * t * (3 - 2 * t)
}

/** The faces slowly straighten, turn through square and fold in the other direction. */
export function twistAt(seconds: number): number {
	return 0.071 * Math.cos(seconds * 0.19 - 0.25) + 0.019 * Math.sin(seconds * 0.33)
}

export function streakFor(speed: number): number {
	return Math.min(0.085, Math.max(0, speed - STREAK_FROM) * 0.005)
}

/** Half turns through the fourth dimension per second, faster while time is held. */
export function turnRate(slow: number): number {
	return TURN_PER_S + TURN_HELD_PER_S * slow
}

/** Extra fall speed while the 4D wave passes the camera, `turn` counting half turns there. */
export function surgeAt(turn: number): number {
	return SURGE * Math.exp(-(((turn % 1) - SURGE_AT) ** 2) / (2 * SURGE_WIDTH ** 2))
}

/** Where the light at the end of the shaft is taken to be, in world units ahead. */
export const LIGHT_DEPTH = 55

/** The fall line is a sum of slow waves with unrelated lengths, so it never visibly repeats. */
export const BENDS = [
	{ axis: 0, reach: 7.5, wave: 0.041, phase: 0.6 },
	{ axis: 1, reach: 5.5, wave: 0.0313, phase: 2.1 },
	{ axis: 0, reach: 2.2, wave: 0.0797, phase: 4 },
	{ axis: 1, reach: 1.8, wave: 0.0671, phase: 1.2 },
] as const

/** Where each wave of the fall line stands at the camera, in radians within one turn. */
export function bendPhases(travel: number): number[] {
	return BENDS.map(({ wave, phase }) => (travel * wave + phase) % (2 * Math.PI))
}

/** Sideways offset of the shaft axis at a distance, seen from a camera flying along the axis. */
export function bendOffset(phases: readonly number[], depth: number): [number, number] {
	const offset: [number, number] = [0, 0]
	BENDS.forEach(({ axis, reach, wave }, i) => {
		const here = phases[i]
		const step = wave * depth
		offset[axis] += reach * (Math.sin(here + step) - Math.sin(here) - step * Math.cos(here))
	})
	return offset
}
