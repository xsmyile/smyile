/** What the backdrop shares with the name on every frame, so its metal mirrors the same tunnel. */
export type SceneState = {
	roll: number
	travel: number
	slow: number
	/** Counts the 4D waves that have reached the camera. */
	folds: number
}

export function restingScene(): SceneState {
	return { roll: 0, travel: 0, slow: 0, folds: 0 }
}
