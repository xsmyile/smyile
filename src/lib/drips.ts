/** Beads of metal that swell under a letter, pinch off and fall on the line below. */

const GROW_S = 1.7
const SPLAT_S = 0.45
const HANG = 0.2
const BEAD = 0.062
const GRAVITY = 7
const FIRST_WAIT_S = 3.5
const WAIT_MIN_S = 3
const WAIT_RANGE_S = 5

export type Ledge = readonly [x: number, y: number]

/** Where a bead lands, and how far right the line below reaches, in letter units. */
export type Floor = { y: number; right: number }

type Phase = "wait" | "grow" | "fall" | "splat"

export type Drip = {
	/** Shape for the shader: center, radius, flatness, and the ledge a neck still ties it to. */
	x: number
	y: number
	radius: number
	flat: number
	ledge: number
	neck: number
	step: (seconds: number, floor: Floor) => void
}

export function createDrip(ledges: readonly Ledge[], onLand: (x: number) => void): Drip {
	let phase: Phase = "wait"
	let clock = -FIRST_WAIT_S
	let velocity = 0

	function enter(next: Phase, startAt = 0) {
		phase = next
		clock = startAt
	}

	const drip: Drip = {
		x: 0,
		y: 0,
		radius: 0,
		flat: 0,
		ledge: 0,
		neck: 0,
		step(seconds, floor) {
			clock += seconds
			if (phase === "wait" && clock >= 0) {
				const above = ledges.filter(([x]) => x < floor.right)
				if (above.length === 0) return
				const [x, y] = above[Math.floor(Math.random() * above.length)]
				Object.assign(drip, { x, y, ledge: y, flat: 0 })
				enter("grow")
			}
			if (phase === "grow") {
				const t = Math.min(1, clock / GROW_S)
				drip.radius = BEAD * Math.sqrt(t)
				drip.y = drip.ledge + HANG * t ** 3
				drip.neck = 1 - t ** 4
				if (t === 1) {
					velocity = (3 * HANG) / GROW_S
					enter("fall")
				}
			} else if (phase === "fall") {
				velocity += GRAVITY * seconds
				drip.y += velocity * seconds
				drip.neck = 0
				drip.flat = -Math.min(0.35, velocity * 0.09)
				if (drip.y >= floor.y) {
					drip.y = floor.y
					onLand(drip.x)
					enter("splat")
				}
			} else if (phase === "splat") {
				const t = Math.min(1, clock / SPLAT_S)
				drip.flat = 1 - (1 - t) ** 3
				drip.radius = BEAD * (1 - t * t)
				if (t === 1) {
					drip.radius = 0
					enter("wait", -(WAIT_MIN_S + Math.random() * WAIT_RANGE_S))
				}
			}
		},
	}
	return drip
}
