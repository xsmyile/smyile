import { useSyncExternalStore } from "react"
import { REDUCED_MOTION_QUERY } from "../lib/motion"

function subscribe(onChange: () => void): () => void {
	const query = window.matchMedia(REDUCED_MOTION_QUERY)
	query.addEventListener("change", onChange)
	return () => query.removeEventListener("change", onChange)
}

/** Whether the visitor asks for less motion, following changes while the page is open. */
export function useReducedMotion(): boolean {
	return useSyncExternalStore(subscribe, () => window.matchMedia(REDUCED_MOTION_QUERY).matches)
}
