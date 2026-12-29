import { useRef, useState } from "react"
import { useGitHub } from "../hooks/use-github"
import { useTerminalSession } from "../hooks/use-terminal-session"
import { restingScene } from "../lib/scene-state"
import { Elsewhere, ProjectList } from "./home-sections"
import { PromptLine } from "./prompt-line"
import { RoleLine } from "./role-line"
import { TerminalFullscreen } from "./terminal-fullscreen"
import { TesseractBackdrop } from "./tesseract-backdrop"
import { Wordmark } from "./wordmark"

export function HomePage() {
	const github = useGitHub()
	const [fullscreen, setFullscreen] = useState(false)
	const openRef = useRef<HTMLButtonElement>(null)
	const sceneRef = useRef(restingScene())
	const lineRef = useRef<HTMLParagraphElement>(null)
	const hitRef = useRef<((clientX: number) => void) | null>(null)
	const session = useTerminalSession(github)

	return (
		<div className="relative">
			<TesseractBackdrop paused={fullscreen} sceneRef={sceneRef} />

			<main className={`home ${fullscreen ? "home-covered" : ""}`}>
				<div className="mast">
					<header>
						<Wordmark sceneRef={sceneRef} paused={fullscreen} lineRef={lineRef} hitRef={hitRef} />
						<RoleLine lineRef={lineRef} hitRef={hitRef} />
					</header>
					<PromptLine session={session} openRef={openRef} onOpen={() => setFullscreen(true)} />
				</div>
				<div className="directory">
					<ProjectList />
					<Elsewhere />
				</div>
			</main>
			<TerminalFullscreen
				open={fullscreen}
				onOpenChange={setFullscreen}
				session={session}
				returnFocusRef={openRef}
			/>
		</div>
	)
}
