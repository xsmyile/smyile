import type { Spot } from "./drips"

export type ShaftView = {
	/** Where a spot is seen, as a share of the viewport, and the viewport heights a unit spans. */
	toScreen: (spot: Spot) => { x: number; y: number; unit: number }
	/** The spot at a depth that is seen at a share of the viewport. */
	fromScreen: (x: number, y: number, depth: number) => Spot
}

/** What the backdrop and the name tell each other on every frame. */
export type SceneState = {
	roll: number
	travel: number
	slow: number
	/** Maps between the shaft and the screen, once the scene is up. */
	view: ShaftView | null
	/** Counts the waves, 4D or of light, that have reached the camera. */
	waves: number
	/** Counts the beads of metal that have reached the light; the name writes it. */
	strikes: number
}

export function restingScene(): SceneState {
	return { roll: 0, travel: 0, slow: 0, view: null, waves: 0, strikes: 0 }
}
