import { BOLT_END, EDGES, LETTER_ENDS, NAME_WIDTH } from "./letter-shapes"
import type { SceneState } from "./scene-state"

/** The name cut in steel: chiselled facets lit by the light at the end of the shaft. */

const PAD = 0.55
const HEIGHT = 1 + PAD * 2
const MAX_PIXEL_RATIO = 2
const BLADE_SPEED = 7.5
const BLADE_START = -0.7
const AFTERGLOW_PER_S = 2.6
const LAST_BLADE_S = 4

export const NAME_ASPECT = NAME_WIDTH

const BEVEL = 0.05

/** Places the canvas around the letters' own box, with room for the glow. */
export const CANVAS_BOX = {
	left: `${(-PAD / NAME_WIDTH) * 100}%`,
	width: `${(1 + (PAD * 2) / NAME_WIDTH) * 100}%`,
	top: `${-PAD * 100}%`,
	height: `${HEIGHT * 100}%`,
} as const

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`

const FRAGMENT = `#version 300 es
precision highp float;
const int EDGES = ${EDGES.length};
const int LETTERS = ${LETTER_ENDS.length};
uniform vec4 edges[EDGES];
uniform int ends[LETTERS];
uniform vec2 size;
uniform vec2 light;
uniform float blade;
uniform float strength;
uniform float ember;
out vec4 color;

/** Signed distance to the letters, and the way out of the metal in yz. */
vec3 letters(vec2 p) {
	vec3 best = vec3(9., 0., 0.);
	int edge = 0;
	for (int s = 0; s < LETTERS; s++) {
		float near = 81.;
		vec2 away = vec2(0.);
		bool inside = false;
		for (; edge < ends[s]; edge++) {
			vec2 a = edges[edge].xy, b = edges[edge].zw;
			vec2 along = b - a;
			vec2 q = p - a - along * clamp(dot(p - a, along) / dot(along, along), 0., 1.);
			float d = dot(q, q);
			if (d < near) { near = d; away = q; }
			if ((a.y > p.y) != (b.y > p.y) && p.x < a.x + along.x * (p.y - a.y) / along.y) inside = !inside;
		}
		float d = sqrt(near) * (inside ? -1. : 1.);
		if (d < best.x) best = vec3(d, away / (inside ? -sqrt(near) : sqrt(near)));
	}
	return best;
}

void main() {
	vec2 p = vec2(gl_FragCoord.x / size.x * ${(NAME_WIDTH + PAD * 2).toFixed(4)}, (1. - gl_FragCoord.y / size.y) * ${HEIGHT.toFixed(4)}) - ${PAD.toFixed(2)};
	float pixel = ${HEIGHT.toFixed(4)} / size.y;
	vec3 shape = letters(p);
	float d = shape.x;
	bool bolt = p.x < ${BOLT_END.toFixed(3)};
	float cover = smoothstep(pixel * .7, -pixel * .7, d);
	float front = p.x + (p.y - .5) * -.38;
	float sweep = strength * exp(-pow((front - blade) / .2, 2.));
	float trail = strength * smoothstep(0., .1, blade - front) * exp(-(blade - front) * 1.1);
	float heat = sweep + .35 * trail + (bolt ? ember : 0.);

	const float bevel = ${BEVEL.toFixed(3)};
	float slope = smoothstep(-bevel - pixel, -bevel + pixel, d);
	vec2 toLight = normalize(light - p);
	float facing = dot(shape.yz, toLight);
	float facet = .36 + .5 * smoothstep(-.35, 1., facing) + .12 * smoothstep(.2, -1., shape.z);
	float face = .5 + .16 * (1. - p.y) + .05 * sin(p.y * 210. + sin(p.x * 31.) * 2.);
	float tone = mix(face, facet, slope);
	tone += .3 * smoothstep(-pixel * 2.4, -pixel * .6, d) * smoothstep(-.3, .8, facing);
	vec3 metal = mix(vec3(.05, .06, .075), vec3(.93, .96, 1.), tone);
	metal += vec3(.82, .92, 1.) * heat;

	float halo = heat * (.5 * exp(-max(d, 0.) * 26.) + .28 * exp(-max(d, 0.) * 7.));
	float alpha = clamp(cover + halo * (1. - cover), 0., 1.);
	color = vec4(min(metal, 1.) * cover + vec3(.66, .84, 1.) * halo * (1. - cover), alpha);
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
		throw new Error(`Name: the steel shader failed to link: ${gl.getProgramInfoLog(program)}`)
	}
	return program
}

export type SteelName = {
	draw: (seconds: number, scene: SceneState) => void
	/** Lets waves pass unseen while the name is covered. */
	skip: (scene: SceneState) => void
	resize: () => void
	dispose: () => void
}

/** Returns null when WebGL2 is unavailable, so the caller can show plain text. */
export function createSteelName(canvas: HTMLCanvasElement): SteelName | null {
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
	gl.uniform4fv(at("edges"), new Float32Array(EDGES.flat()))
	gl.uniform1iv(at("ends"), new Int32Array(LETTER_ENDS))
	const uniforms = {
		size: at("size"),
		light: at("light"),
		blade: at("blade"),
		strength: at("strength"),
		ember: at("ember"),
	}
	let echoes = 0
	let since = LAST_BLADE_S
	let strength = 0
	let box = canvas.getBoundingClientRect()

	return {
		draw(seconds, scene) {
			since += seconds
			if (scene.echoes > echoes) {
				since = 0
				strength = scene.strength
			}
			echoes = scene.echoes
			const lit = since < LAST_BLADE_S ? strength : 0
			const unit = HEIGHT / box.height
			gl.viewport(0, 0, canvas.width, canvas.height)
			gl.uniform2f(uniforms.size, canvas.width, canvas.height)
			gl.uniform2f(
				uniforms.light,
				(scene.light.x * window.innerWidth - box.left) * unit - PAD,
				(scene.light.y * window.innerHeight - box.top) * unit - PAD,
			)
			gl.uniform1f(uniforms.blade, BLADE_START + since * BLADE_SPEED)
			gl.uniform1f(uniforms.strength, lit)
			gl.uniform1f(uniforms.ember, lit * Math.exp(-since * AFTERGLOW_PER_S))
			gl.drawArrays(gl.TRIANGLES, 0, 3)
		},
		skip(scene) {
			echoes = scene.echoes
			since = LAST_BLADE_S
		},
		resize() {
			const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
			box = canvas.getBoundingClientRect()
			canvas.width = Math.round(box.width * ratio)
			canvas.height = Math.round(box.height * ratio)
		},
		dispose() {
			gl.deleteBuffer(buffer)
			gl.deleteProgram(program)
		},
	}
}
