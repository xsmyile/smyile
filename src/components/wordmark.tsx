import { type RefObject, useEffect, useRef, useState } from "react"
import { IDENTITY } from "../lib/constants"
import { CANVAS_BOX, createLiquidName, NAME_ASPECT } from "../lib/liquid-name"
import { REDUCED_MOTION_QUERY } from "../lib/motion"
import type { SceneState } from "../lib/scene-state"

const MAX_STEP_S = 0.033
const LANDING = 0.3

type Props = {
	sceneRef: RefObject<SceneState>
	paused: boolean
	/** The line of text beads fall on. */
	lineRef: RefObject<HTMLElement | null>
	hitRef: RefObject<((clientX: number) => void) | null>
}

/** The name in liquid metal that mirrors the tunnel; plain lettering when WebGL is unavailable. */
export function Wordmark({ sceneRef, paused, lineRef, hitRef }: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null)
	const pausedRef = useRef(paused)
	const [plain, setPlain] = useState(false)

	useEffect(() => {
		pausedRef.current = paused
	}, [paused])

	useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		const name = createLiquidName(canvas, (x) =>
			hitRef.current?.(canvas.getBoundingClientRect().left + x),
		)
		if (!name) {
			setPlain(true)
			return
		}
		const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches
		let raf = 0
		let last = 0

		function frame(now: number) {
			raf = requestAnimationFrame(frame)
			const elapsed = last ? Math.min((now - last) / 1000, MAX_STEP_S) : 0
			last = now
			if (!pausedRef.current) name?.step(elapsed, sceneRef.current)
		}

		function handleMove(e: PointerEvent) {
			if (!canvas || e.pointerType !== "mouse") return
			const box = canvas.getBoundingClientRect()
			name?.attract({ x: e.clientX - box.left, y: e.clientY - box.top })
		}

		function handleLeave() {
			name?.attract(null)
		}

		const observer = new ResizeObserver(() => {
			name.resize()
			const box = canvas.getBoundingClientRect()
			const line = lineRef.current?.getBoundingClientRect()
			if (line) name.setFloor(line.top + line.height * LANDING - box.top, line.right - box.left)
			if (reduced) name.still()
		})
		observer.observe(canvas)
		if (!reduced) {
			raf = requestAnimationFrame(frame)
			window.addEventListener("pointermove", handleMove)
			document.documentElement.addEventListener("pointerleave", handleLeave)
		}
		return () => {
			cancelAnimationFrame(raf)
			observer.disconnect()
			window.removeEventListener("pointermove", handleMove)
			document.documentElement.removeEventListener("pointerleave", handleLeave)
			name.dispose()
		}
	}, [sceneRef, lineRef, hitRef])

	return (
		<h1 className="wordmark" style={{ aspectRatio: NAME_ASPECT }}>
			<span className={plain ? "wordmark-plain" : "sr-only"}>{IDENTITY.name}</span>
			<canvas ref={canvasRef} hidden={plain} style={CANVAS_BOX} />
		</h1>
	)
}
