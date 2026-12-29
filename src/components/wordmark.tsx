import { type RefObject, useEffect, useRef, useState } from "react"
import { IDENTITY } from "../lib/constants"
import { type Fall, startFall, stepFall, wobble } from "../lib/drips"
import { CANVAS_BOX, createLiquidName, fallRate, NAME_ASPECT } from "../lib/liquid-name"
import { REDUCED_MOTION_QUERY } from "../lib/motion"
import type { SceneState } from "../lib/scene-state"

const MAX_STEP_S = 0.033
const SPARK_PX = 0.8
const RELEASE_DEPTH = 3.5

type Props = {
	sceneRef: RefObject<SceneState>
	paused: boolean
}

/** The name in liquid metal that mirrors the tunnel; plain lettering when WebGL is unavailable. */
export function Wordmark({ sceneRef, paused }: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null)
	const beadRef = useRef<HTMLSpanElement>(null)
	const pausedRef = useRef(paused)
	const [plain, setPlain] = useState(false)

	useEffect(() => {
		pausedRef.current = paused
	}, [paused])

	useEffect(() => {
		const canvas = canvasRef.current
		if (!canvas) return
		let flight: { fall: Fall; size: number } | null = null
		const name = createLiquidName(canvas, (bead) => {
			const box = canvas.getBoundingClientRect()
			const { view } = sceneRef.current
			if (!view) return
			const spot = view.fromScreen(
				(box.left + bead.x) / window.innerWidth,
				(box.top + bead.y) / window.innerHeight,
				RELEASE_DEPTH,
			)
			const { unit } = view.toScreen(spot)
			flight = { fall: startFall(spot), size: bead.radius / (unit * window.innerHeight) }
		})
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
			if (pausedRef.current) return
			name?.step(elapsed, sceneRef.current)
			fly(elapsed)
		}

		function fly(elapsed: number) {
			const bead = beadRef.current
			const scene = sceneRef.current
			if (!bead || !flight || !scene.view) return
			const landed = stepFall(flight.fall, elapsed * fallRate(scene.slow))
			const seen = scene.view.toScreen(flight.fall)
			const height = wobble(flight.fall.seconds)
			const radius = Math.max(SPARK_PX, flight.size * seen.unit * window.innerHeight)
			bead.style.transform = `translate(${seen.x * window.innerWidth}px, ${seen.y * window.innerHeight}px) scale(${radius / height}, ${radius * height})`
			bead.style.opacity = landed ? "0" : "1"
			if (!landed) return
			scene.strikes++
			flight = null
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
	}, [sceneRef])

	return (
		<h1 className="wordmark" style={{ aspectRatio: NAME_ASPECT }}>
			<span className={plain ? "wordmark-plain" : "sr-only"}>{IDENTITY.name}</span>
			<canvas ref={canvasRef} hidden={plain} style={CANVAS_BOX} />
			<span ref={beadRef} className="bead" />
		</h1>
	)
}
