import {
	BoxGeometry,
	BufferGeometry,
	Float32BufferAttribute,
	InstancedBufferAttribute,
	InstancedMesh,
	LinearMipmapLinearFilter,
	type Matrix4,
	Mesh,
	Object3D,
	OrthographicCamera,
	PerspectiveCamera,
	Scene,
	ShaderMaterial,
	Vector2,
	Vector3,
	WebGLRenderer,
	WebGLRenderTarget,
} from "three"
import type { ShaftView } from "./scene-state"
import { BENDS, bendOffset, bendPhases, LIGHT_DEPTH } from "./tunnel-timeline"

type WorldFrame = {
	time: number
	travel: number
	look: { x: number; y: number }
	roll: number
	twist: number
	turn: number
	fade: number
	streak: number
	slow: number
	grain: number
	/** Distance of the wave of light climbing the shaft, or negative when there is none. */
	pulse: number
}

export type TesseractWorld = {
	render: (frame: WorldFrame) => void
	/** Reads the camera and the shaft as last drawn. */
	view: ShaftView
	resize: (width: number, height: number) => void
	dispose: () => void
}

const BAY = 2.5
const HALF = 3.2
const COUNT = 36
const SPAN = COUNT * BAY
const MAX_PIXELS = 3_200_000
const MAX_PIXEL_RATIO = 1.5
const MSAA_SAMPLES = 4
const EYE_W = 3

/** Steel from dark to bright: `CORE` is lit from the far end, `EDGE` tints near walls and holds. */
const CORE = [
	[0.06, 0.1, 0.16],
	[0.42, 0.62, 0.8],
	[0.74, 0.9, 1],
] as const
const EDGE = [
	[0.06, 0.065, 0.08],
	[0.42, 0.45, 0.5],
	[0.8, 0.84, 0.88],
] as const
const TURN_PER_DEPTH = 0.02
const FOLD_SHARE = 0.55
const INSIDE_AND_OUT: readonly number[] = [0, Math.PI]
const FIXED: readonly number[] = [-1]

/**
 * Every bay is a tesseract cell: a point's place between the inner and the outer wall is its
 * fourth coordinate. The cell turns in the plane of the fall axis and that fourth axis, then the
 * fourth axis is projected back in perspective, so inner walls swell outwards and outer ones close
 * in. The turn advances by halves, each turning a cell inside out, and travels up the shaft.
 * Complete bays wrap behind the camera so the near and far ends never shear apart.
 */
const vertex = `
	attribute vec3 data;
	attribute float start;
	uniform float travel;
	uniform float twist;
	uniform float turn;
	uniform float bends[${BENDS.length}];
	varying vec3 local;
	varying vec3 face;
	varying vec3 detail;
	varying vec3 point;

	const float EYE_W = ${EYE_W.toFixed(1)};
	const float HALF_BAY = ${(BAY / 2).toFixed(3)};
	const float WALL = ${((HALF * (EYE_W + 1)) / EYE_W).toFixed(4)};

	float foldAngle(float depth) {
		float halves = turn + depth * ${TURN_PER_DEPTH.toFixed(3)};
		float t = clamp(fract(halves) / ${FOLD_SHARE.toFixed(2)}, 0., 1.);
		return 3.1415927 * (floor(halves) + t * t * t * (t * (t * 6. - 15.) + 10.));
	}

	vec3 turnThroughFourth(vec3 p, float angle) {
		float radius = max(abs(p.x), abs(p.y));
		float fourth = EYE_W - EYE_W * WALL / radius;
		float along = p.z / HALF_BAY + 1.;
		float c = cos(angle), s = sin(angle);
		float turned = s * along + c * fourth;
		return vec3(
			p.xy * (EYE_W - fourth) / (EYE_W - turned),
			(c * along - s * fourth - 1.) * HALF_BAY
		);
	}

	float bend(float here, float reach, float phase) {
		return reach * (sin(here + phase) - sin(here) - phase * cos(here));
	}

	void main() {
		vec3 p = (instanceMatrix * vec4(position, 1.)).xyz;
		float depth = mod(data.x - travel + 4., ${SPAN.toFixed(2)}) - 4.;
		if (start >= 0.) p = turnThroughFourth(p, foldAngle(depth) + start);
		p.z -= depth;
		float angle = twist * p.z / (1. - 0.015 * p.z);
		float c = cos(angle), s = sin(angle);
		p.xy = mat2(c,s,-s,c) * p.xy;
		float ahead = max(-p.z, 0.);
${BENDS.map(({ axis, reach, wave }, i) => `		p[${axis}] += bend(bends[${i}], ${reach.toFixed(2)}, ${wave.toFixed(5)} * ahead);`).join("\n")}
		point = p;
		local = position + 0.5;
		face = abs(normal);
		detail = data;
		gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
	}
`

/** Store reflected light and distance separately so the lens can tint entire planes at once. */
const fragment = `
	varying vec3 local;
	varying vec3 face;
	varying vec3 detail;
	varying vec3 point;
	uniform float clock;
	uniform float pulse;

	void main() {
		vec3 margin = min(local,1.-local);
		vec3 pixel = max(fwidth(local),vec3(0.00001));
		vec3 bevel = (1. - face) * (1.-smoothstep(vec3(0.),pixel * 1.4,margin));
		float edge = max(max(bevel.x,bevel.y),bevel.z);
		float depth = max(-point.z,0.);
		float seed = detail.y;
		float cut = detail.z;
		float ray = dot(point.xy,vec2(0.53,0.84)) + 0.14 * depth + clock * 0.34;
		float flash = 0.5 + 0.5 * sin(ray + 3. * seed + 2.6 * cut);
		float strip = 0.5 + 0.5 * sin(0.6*ray + seed * 12. + point.z * 0.47);
		float glint = pow(flash,10.) * (0.25+0.75*strip);
		float shade = dot(face,vec3(0.17,0.3,0.044));
		float light = (shade + 0.42 * glint) * (0.2 + 0.8 * seed);
		light += (0.045 + 0.45 * glint + 0.14 * strip) * edge;
		light += cut * (0.14+0.70*flash);
		float fog = 1. - exp(-0.001 * depth - 0.00022 * depth * depth);
		light = mix(light,1.,fog);
		if (pulse >= 0.) {
			float behind = depth - pulse;
			float front = behind > 0. ? exp(-behind * .16) : exp(behind * .9);
			front *= .4 + .6 * smoothstep(4., 30., pulse);
			light += front * (.16 + .5 * light + .9 * edge + .5 * cut);
		}
		gl_FragColor = vec4(light, clamp(depth * .035, 0., 1.), 0., 1.);
	}
`

/** Sample progressively softer levels of the same image along rays to the vanishing point. */
const lens = `
	uniform sampler2D field;
	uniform float fade;
	uniform float slow;
	uniform float phase;
	uniform float grain;
	uniform float streak;
	uniform vec2 origin;
	uniform vec2 light;
	uniform vec3 core[3];
	uniform vec3 edge[3];
	varying vec2 uvScreen;

	const float STREAK_TAPS = 24.;
	const float SCATTER_TAPS = 16.;
	const float GRAIN = .016;

	float noise(vec2 p) {
		vec3 seed = fract(vec3(p.xyx) * .1031);
		seed += dot(seed,seed.yzx + 33.33);
		return fract((seed.x + seed.y) * seed.z);
	}

	vec3 film(float x, float tint) {
		vec3 shadow = vec3(.012,.015,.022);
		vec3 dark = mix(core[0],edge[0],tint);
		vec3 mid = mix(core[1],edge[1],tint);
		vec3 high = mix(core[2],edge[2],tint);
		vec3 color = mix(shadow,dark,smoothstep(.04,.4,x));
		color = mix(color,mid,smoothstep(.26,.64,x));
		color = mix(color,high,smoothstep(.55,.88,x));
		return mix(color,vec3(.97,.99,1.),smoothstep(.76,1.18,x));
	}

	void main() {
		vec2 uv = uvScreen;
		vec2 ray = uv - origin;
		float n = noise(gl_FragCoord.xy + fract(grain) * 73.);
		float sharp = texture2D(field,uv).r;
		if (streak > 0.002) {
			vec2 hop = ray * streak / STREAK_TAPS;
			float level = max(0., log2(length(hop * vec2(textureSize(field,0)))) - 1.5);
			float blur = 0.;
			float weight = 0.;
			for (float i=0.;i<STREAK_TAPS;i++) {
				float share = 1. - .7 * i / STREAK_TAPS;
				blur += share * textureLod(field,uv - hop * i,level).r;
				weight += share;
			}
			sharp = mix(sharp, blur/weight, smoothstep(.002,.045,streak)*.75);
		}
		float broad = textureLod(field,uv,5.5).r;
		float soft = textureLod(field,uv,2.6).r;
		float scatter = 0.;
		for (float i=0.;i<SCATTER_TAPS;i++) {
			float k = (i + .5) / SCATTER_TAPS;
			scatter += textureLod(field,uv - (uv - light) * k * .65,2.5 + 2.*k).r;
		}
		scatter *= 10. / SCATTER_TAPS;
		float glow = .14 * soft + .23 * broad + .05 * scatter;
		float distanceTone = textureLod(field, uv, 4.).g;
		float turn = smoothstep(.2 * distanceTone, .72 + .28 * distanceTone, slow);
		float cold = .6 * (1.-smoothstep(.15,.55,distanceTone));
		float tint = mix(cold,1.,turn);
		tint = mix(tint, .85, phase * smoothstep(.12,1.,distanceTone));
		vec3 color = film(.73 * sharp + glow - .145,tint);
		color += (1.-color) * (film(soft*1.18,tint) * .27 + film(broad*1.5,tint)*.19);
		color += (1.-color) * film(scatter*.16,tint) * .27;
		vec2 d = abs(uv - .5) * 2.;
		float vignette = 1.-smoothstep(.38,1.18,length(d));
		color *= .065 + .935 * vignette;
		gl_FragColor = vec4(fade * (color + GRAIN * (n-.5)),1.);
	}
`

/**
 * Each bay has four stepped walls, with spine members joining the next bay in depth. Every member
 * is placed twice, half a turn apart, so a bay turned inside out is as detailed as before. Only the
 * backing walls stay put.
 */
function lattice(material: ShaderMaterial) {
	let state = 579
	function random() {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0
		return state / 4294967296
	}
	const dummy = new Object3D()
	const matrices: Matrix4[] = []
	const attributes: number[] = []
	const starts: number[] = []
	for (let bay = 0; bay < COUNT; bay++) {
		for (let side = 0; side < 4; side++) {
			const a = (side * Math.PI) / 2
			function bar(
				x: number,
				y: number,
				z: number,
				w: number,
				h: number,
				d: number,
				light = 0,
				turns = INSIDE_AND_OUT,
			) {
				dummy.position.set(Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, z)
				dummy.rotation.z = a
				dummy.scale.set(w, h, d)
				dummy.updateMatrix()
				const seed = random()
				for (const start of turns) {
					matrices.push(dummy.matrix.clone())
					attributes.push(bay * BAY, seed, light)
					starts.push(start)
				}
			}
			bar(0, HALF, 0, HALF * 2 + 0.24, 0.165, 0.355)
			bar(0, HALF - 0.13, 0.15, HALF * 2, 0.02, 0.13, 0.65)
			for (let j = -2; j < 2; j++) {
				const x = (j * HALF) / 2
				bar(x, HALF, -BAY / 2, 0.066, 0.108, BAY)
				bar(x, HALF * 1.5, 0, 0.12, HALF, 0.13)
				bar(x * 2, HALF * 2, -BAY / 2, 0.19, 0.28, BAY)
			}
			bar(0, HALF * 2, 0, HALF * 4, 0.3, 0.25, 0.3)
			for (let j = 0; j < 17; j++) {
				const x = (random() - 0.5) * 2 * HALF
				const y = HALF + 0.012 + random() * 0.15
				bar(x, y, -BAY / 2, 0.005 + random() * 0.012, 0.012, BAY * 1.2, random() * 0.85)
			}
			bar(0, HALF * 2.15, -BAY / 2, HALF * 4.55, 0.03, BAY + 0.05, 0, FIXED)
			for (let i = 0; i < 7; i++) {
				const x = (random() - 0.5) * HALF * 2
				const y = HALF + 0.18 + random() * 1.3
				const w = 0.17 + random() ** 2 * 1.2
				const depth = 1.85 + random() * 0.65
				const z = -0.2 - random() * (BAY - depth)
				bar(x, y, z, w, 0.04 + random() * 0.23, depth)
				if (random() < 0.35) {
					for (let j = 0; j < 5; j++) bar(x + j * 0.065, y - 0.17, z, 0.036, 0.16, depth, 0.07)
				}
				if (random() < 0.37) bar(x - w * 0.5 - 0.035, y, z, 0.014, 0.012, depth * 1.5, 1.2)
			}
			for (let i = 0; i < 2; i++) {
				const x = (random() - 0.5) * HALF * 1.5
				const y = HALF - 0.08 - random() * 0.07
				const w = 0.28 + random() * 2.4
				const z = random() * 0.33 - 0.165
				bar(x, y, z, w, 0.02 + random() * 0.14, 0.06 + random() * 0.26, random() < 0.18 ? 0.85 : 0)
			}
		}
	}
	const geometry = new BoxGeometry()
	geometry.setAttribute("data", new InstancedBufferAttribute(new Float32Array(attributes), 3))
	geometry.setAttribute("start", new InstancedBufferAttribute(new Float32Array(starts), 1))
	const mesh = new InstancedMesh(geometry, material, matrices.length)
	matrices.forEach((m, i) => {
		mesh.setMatrixAt(i, m)
	})
	mesh.frustumCulled = false
	return mesh
}

export function createTesseractWorld(canvas: HTMLCanvasElement): TesseractWorld {
	const renderer = new WebGLRenderer({
		canvas,
		antialias: false,
		powerPreference: "high-performance",
	})
	renderer.setClearColor(0xffffff)
	const scene = new Scene()
	const camera = new PerspectiveCamera(72, 1, 0.05, 110)
	camera.rotation.order = "ZXY"
	const uniforms = {
		travel: { value: 0 },
		twist: { value: 0 },
		turn: { value: 0 },
		bends: { value: bendPhases(0) },
		clock: { value: 0 },
		pulse: { value: -1 },
	}
	const material = new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms })
	const structure = lattice(material)
	scene.add(structure)

	const target = new WebGLRenderTarget(1, 1, {
		minFilter: LinearMipmapLinearFilter,
		generateMipmaps: true,
		samples: MSAA_SAMPLES,
	})
	const screen = new Scene()
	const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
	const params = {
		field: { value: target.texture },
		fade: { value: 0 },
		slow: { value: 0 },
		phase: { value: 0 },
		grain: { value: 0 },
		streak: { value: 0 },
		origin: { value: new Vector2() },
		light: { value: new Vector2() },
		core: { value: CORE.flat() },
		edge: { value: EDGE.flat() },
	}
	const film = new ShaderMaterial({
		uniforms: params,
		vertexShader: `varying vec2 uvScreen;
		void main(){uvScreen=position.xy*.5+.5;gl_Position=vec4(position,1.);}`,
		fragmentShader: lens,
		depthTest: false,
		depthWrite: false,
	})
	const lightPoint = new Vector3()
	const probe = new Vector3()
	let phases = bendPhases(0)

	/** The turn of the shaft at a depth, as the vertex shader applies it. */
	function twistCos(depth: number): [cos: number, sin: number] {
		const angle = (-uniforms.twist.value * depth) / (1 + 0.015 * depth)
		return [Math.cos(angle), Math.sin(angle)]
	}

	const view: ShaftView = {
		toScreen({ x, y, depth }) {
			const [cos, sin] = twistCos(depth)
			const [bendX, bendY] = bendOffset(phases, depth)
			probe.set(bendX + cos * x - sin * y, bendY + sin * x + cos * y, -depth).project(camera)
			return {
				x: 0.5 + probe.x / 2,
				y: 0.5 - probe.y / 2,
				unit: camera.projectionMatrix.elements[5] / 2 / depth,
			}
		},
		fromScreen(x, y, depth) {
			const [cos, sin] = twistCos(depth)
			const [bendX, bendY] = bendOffset(phases, depth)
			probe
				.set(x * 2 - 1, 1 - y * 2, 0.5)
				.unproject(camera)
				.sub(camera.position)
			const reach = (-depth - camera.position.z) / probe.z
			const px = camera.position.x + probe.x * reach - bendX
			const py = camera.position.y + probe.y * reach - bendY
			return { x: cos * px + sin * py, y: cos * py - sin * px, depth }
		},
	}
	const triangle = new BufferGeometry()
	triangle.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
	screen.add(new Mesh(triangle, film))

	return {
		view,
		render({ time, travel, look, roll, twist, turn, fade, streak, slow, grain, pulse }) {
			camera.fov = 71 + Math.max(0, 1 - camera.aspect) * 48 - slow * 14 + streak * 60
			camera.position.set(0.56 * Math.cos(time * 0.29), 0.43 * Math.sin(time * 0.49), 0)
			camera.rotation.set(-look.y * 0.11, -look.x * 0.14, roll - 1.035)
			camera.updateProjectionMatrix()
			phases = bendPhases(travel)
			uniforms.bends.value = phases
			uniforms.travel.value = travel % SPAN
			uniforms.twist.value = twist
			uniforms.turn.value = turn % 2
			uniforms.clock.value = time
			uniforms.pulse.value = pulse
			params.fade.value = fade
			params.slow.value = slow
			params.phase.value = (0.5 - 0.5 * Math.cos(time * 0.21)) ** 3
			params.grain.value = grain
			params.streak.value = streak
			const { x: pitch, y: yaw } = camera.rotation
			const scale = camera.projectionMatrix.elements[5] / 2
			params.origin.value.set(
				0.5 + (scale * Math.tan(yaw)) / camera.aspect,
				0.5 - (scale * Math.tan(pitch)) / Math.cos(yaw),
			)
			camera.updateMatrixWorld()
			lightPoint.set(...bendOffset(phases, LIGHT_DEPTH), -LIGHT_DEPTH).project(camera)
			params.light.value.set(0.5 + lightPoint.x / 2, 0.5 + lightPoint.y / 2)
			renderer.setRenderTarget(target)
			renderer.render(scene, camera)
			renderer.setRenderTarget(null)
			renderer.render(screen, flat)
		},
		resize(width, height) {
			const ratio = Math.min(
				window.devicePixelRatio || 1,
				MAX_PIXEL_RATIO,
				Math.sqrt(MAX_PIXELS / (width * height)),
			)
			renderer.setPixelRatio(ratio)
			renderer.setSize(width, height, false)
			target.setSize(Math.floor(width * ratio), Math.floor(height * ratio))
			camera.aspect = width / height
		},
		dispose() {
			triangle.dispose()
			film.dispose()
			structure.geometry.dispose()
			structure.dispose()
			material.dispose()
			target.dispose()
			renderer.dispose()
		},
	}
}
