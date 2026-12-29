import { useRef, useState } from "react"
import { useGitHub } from "../hooks/use-github"
import { type TerminalSession, useTerminalSession } from "../hooks/use-terminal-session"
import { IDENTITY } from "../lib/constants"
import { restingScene } from "../lib/scene-state"
import { Elsewhere, ProjectList } from "./home-sections"
import { PromptLine } from "./prompt-line"
import { TerminalFullscreen } from "./terminal-fullscreen"
import { TesseractBackdrop } from "./tesseract-backdrop"
import { Wordmark } from "./wordmark"

export function HomePage() {
	const github = useGitHub()
	const [fullscreen, setFullscreen] = useState(false)
	const openRef = useRef<HTMLButtonElement>(null)
	const sceneRef = useRef(restingScene())
	const terminal = useTerminalSession(github)
	const session: TerminalSession = {
		...terminal,
		run(command, view) {
			if (command.trim()) sceneRef.current.calls++
			terminal.run(command, view)
		},
	}

	return (
		<div className="relative">
			<TesseractBackdrop paused={fullscreen} sceneRef={sceneRef} />

			<main className={`home ${fullscreen ? "home-covered" : ""}`}>
				<div className="mast">
					<header>
						<Wordmark sceneRef={sceneRef} paused={fullscreen} />
						<p>{IDENTITY.role}</p>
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
