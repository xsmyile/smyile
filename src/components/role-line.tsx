import { type RefObject, useEffect, useRef } from "react"
import { IDENTITY } from "../lib/constants"

const LETTERS = [...IDENTITY.role].map((letter, place) => ({ letter, id: `letter-${place}` }))
const REACH_PX = 26
const DIP_PX = 7
const DIP_MS = 700

type Props = {
	/** Set to a function that hits the line at a viewport x, as a falling bead does. */
	hitRef: RefObject<((clientX: number) => void) | null>
	lineRef: RefObject<HTMLParagraphElement | null>
}

/** The role under the name; letters near a falling bead dip, flash and spring back. */
export function RoleLine({ hitRef, lineRef }: Props) {
	const lettersRef = useRef<HTMLSpanElement>(null)

	useEffect(() => {
		hitRef.current = (clientX) => {
			for (const letter of lettersRef.current?.children ?? []) {
				const box = letter.getBoundingClientRect()
				const near = Math.exp(-(((box.left + box.width / 2 - clientX) / REACH_PX) ** 2))
				if (near < 0.05) continue
				letter.animate(
					[
						{ transform: "none" },
						{
							transform: `translateY(${near * DIP_PX}px)`,
							color: "var(--accent)",
							offset: 0.14,
						},
						{ transform: `translateY(${near * DIP_PX * -0.35}px)`, offset: 0.42 },
						{ transform: `translateY(${near * DIP_PX * 0.12}px)`, offset: 0.7 },
						{ transform: "none" },
					],
					{ duration: DIP_MS, easing: "ease-out" },
				)
			}
		}
		return () => {
			hitRef.current = null
		}
	}, [hitRef])

	return (
		<p ref={lineRef}>
			<span className="sr-only">{IDENTITY.role}</span>
			<span ref={lettersRef} aria-hidden="true" className="role-letters">
				{LETTERS.map(({ letter, id }) => (
					<span key={id}>{letter}</span>
				))}
			</span>
		</p>
	)
}
