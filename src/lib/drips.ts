/** A bead of metal that swells under a letter, pinches off and is drawn down the shaft. */

import { LIGHT_DEPTH } from "./tunnel-timeline"

const GROW_S = 1.9
const HANG = 0.24
const BEAD = 0.11
const FIRST_WAIT_S = 3
const WAIT_MIN_S = 6
const WAIT_RANGE_S = 5
const PULL = 10
const SINK = 0.9
const SINK_DAMPING = 1.8
const DRIFT_PER_S = 0.42

export type Ledge = readonly [x: number, y: number]

export type Drip = {
	/** Shape in letter units: center, radius, the ledge it hangs from and the neck tying it there. */
	x: number
	y: number
	radius: number
	ledge: number
	neck: number
	step: (seconds: number) => void
}

export function createDrip(
	ledges: readonly Ledge[],
	onRelease: (x: number, y: number, radius: number) => void,
): Drip {
	let growing = false
	let clock = -FIRST_WAIT_S

	const drip: Drip = {
		x: 0,
		y: 0,
		radius: 0,
		ledge: 0,
		neck: 0,
		step(seconds) {
			clock += seconds
			if (clock < 0) return
			if (!growing) {
				const [x, y] = ledges[Math.floor(Math.random() * ledges.length)]
				Object.assign(drip, { x, ledge: y })
				growing = true
			}
			const t = Math.min(1, clock / GROW_S)
			drip.radius = BEAD * Math.sqrt(t)
			drip.y = drip.ledge + HANG * t ** 3
			drip.neck = 1 - t ** 4
			if (t < 1) return
			onRelease(drip.x, drip.y, drip.radius)
			drip.radius = 0
			growing = false
			clock = -(WAIT_MIN_S + Math.random() * WAIT_RANGE_S)
		},
	}
	return drip
}

/** A spot in the shaft: sideways from its axis and distance ahead of the camera, in world units. */
export type Spot = { x: number; y: number; depth: number }

export type Fall = Spot & {
	speed: number
	sink: number
	seconds: number
}

export function startFall(spot: Spot): Fall {
	return { ...spot, speed: 0, sink: SINK, seconds: 0 }
}

/**
 * The camera falls too, so a freed bead first hangs beside it, then pulls ahead faster and faster
 * while drifting in from the wall. Returns true once it has reached the light.
 */
export function stepFall(fall: Fall, seconds: number): boolean {
	fall.seconds += seconds
	fall.speed += PULL * seconds
	fall.depth += fall.speed * seconds
	fall.sink *= Math.exp(-SINK_DAMPING * seconds)
	fall.y -= fall.sink * seconds
	const drift = Math.exp(-DRIFT_PER_S * seconds)
	fall.x *= drift
	fall.y *= drift
	return fall.depth >= LIGHT_DEPTH
}

/** Height against width of the bead as it rings from the pinch and settles into a sphere. */
export function wobble(seconds: number): number {
	return 1 + 0.42 * Math.cos(seconds * 15) * Math.exp(-seconds * 1.7)
}
