import { type RefObject, useMemo } from "react"
import type { TerminalSession } from "../hooks/use-terminal-session"
import { commandName, EXIT_COMMAND } from "../lib/terminal-commands"
import { getVisitorId } from "../lib/visitor-id"
import { Prompt } from "./terminal-output"

const INPUT_ID = "prompt-line"
const INPUT_MAX_LENGTH = 200

type Props = {
	session: TerminalSession
	openRef: RefObject<HTMLButtonElement | null>
	onOpen: () => void
}

/** One-line prompt: a command runs in the session and opens the fullscreen terminal on its output. */
export function PromptLine({ session, openRef, onOpen }: Props) {
	const visitorId = useMemo(() => getVisitorId(), [])

	function run(command: string) {
		const name = commandName(command)
		if (name === EXIT_COMMAND) {
			session.setInput("")
			return
		}
		session.run(command)
		if (name !== "clear") onOpen()
	}

	return (
		<div className="prompt">
			<form
				onSubmit={(e) => {
					e.preventDefault()
					run(session.input)
				}}
				className="flex items-center text-sm"
			>
				<label htmlFor={INPUT_ID} className="shrink-0 whitespace-pre">
					<Prompt id={visitorId} />
				</label>
				<input
					id={INPUT_ID}
					type="text"
					value={session.input}
					aria-label="Terminal command"
					data-terminal-input=""
					onChange={(e) => session.setInput(e.target.value)}
					onKeyDown={session.handleKeyDown}
					maxLength={INPUT_MAX_LENGTH}
					placeholder="help"
					className="min-w-0 w-18 flex-1 bg-transparent text-sm text-ink caret-ink outline-none placeholder:text-faint pointer-coarse:text-base"
					spellCheck={false}
					autoComplete="off"
					autoCapitalize="none"
				/>
				<button
					ref={openRef}
					type="button"
					onClick={onOpen}
					aria-label="Open fullscreen terminal"
					title="Fullscreen (ctrl+k)"
					className="shortcut"
				>
					<span className="pointer-coarse:hidden">ctrl+k</span>
					<svg
						aria-hidden="true"
						className="hidden pointer-coarse:inline"
						width="16"
						height="16"
						viewBox="0 0 16 16"
						stroke="currentColor"
						fill="none"
						strokeWidth="1.5"
					>
						<path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4" />
					</svg>
				</button>
			</form>
		</div>
	)
}
