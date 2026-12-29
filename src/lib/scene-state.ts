/** What the backdrop and the page tell each other on every frame. */
export type SceneState = {
	/** Where the light at the end of the shaft is seen, as a share of the viewport. */
	light: { x: number; y: number }
	/** Counts the waves of light that have reached the camera. */
	echoes: number
	/** Strength of the last wave, 0..1. */
	strength: number
	/** Counts the waves the page has asked for. */
	calls: number
}

export function restingScene(): SceneState {
	return { light: { x: 0.5, y: 0.5 }, echoes: 0, strength: 0, calls: 0 }
}
