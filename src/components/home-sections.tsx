import { NETWORK, PROJECTS, SOCIAL_LINKS } from "../lib/constants"
import { ProjectMark } from "./project-mark"

export function ProjectList() {
	return (
		<section aria-label="Projects" className="projects">
			{PROJECTS.map((project) => {
				const title = (
					<>
						<ProjectMark id={project.id} />
						{project.name}
						<span className="sr-only"> {project.description}</span>
					</>
				)
				return project.online ? (
					<a
						key={project.id}
						href={project.url}
						target="_blank"
						rel="noopener noreferrer"
						title={project.description}
					>
						{title}
						<svg
							width="13"
							height="13"
							viewBox="0 0 16 16"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.4"
							aria-hidden="true"
						>
							<path d="M3 13L13 3M4 3h9v9" />
						</svg>
					</a>
				) : (
					<span key={project.id} title={project.description}>
						{title}
						<svg
							width="13"
							height="13"
							viewBox="0 0 16 16"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.4"
							aria-hidden="true"
						>
							<rect x="3" y="7" width="10" height="7" rx="1" />
							<path d="M5 7V5a3 3 0 0 1 6 0v2" />
						</svg>
						<span className="sr-only">Private</span>
					</span>
				)
			})}
		</section>
	)
}

function Links({ items }: { items: readonly { label: string; url: string }[] }) {
	return (
		<div>
			{items.map((item) => (
				<a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer">
					{item.label}
				</a>
			))}
		</div>
	)
}

export function Elsewhere() {
	const orgs = NETWORK.flatMap((node) => {
		const web = node.links.find((link) => link.kind === "web")
		return web ? [{ label: node.label, url: web.url }] : []
	})
	return (
		<nav aria-label="Elsewhere" className="elsewhere">
			<Links items={orgs} />
			<Links items={SOCIAL_LINKS} />
		</nav>
	)
}
