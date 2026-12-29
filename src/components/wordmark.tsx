import { type RefObject, useEffect, useRef, useState } from "react"
import { useReducedMotion } from "../hooks/use-reduced-motion"
import { IDENTITY } from "../lib/constants"
import type { SceneState } from "../lib/scene-state"
import { CANVAS_BOX, createSteelName, NAME_ASPECT, type SteelName } from "../lib/steel-name"

const MAX_STEP_S = 0.05

type Props = {
	sceneRef: RefObject<SceneState>
	paused: boolean
}

/** The name cut in steel and lit by the shaft; plain lettering when WebGL is unavailable. */
export function Wordmark({ sceneRef, paused }: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null)
	const pausedRef = useRef(paused)
	const reduced = useReducedMotion()
	const [plain, setPlain] = useState(false)

	useEffect(() => {
		pausedRef.current = paused
	}, [paused])

	useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		let name: SteelName | null = null
		try {
			name = createSteelName(canvas)
		} catch (error) {
			console.warn("Name: the steel lettering could not start, showing plain text", error)
		}
		if (!name) {
			setPlain(true)
			return
		}
		let raf = 0
		let last = 0

		function frame(now: number) {
			raf = requestAnimationFrame(frame)
			const elapsed = last ? Math.min((now - last) / 1000, MAX_STEP_S) : 0
			last = now
			if (pausedRef.current) name?.skip(sceneRef.current)
			else name?.draw(elapsed, sceneRef.current)
		}

		function handleLost() {
			setPlain(true)
		}

		function fit() {
			name?.resize()
			if (reduced) name?.draw(0, sceneRef.current)
		}

		const observer = new ResizeObserver(fit)
		observer.observe(canvas)
		window.addEventListener("resize", fit)
		canvas.addEventListener("webglcontextlost", handleLost)
		if (!reduced) raf = requestAnimationFrame(frame)
		return () => {
			cancelAnimationFrame(raf)
			observer.disconnect()
			window.removeEventListener("resize", fit)
			canvas.removeEventListener("webglcontextlost", handleLost)
			name?.dispose()
		}
	}, [sceneRef, reduced])

	return (
		<h1 className="wordmark" style={{ aspectRatio: NAME_ASPECT }}>
			<span className={plain ? "wordmark-plain" : "sr-only"}>{IDENTITY.name}</span>
			<canvas ref={canvasRef} hidden={plain} style={CANVAS_BOX} />
		</h1>
	)
}
