import { createDrip, type Floor, type Ledge } from "./drips"
import type { SceneState } from "./scene-state"

/** The name as liquid metal: a distance field around letter strokes, shaded as a curved mirror. */

type Point = readonly [x: number, y: number]
type Stroke = { points: readonly Point[]; radius: number }

const ADVANCE = 0.94
const CENTER = 0.36
const PAD_X = 0.34
const PAD_Y = 0.42
const PAD_BOTTOM = 1.5
const HEIGHT = 1 + PAD_Y + PAD_BOTTOM
const DRIPS = 2
const HELD_FALL = 0.12
const S_STEPS = 20
const BOLD = 0.105
const REGULAR = 0.052
const MAX_PIXEL_RATIO = 2
const RIPPLES = 4
const RIPPLE_LIFE_S = 3
const POUR_S = 1.5
const DROP_RADIUS = 0.12
const DROP_REACH = 0.55
const DROP_STIFFNESS = 90
const DROP_DAMPING = 11
const DROP_GROW_PER_S = 7
const WAVE_SPEED = 2.4

function arc(cy: number, from: number, to: number): Point[] {
	return Array.from({ length: S_STEPS + 1 }, (_, i) => {
		const angle = ((from + ((to - from) * i) / S_STEPS) * Math.PI) / 180
		return [CENTER + 0.27 * Math.cos(angle), cy + 0.215 * Math.sin(angle)]
	})
}

const LETTERS: readonly (readonly (readonly Point[])[])[] = [
	[[...arc(0.285, -28, -270), ...arc(0.715, -90, 152).slice(1)]],
	[
		[
			[0.04, 1],
			[0.04, 0],
			[0.36, 0.56],
			[0.68, 0],
			[0.68, 1],
		],
	],
	[
		[
			[0.04, 0],
			[0.36, 0.5],
			[0.68, 0],
		],
		[
			[0.36, 0.5],
			[0.36, 1],
		],
	],
	[
		[
			[0.12, 0],
			[0.6, 0],
		],
		[
			[0.36, 0],
			[0.36, 1],
		],
		[
			[0.12, 1],
			[0.6, 1],
		],
	],
	[
		[
			[0.1, 0],
			[0.1, 1],
			[0.66, 1],
		],
	],
	[
		[
			[0.66, 0],
			[0.1, 0],
			[0.1, 1],
			[0.66, 1],
		],
		[
			[0.1, 0.5],
			[0.56, 0.5],
		],
	],
]

const STROKES: readonly Stroke[] = LETTERS.flatMap((strokes, letter) =>
	strokes.map((points) => ({
		points: points.map(([x, y]): Point => [x + letter * ADVANCE, y]),
		radius: letter === 0 ? BOLD : REGULAR,
	})),
)

const SEGMENTS = STROKES.flatMap(({ points, radius }) =>
	points.slice(1).map((end, i) => ({ ends: [...points[i], ...end], radius })),
)

const NAME_WIDTH = (LETTERS.length - 1) * ADVANCE + CENTER * 2
export const NAME_ASPECT = NAME_WIDTH

/** Places the canvas around the letters' own box, with room above and below for loose metal. */
export const CANVAS_BOX = {
	left: `${(-PAD_X / NAME_WIDTH) * 100}%`,
	width: `${(1 + (PAD_X * 2) / NAME_WIDTH) * 100}%`,
	top: `${-PAD_Y * 100}%`,
	height: `${HEIGHT * 100}%`,
} as const

const LEDGES: readonly Ledge[] = [
	[0.34, 0.97],
	[0.04 + ADVANCE, 1],
	[0.68 + ADVANCE, 1],
	[CENTER + ADVANCE * 2, 1],
	[0.22 + ADVANCE * 3, 1],
	[0.42 + ADVANCE * 4, 1],
	[0.42 + ADVANCE * 5, 1],
]

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`

const FRAGMENT = `#version 300 es
precision highp float;
const int COUNT = ${SEGMENTS.length};
const int RIPPLES = ${RIPPLES};
const int FIRST_LETTER = ${S_STEPS * 2};
uniform vec4 ends[COUNT];
uniform float radii[COUNT];
uniform vec4 ripples[RIPPLES];
uniform vec3 drop;
uniform vec4 beads[${DRIPS}];
uniform vec2 necks[${DRIPS}];
uniform vec2 size;
uniform float time;
uniform float pour;
uniform float travel;
uniform float roll;
uniform float slow;
out vec4 color;

float join(float a, float b, float k) {
	float h = max(k - abs(a - b), 0.) / k;
	return min(a, b) - h * h * k * .25;
}

/** Below zero inside the metal; divided by the local radius, so -1 is the ridge of a stroke. */
float field(vec2 p) {
	float d = 9.;
	for (int i = p.x > 1.2 ? FIRST_LETTER : 0; i < COUNT; i++) {
		vec2 a = ends[i].xy, along = ends[i].zw - a;
		float t = clamp(dot(p - a, along) / dot(along, along), 0., 1.);
		vec2 near = a + along * t;
		float pull = drop.z * exp(-dot(near - drop.xy, near - drop.xy) * 9.);
		float flow = clamp(pour * 2.2 - near.x * .2, 0., 1.);
		float radius = radii[i] * (1. + .35 * pull) * flow;
		d = min(d, length(p - near) - radius + .16 * (1. - flow));
	}
	for (int i = 0; i < ${DRIPS}; i++) {
		vec4 bead = beads[i];
		if (bead.z <= 0.) continue;
		vec2 stretch = bead.w > 0. ? vec2(1. + 2.2 * bead.w, 1. - .72 * bead.w) : vec2(1. + .4 * bead.w, 1. - bead.w);
		float shape = (length((p - bead.xy) / stretch) - bead.z) * min(stretch.x, stretch.y);
		if (necks[i].y > 0.) {
			float down = clamp((p.y - necks[i].x) / max(bead.y - necks[i].x, .001), 0., 1.);
			float neck = length(p - vec2(bead.x, mix(necks[i].x, bead.y, down))) - bead.z * (.25 + .5 * necks[i].y);
			shape = join(shape, neck, .05);
		}
		d = join(d, shape, .07);
	}
	return join(d, length(p - drop.xy) - ${DROP_RADIUS} * drop.z + .02 * (1. - drop.z), .16);
}

float swell(vec2 p) {
	float h = .0035 * sin(p.x * 7. + time * 1.1) * sin(p.y * 6. - time * .8);
	for (int i = 0; i < RIPPLES; i++) {
		if (ripples[i].w == 0.) continue;
		float age = ripples[i].z;
		float r = length(p - ripples[i].xy) - age * ${WAVE_SPEED.toFixed(1)};
		h += ripples[i].w * .02 * exp(-r * r * 9. - age * 1.3) * cos(r * 13.);
	}
	return h;
}

float body(vec2 p) { return field(p) - swell(p); }

float tunnel(vec2 dir) {
	float c = cos(roll), s = sin(roll);
	vec2 q = abs(mat2(c, s, -s, c) * dir);
	float square = max(q.x, q.y);
	float ring = fract(log(square + .06) * 1.7 - travel * .09);
	return smoothstep(0., .12, ring) * smoothstep(.62, .2, ring);
}

vec3 steel(float x) {
	vec3 tone = mix(vec3(.03, .045, .07), vec3(.3, .42, .54), smoothstep(0., .42, x));
	tone = mix(tone, vec3(.66, .85, .98), smoothstep(.34, .74, x));
	return mix(tone, vec3(1.), smoothstep(.72, 1.05, x));
}

void main() {
	vec2 p = vec2(gl_FragCoord.x / size.x * ${(NAME_WIDTH + PAD_X * 2).toFixed(4)} - ${PAD_X}, (1. - gl_FragCoord.y / size.y) * ${HEIGHT.toFixed(4)} - ${PAD_Y});
	float pixel = ${HEIGHT.toFixed(4)} / size.y;
	float d = body(p);
	float cover = smoothstep(pixel * .75, -pixel * .75, d);
	if (cover <= 0.) { color = vec4(0.); return; }
	float e = .012;
	vec2 slope = vec2(body(p + vec2(e, 0.)) - body(p - vec2(e, 0.)), body(p + vec2(0., e)) - body(p - vec2(0., e))) / (2. * e);
	float bulk = mix(${REGULAR}, ${BOLD}, smoothstep(.98, .78, p.x));
	float rim = clamp(1. + d / bulk, 0., 1.);
	vec2 tilt = slope * rim * .94;
	tilt += 1.6 * vec2(swell(p + vec2(e, 0.)) - swell(p - vec2(e, 0.)), swell(p + vec2(0., e)) - swell(p - vec2(0., e))) / (2. * e);
	tilt *= min(1., .97 / max(length(tilt), .001));
	vec3 n = vec3(tilt.x, -tilt.y, sqrt(1. - dot(tilt, tilt)));
	vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
	float x = .6 + .34 * r.y;
	x -= .5 * exp(-pow((r.y + .42) / .2, 2.));
	x += .42 * (tunnel(r.xy / (1.3 + r.z) + .08) - .35) * smoothstep(.1, .8, length(r.xy));
	x += 1.1 * pow(max(dot(n, normalize(vec3(-.35, .62, .7))), 0.), 40.);
	x += .22 * pow(rim, 6.);
	vec3 tone = mix(steel(x), steel(x) * vec3(.93, .97, 1.06), slow);
	color = vec4(tone * cover, cover);
}`

function compile(gl: WebGL2RenderingContext): WebGLProgram {
	const program = gl.createProgram()
	for (const [kind, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(kind)
		if (!shader) throw new Error("Name: the WebGL context was lost while creating a shader")
		gl.shaderSource(shader, source)
		gl.compileShader(shader)
		gl.attachShader(program, shader)
		gl.deleteShader(shader)
	}
	gl.linkProgram(program)
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(`Name: the metal shader failed to link: ${gl.getProgramInfoLog(program)}`)
	}
	return program
}

export type LiquidName = {
	/** Advances the metal and draws it. */
	step: (seconds: number, scene: SceneState) => void
	/** Draws the settled lettering once. */
	still: () => void
	/** Pointer position in CSS pixels from the top left of the canvas, or null once it leaves. */
	attract: (at: { x: number; y: number } | null) => void
	/** Where the line below sits, in CSS pixels from the top left of the canvas. */
	setFloor: (top: number, right: number) => void
	resize: () => void
	dispose: () => void
}

/** Returns null when WebGL2 is unavailable, so the caller can show plain text. */
export function createLiquidName(
	canvas: HTMLCanvasElement,
	onLand: (canvasX: number) => void,
): LiquidName | null {
	const gl = canvas.getContext("webgl2", { alpha: true, antialias: false })
	if (!gl) return null
	const program = compile(gl)
	const activate = gl.useProgram.bind(gl)
	activate(program)
	const at = (name: string) => gl.getUniformLocation(program, name)
	const buffer = gl.createBuffer()
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
	const corner = gl.getAttribLocation(program, "corner")
	gl.enableVertexAttribArray(corner)
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
	gl.uniform4fv(at("ends"), new Float32Array(SEGMENTS.flatMap((s) => s.ends)))
	gl.uniform1fv(at("radii"), new Float32Array(SEGMENTS.map((s) => s.radius)))
	const uniforms = {
		ripples: at("ripples"),
		drop: at("drop"),
		beads: at("beads"),
		necks: at("necks"),
		size: at("size"),
		time: at("time"),
		pour: at("pour"),
		travel: at("travel"),
		roll: at("roll"),
		slow: at("slow"),
	}

	const ripples = Array.from({ length: RIPPLES }, () => ({ x: 0, y: 0, age: 99, force: 0 }))
	const drop = { x: 0, y: 0.5, vx: 0, vy: 0, size: 0 }
	const drips = Array.from({ length: DRIPS }, () =>
		createDrip(LEDGES, (x) => onLand(((x + PAD_X) * canvas.clientHeight) / HEIGHT)),
	)
	const floor: Floor = { y: 2, right: 0 }
	let target: Point | null = null
	let time = 0
	let folds = 0
	let nextRipple = 0
	let touching = false

	function ripple(x: number, y: number, force: number) {
		ripples[nextRipple] = { x, y, age: 0, force }
		nextRipple = (nextRipple + 1) % RIPPLES
	}

	function draw(pour: number, scene: SceneState) {
		if (!gl) return
		gl.viewport(0, 0, canvas.width, canvas.height)
		gl.uniform2f(uniforms.size, canvas.width, canvas.height)
		gl.uniform1f(uniforms.time, time)
		gl.uniform1f(uniforms.pour, pour)
		gl.uniform1f(uniforms.travel, scene.travel)
		gl.uniform1f(uniforms.roll, scene.roll % (2 * Math.PI))
		gl.uniform1f(uniforms.slow, scene.slow)
		gl.uniform3f(uniforms.drop, drop.x, drop.y, drop.size)
		gl.uniform4fv(
			uniforms.beads,
			drips.flatMap((d) => [d.x, d.y, d.radius, d.flat]),
		)
		gl.uniform2fv(
			uniforms.necks,
			drips.flatMap((d) => [d.ledge, d.neck]),
		)
		gl.uniform4fv(
			uniforms.ripples,
			ripples.flatMap((r) => [r.x, r.y, r.age, r.age < RIPPLE_LIFE_S ? r.force : 0]),
		)
		gl.drawArrays(gl.TRIANGLES, 0, 3)
	}

	function reaches([x, y]: Point): boolean {
		return SEGMENTS.some(({ ends: [ax, ay, bx, by] }) => {
			const length = (bx - ax) ** 2 + (by - ay) ** 2
			const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length))
			return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < REGULAR * 2
		})
	}

	return {
		step(seconds, scene) {
			time += seconds
			if (scene.folds > folds) ripple(-0.3, 0.5, 1.6)
			folds = scene.folds
			const fall = seconds * (1 - (1 - HELD_FALL) * scene.slow)
			for (const drip of drips) drip.step(fall, floor)
			for (const r of ripples) r.age += seconds
			drop.size += ((target ? 1 : 0) - drop.size) * (1 - Math.exp(-DROP_GROW_PER_S * seconds))
			if (target) {
				drop.vx += ((target[0] - drop.x) * DROP_STIFFNESS - drop.vx * DROP_DAMPING) * seconds
				drop.vy += ((target[1] - drop.y) * DROP_STIFFNESS - drop.vy * DROP_DAMPING) * seconds
				drop.x += drop.vx * seconds
				drop.y += drop.vy * seconds
				const now = reaches([drop.x, drop.y])
				if (now && !touching) ripple(drop.x, drop.y, 1)
				touching = now
			}
			draw(Math.min(1, time / POUR_S), scene)
		},
		still() {
			draw(1, { roll: 0.5, travel: 3, slow: 0, folds: 0 })
		},
		attract(at) {
			if (!at) {
				target = null
				return
			}
			const unit = HEIGHT / canvas.clientHeight
			const x = at.x * unit - PAD_X
			const y = at.y * unit - PAD_Y
			const near =
				x > -DROP_REACH && x < NAME_WIDTH + DROP_REACH && y > -DROP_REACH && y < 1 + DROP_REACH
			if (near && !target && drop.size < 0.05) Object.assign(drop, { x, y, vx: 0, vy: 0 })
			target = near ? [x, y] : null
		},
		setFloor(top, right) {
			const unit = HEIGHT / canvas.clientHeight
			floor.y = top * unit - PAD_Y
			floor.right = right * unit - PAD_X
		},
		resize() {
			const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
			canvas.width = Math.round(canvas.clientWidth * ratio)
			canvas.height = Math.round(canvas.clientHeight * ratio)
		},
		dispose() {
			gl.deleteBuffer(buffer)
			gl.deleteProgram(program)
		},
	}
}
