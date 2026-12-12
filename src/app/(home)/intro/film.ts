// 开场 MG 动画：一个纯函数式的时间线。render(t) 只根据时间 t 计算每个图形的状态，
// 所以可以跟音频时钟精确对齐，也可以直接跳到任意一帧调试。
//
// 0–2s   光圈扇叶打开，在重音上一格格转动
// 2–4s   扇叶缩成胶片盘，胶片带着「生活日常」里的照片划过
// 4–6s   黄色：轨道线 + 花朵扇叶，最后炸成碎片
// 6–8s   墨色：一层层圆角卡片组成的隧道向前推进
// 8–10s  纸色：雨丝变成 LITTLE THINGS I LOVE，再收拢成一个点
// 10–11s 点变成圆形遮罩打开，露出真正的首页

import siteContent from '@/config/site-content.json'

const NS = 'http://www.w3.org/2000/svg'

// 配色直接取博客的主题（src/config/site-content.json → theme / backgroundColors），
// 改了博客配色，开场动画会跟着变。
const theme = siteContent.theme
export const COLORS = {
	// 描边、文字、按钮。不用博客正文的深棕（大面积出现时太重），
	// 用比主色稍深一点的湖蓝，整体保持清新。
	ink: '#2f9bbb',
	brand: theme.colorBrand, // 主色：青
	gold: theme.colorBrandSecondary, // 辅色：黄
	soft: siteContent.backgroundColors[1] ?? theme.colorBrand, // 浅青，博客背景光斑的颜色
	cream: siteContent.backgroundColors[2] ?? '#ffffff', // 米白
	paper: theme.colorBg, // 底色：博客的浅蓝背景
	glass: 'rgba(255,255,255,0.6)', // 博客卡片的「毛玻璃白」，大面积图形都用它
	edge: '#ffffff' // 博客卡片的白描边
}
// 学博客的配色规矩：大面积 = 白色毛玻璃 + 白描边；饱和的青、黄只用在小点缀上；
// 需要一块显眼的颜色时，用博客自己的「青 → 黄」渐变（globals.css 里的 bg-linear / text-linear）。
const LINEAR = 'url(#intro-linear)'
const C = COLORS

// 开场序章：比正片早 4 秒（两小节）。第一小节是歌的 riser，第二小节是第一次落点后的律动。
// render(t) 里 t < 0 的部分就是序章，t = 0 起是原来的光圈扇叶。
export const LEAD = 4
// 正片三段 = 光圈 / 胶片 / 文字，各一小节；之后是揭幕。轨道和隧道两段已删掉，内部仍沿用原来的时间轴，用 warp 跳过。
export const END = 7
const warp = (t: number) => (t < 4 ? t : t + 4)
export const REVEAL = [10, 10.9] as const

type Attrs = Record<string, string | number>

function h<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, parent?: Element): SVGElementTagNameMap[K] {
	const el = document.createElementNS(NS, tag) as SVGElementTagNameMap[K]
	for (const k in attrs) el.setAttribute(k, String(attrs[k]))
	parent?.appendChild(el)
	return el
}
const set = (el: Element, attrs: Attrs) => {
	for (const k in attrs) el.setAttribute(k, String(attrs[k]))
}

export const E = {
	linear: (x: number) => x,
	out: (x: number) => 1 - Math.pow(1 - x, 3),
	in: (x: number) => x * x * x,
	inOut: (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
	outExpo: (x: number) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x)),
	inExpo: (x: number) => (x === 0 ? 0 : Math.pow(2, 10 * x - 10)),
	outBack: (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2)
}
export const seg = (t: number, a: number, b: number, ease = E.linear) => (t <= a ? 0 : t >= b ? 1 : ease((t - a) / (b - a)))
const pulse = (t: number, t0: number, len: number) => (t <= t0 || t >= t0 + len ? 0 : Math.sin((Math.PI * (t - t0)) / len))
const lerp = (a: number, b: number, p: number) => a + (b - a) * p
const tf = (x: number, y: number, r = 0, s: number | [number, number] = 1) =>
	`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${r.toFixed(2)}) scale(${Array.isArray(s) ? `${s[0].toFixed(4)} ${s[1].toFixed(4)}` : s.toFixed(4)})`
const show = (el: Element, on: boolean) => ((el as SVGElement).style.display = on ? '' : 'none')

function rng(seed: number) {
	return () => {
		seed |= 0
		seed = (seed + 0x6d2b79f5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

const polar = (r: number, deg: number) => {
	const a = ((deg - 90) * Math.PI) / 180
	return [r * Math.cos(a), r * Math.sin(a)]
}
function sector(r0: number, r1: number, a0: number, a1: number) {
	const large = a1 - a0 > 180 ? 1 : 0
	const [x0, y0] = polar(r1, a0)
	const [x1, y1] = polar(r1, a1)
	const [x2, y2] = polar(r0, a1)
	const [x3, y3] = polar(r0, a0)
	return `M${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${large} 0 ${x3} ${y3}Z`
}
const sparkle = (s: number) => {
	const k = s * 0.14
	return `M0 ${-s}Q${k} ${-k} ${s} 0Q${k} ${k} 0 ${s}Q${-k} ${k} ${-s} 0Q${-k} ${-k} 0 ${-s}Z`
}

// tagline：落点前逐个翻出来的英文；subline：下面那行中文（不传就显示名字）
export type FilmOptions = { photos: string[]; tagline: string; name: string; subline?: string }

export function createFilm(svg: SVGSVGElement, { photos, tagline, name, subline }: FilmOptions) {
	svg.innerHTML = ''
	const defs = h('defs', {}, svg)

	const bg = h('rect', { x: -5000, y: -5000, width: 10000, height: 10000, fill: C.paper }, svg)
	const linear = h('linearGradient', { id: 'intro-linear', x1: 0, y1: 0, x2: 1, y2: 1 }, defs)
	h('stop', { offset: '0%', 'stop-color': C.brand }, linear)
	h('stop', { offset: '100%', 'stop-color': C.gold }, linear)
	// 大面积用的两条浅渐变：青、黄各自往浅处走，不互相混（青黄直接混在大块上会发绿发脏）
	const cyanFade = h('linearGradient', { id: 'intro-cyan', x1: 0, y1: 0, x2: 1, y2: 1 }, defs)
	h('stop', { offset: '0%', 'stop-color': C.brand }, cyanFade)
	h('stop', { offset: '100%', 'stop-color': C.soft, 'stop-opacity': 0.5 }, cyanFade)
	const goldFade = h('linearGradient', { id: 'intro-gold', x1: 0, y1: 0, x2: 1, y2: 1 }, defs)
	h('stop', { offset: '0%', 'stop-color': C.gold }, goldFade)
	h('stop', { offset: '100%', 'stop-color': C.cream, 'stop-opacity': 0.6 }, goldFade)
	const textLinear = h('linearGradient', { id: 'intro-text-linear', x1: -420, y1: -120, x2: 420, y2: 120, gradientUnits: 'userSpaceOnUse' }, defs)
	h('stop', { offset: '40%', 'stop-color': C.brand }, textLinear)
	h('stop', { offset: '100%', 'stop-color': C.gold }, textLinear)
	// 和博客首页一样：底部飘着几团高斯模糊的色块（黄 / 浅青 / 米白）
	const blur = h('filter', { id: 'intro-bubble-blur', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs)
	h('feGaussianBlur', { stdDeviation: 90 }, blur)
	const bubbles = h('g', { filter: 'url(#intro-bubble-blur)' }, svg)
	const bubbleColors = siteContent.backgroundColors.length ? siteContent.backgroundColors : [C.gold, C.soft, C.cream]
	const bubbleList = [
		[-760, 560, 420],
		[-120, 700, 380],
		[620, 560, 440],
		[980, -520, 300]
	].map(([cx, cy, r], i) => ({ el: h('circle', { cx, cy, r, fill: bubbleColors[i % bubbleColors.length] }, bubbles), cx, cy, i }))

	// ================= 序章：点 → 涟漪 → RINTA =================
	const g0 = h('g', {}, svg)
	const riserRipples = [-3.4, -3.05, -2.75, -2.55, -2.42].map(start => ({
		start,
		el: h('circle', { r: 0, fill: 'none', stroke: C.brand, 'stroke-width': 3 }, g0)
	}))
	const preDot = h('circle', { r: 0, fill: C.soft }, g0)
	const burst = h('circle', { r: 0, fill: 'none', stroke: C.edge, 'stroke-width': 3 }, g0)
	const burst2 = h('circle', { r: 0, fill: 'none', stroke: C.brand, 'stroke-width': 1.5 }, g0)
	const wordmark = h('g', {}, g0)
	const wordLetters = [...name.toUpperCase()].map((ch, i, all) => {
		const el = h(
			'text',
			{
				'text-anchor': 'middle',
				'dominant-baseline': 'central',
				'font-size': 210,
				'font-family': "'Averia Gruesa Libre','PingFang SC',sans-serif",
				fill: 'url(#intro-text-linear)'
			},
			wordmark
		)
		el.textContent = ch
		return { el, x: (i - (all.length - 1) / 2) * 165 }
	})
	const wordLine = h('line', { x1: -230, y1: 150, x2: 230, y2: 150, stroke: C.brand, 'stroke-width': 4, 'stroke-linecap': 'round' }, wordmark)
	const wordDot = h('circle', { cy: 150, r: 9, fill: C.soft }, wordmark)
	const preSparks = Array.from({ length: 10 }, (_, i) => ({
		el: h('path', { d: sparkle(14 + (i % 3) * 8), fill: [C.gold, C.soft, C.brand][i % 3], stroke: C.edge, 'stroke-width': 2 }, g0),
		a: i * 36 + 12,
		dist: 330 + (i % 4) * 90
	}))

	function renderPrologue(t: number) {
		// 第一小节：点出现、越来越快的涟漪、最后一口气吸回去
		const grow = seg(t, -3.3, -2.45, E.in)
		const inhale = seg(t, -2.4, -2.06, E.inOut)
		// 第一帧就显示点，接住入口页的那个点，点击后画面不会空白
		const dotR = (10 + 4 * seg(t, -4, -3.7, E.outBack) + 26 * grow) * (1 - 0.8 * inhale)
		preDot.setAttribute('r', String(t < -2.02 ? Math.max(0, dotR) : 0))
		riserRipples.forEach(({ start, el }) => {
			const p = seg(t, start, start + 0.75, E.out)
			el.setAttribute('r', String(p * 300))
			el.setAttribute('opacity', String(p > 0 && t < -2.05 ? 1 - p : 0))
		})
		// 落点：光环炸开，RINTA 一个字一个字弹出来
		const b = seg(t, -2, -1.25, E.outExpo)
		burst.setAttribute('r', String(b * 1300))
		burst.setAttribute('opacity', String(b > 0 ? 0.8 * (1 - seg(t, -1.9, -1.25)) : 0))
		const b2 = seg(t, -1.95, -1.1, E.outExpo)
		burst2.setAttribute('r', String(b2 * 900))
		burst2.setAttribute('opacity', String(b2 > 0 ? 0.5 * (1 - seg(t, -1.85, -1.1)) : 0))
		const beat = Math.max(pulse(t, -1.05, 0.4), pulse(t, -0.05, 0.4))
		const exit = seg(t, -0.5, 0, E.inOut)
		set(wordmark, { transform: tf(0, -40 - 30 * exit, 0, (1 + 0.012 * beat) * (1 + 0.06 * exit)), opacity: 1 - exit })
		wordLetters.forEach(({ el, x }, i) => {
			const p = seg(t, -2 + i * 0.07, -2 + i * 0.07 + 0.6, E.out)
			set(el, { transform: `translate(${x} ${(1 - p) * 40}) scale(${0.96 + 0.04 * p})`, opacity: p })
		})
		const ln = seg(t, -1.6, -1.1, E.out)
		set(wordLine, { 'stroke-dasharray': 460, 'stroke-dashoffset': 460 * (1 - ln) })
		set(wordDot, { cx: lerp(-230, 230, ln), opacity: ln > 0 ? 1 : 0 })
		preSparks.forEach(sp => {
			const p = seg(t, -2, -1.2, E.outExpo)
			const [x, y] = polar(sp.dist * p, sp.a)
			set(sp.el, { transform: tf(x, y, p * 160, Math.max(0.0001, 1 - seg(t, -1.4, -0.9))), opacity: p > 0 ? 1 : 0 })
		})
	}

	// ================= 场景 1、2：博客同款的毛玻璃卡片 =================
	// 照博客首页的样子：白色毛玻璃卡片 + 白描边 + 很淡的阴影，轻轻浮进来，不闪、不转、不硬切。
	const shadow = h('filter', { id: 'intro-card-shadow', x: '-30%', y: '-30%', width: '160%', height: '180%' }, defs)
	h('feDropShadow', { dx: 0, dy: 26, stdDeviation: 22, 'flood-color': '#000', 'flood-opacity': 0.06 }, shadow)
	const pics = photos.length ? photos : []
	let clipSeq = 0
	const roundClip = (x: number, y: number, w: number, hh: number, r: number) => {
		const id = `intro-clip-${clipSeq++}`
		const c = h('clipPath', { id }, defs)
		h('rect', { x, y, width: w, height: hh, rx: r }, c)
		return `url(#${id})`
	}
	// 一张卡片：外层 g 负责位置/动画，里面画卡片底和内容（坐标以卡片中心为原点）
	const card = (w: number, hh: number, parent: Element) => {
		const g = h('g', {}, parent)
		const r = Math.min(w, hh) * 0.2
		h('rect', { x: -w / 2, y: -hh / 2, width: w, height: hh, rx: r, fill: C.glass, stroke: C.edge, 'stroke-width': 2, filter: 'url(#intro-card-shadow)' }, g)
		return { g, r }
	}
	const photo = (g: Element, i: number, x: number, y: number, w: number, hh: number, r: number) => {
		if (!pics.length) {
			h('rect', { x, y, width: w, height: hh, rx: r, fill: C.soft, opacity: 0.35 }, g)
			return
		}
		h('image', { href: pics[i % pics.length], x, y, width: w, height: hh, preserveAspectRatio: 'xMidYMid slice', 'clip-path': roundClip(x, y, w, hh, r) }, g)
	}
	const textLines = (g: Element, x: number, y: number, widths: number[], gap = 30) =>
		widths.forEach((w, i) => h('rect', { x, y: y + i * gap, width: w, height: 12, rx: 6, fill: C.brand, opacity: i === 0 ? 0.35 : 0.14 }, g))

	const g1 = h('g', {}, svg)
	type Card = { g: SVGGElement; x: number; y: number; from: [number, number]; at: number }
	const cards1: Card[] = []
	const add = (w: number, hh: number, x: number, y: number, from: [number, number], at: number, draw: (g: SVGGElement, r: number) => void) => {
		const c = card(w, hh, g1)
		draw(c.g, c.r)
		cards1.push({ g: c.g, x, y, from, at })
	}
	// 左：导航卡（几行字）
	add(250, 330, -420, -30, [-120, 0], 0, g => {
		h('circle', { cx: -70, cy: -120, r: 22, fill: C.soft, opacity: 0.6 }, g)
		h('rect', { x: -38, y: -130, width: 80, height: 18, rx: 9, fill: C.brand, opacity: 0.45 }, g)
		h('rect', { x: -95, y: -62, width: 190, height: 40, rx: 16, fill: C.cream }, g)
		textLines(g, -60, -48, [90, 70, 80, 60, 74], 42)
	})
	// 中上：照片卡
	add(400, 210, 0, -270, [0, -80], 0.25, (g, r) => photo(g, 0, -184, -89, 368, 178, r * 0.8))
	// 中：打招呼卡（头像 + 渐变名字）
	add(400, 300, 0, 40, [0, 90], 0.5, g => {
		h('circle', { cx: 0, cy: -48, r: 58, fill: C.cream, stroke: C.edge, 'stroke-width': 4 }, g)
		if (pics.length) h('image', { href: pics[1 % pics.length], x: -56, y: -104, width: 112, height: 112, preserveAspectRatio: 'xMidYMid slice', 'clip-path': roundClip(-56, -104, 112, 112, 56) }, g)
		const hi = h('text', { y: 60, 'text-anchor': 'middle', 'font-size': 30, 'font-family': "'Averia Gruesa Libre','PingFang SC',sans-serif", fill: C.ink, opacity: 0.75 }, g)
		hi.textContent = 'Hi, I’m'
		const nm = h('text', { y: 106, 'text-anchor': 'middle', 'font-size': 44, 'letter-spacing': 2, 'font-family': "'Averia Gruesa Libre','PingFang SC',sans-serif", fill: LINEAR }, g)
		nm.textContent = name
	})
	// 右上：小时钟卡
	add(240, 130, 400, -240, [120, 0], 0.75, g => {
		h('rect', { x: -95, y: -44, width: 190, height: 88, rx: 26, fill: C.paper, opacity: 0.8 }, g)
		const tx = h('text', { y: 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 50, 'letter-spacing': 6, 'font-family': "'SF Mono',Menlo,monospace", fill: C.ink, opacity: 0.7 }, g)
		tx.textContent = '21:58'
	})
	// 右下：日历卡，「今天」那格用博客的青→黄渐变
	add(270, 280, 410, 60, [120, 60], 1, g => {
		textLines(g, -105, -110, [110], 0)
		for (let i = 0; i < 25; i++) {
			const cx = -96 + (i % 5) * 48
			const cy = -50 + Math.floor(i / 5) * 40
			const today = i === 12
			h('rect', { x: cx - 15, y: cy - 13, width: 30, height: 26, rx: 9, fill: today ? LINEAR : C.brand, opacity: today ? 1 : 0.1 }, g)
		}
	})
	// 左下：最新文章卡
	add(270, 140, -400, 280, [-80, 80], 1.25, g => {
		h('rect', { x: -110, y: -40, width: 70, height: 70, rx: 18, fill: C.cream }, g)
		textLines(g, -24, -34, [120, 100, 70], 30)
	})

	// 场景 2：生活日常的照片，一张张放在毛玻璃卡片里，慢慢横着滑过去
	const g2 = h('g', {}, svg)
	const row = h('g', {}, g2)
	const rowCards = Array.from({ length: 7 }, (_, i) => {
		const c = card(340, 250, row)
		photo(c.g, i + 2, -154, -109, 308, 218, c.r * 0.75)
		const x = (i - 3) * 390
		const y = i % 2 ? 46 : -46
		return { g: c.g, x, y, i }
	})
	// 歌里 2.25–2.8s（画面时间）有一段「滋滋滋」的高频噪声，最重的几下落在 16 分音符上。
	// 这一段照片带不再匀速滑，而是每「滋」一下往前跳一格、停住，卡在声音上；其余时间慢慢滑。
	const ZAP = [2.25, 2.375, 2.5, 2.625, 2.75]
	const STEP = 95
	function rowX(t: number) {
		const before = lerp(520, 400, seg(t, 1.75, 2.25, E.out))
		const steps = ZAP.reduce((sum, tk) => sum + seg(t, tk, tk + 0.06, E.out), 0)
		const after = lerp(0, 450, seg(t, 2.8, 4, E.inOut))
		return before - steps * STEP - after
	}
	// 每一下「滋」时离屏幕中心最近的那张照片
	const zapCard = ZAP.map(tk => {
		const x = rowX(tk + 0.06)
		return rowCards.reduce((best, c) => (Math.abs(x + c.x) < Math.abs(x + rowCards[best].x) ? c.i : best), 0)
	})
	// ================= 场景 3：黄色轨道 + 花 =================
	const g3 = h('g', {}, svg)
	const orbits = [0, 45, 90, 135].map(rot => {
		const rx = 470
		const ry = 150
		const len = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)))
		const el = h(
			'ellipse',
			{ rx, ry, fill: 'none', stroke: C.ink, 'stroke-width': 2.5, transform: `rotate(${rot})`, 'stroke-dasharray': len, 'stroke-dashoffset': len },
			g3
		)
		return { el, rot, rx, ry, len }
	})
	const orbitDots = [C.soft, C.cream, C.ink, C.brand].map(fill => h('circle', { r: 10, fill, stroke: C.ink, 'stroke-width': 3 }, g3))
	const flower = h('g', {}, g3)
	const petalColors = [C.ink, C.brand, C.soft, C.cream, C.ink, C.brand, C.soft, C.cream]
	const petals = petalColors.map((fill, i) => {
		const g = h('g', {}, flower)
		h('path', { d: sector(66, 250, i * 45 + 5, i * 45 + 40), fill, stroke: C.ink, 'stroke-width': fill === C.cream ? 3 : 0 }, g)
		h('path', { d: sector(150, 170, i * 45 + 12, i * 45 + 33), fill: C.cream, opacity: fill === C.cream ? 0 : 0.55 }, g)
		return { g, mid: i * 45 + 22.5 }
	})
	h('circle', { r: 62, fill: C.brand, stroke: C.ink, 'stroke-width': 5 }, flower)
	h('path', { d: sparkle(34), fill: C.cream }, flower)
	const r3 = rng(11)
	const shards = Array.from({ length: 22 }, (_, i) => {
		const kind = i % 3
		const s = 18 + r3() * 30
		const d =
			kind === 0
				? `M0 ${-s}L${s} ${s}L${-s} ${s}Z`
				: kind === 1
					? `M${-s} ${-s}H${s}V${s}H${-s}Z`
					: `M0 0L${s * 1.4} 0A${s * 1.4} ${s * 1.4} 0 0 1 0 ${s * 1.4}Z`
		const el = h('path', { d, fill: [C.ink, C.brand, C.soft, C.cream][i % 4], stroke: C.ink, 'stroke-width': 2 }, g3)
		return { el, a: r3() * 360, dist: 260 + r3() * 520, spin: (r3() - 0.5) * 540 }
	})
	const wipeInk = h('rect', { fill: C.ink }, g3)

	// ================= 场景 4：卡片隧道 =================
	const g4 = h('g', {}, svg)
	const tunnel = h('g', {}, g4)
	const layerStyles = [
		{ fill: C.cream, stroke: C.ink },
		{ fill: C.brand, stroke: C.cream },
		{ fill: C.ink, stroke: C.cream },
		{ fill: C.paper, stroke: C.ink }
	]
	const layers = Array.from({ length: 10 }, (_, i) => {
		const st = layerStyles[i % layerStyles.length]
		const g = h('g', {}, tunnel)
		const body = h('rect', { fill: st.fill }, g)
		const line = h('rect', { fill: 'none', stroke: st.stroke, 'stroke-width': 2, 'stroke-dasharray': '10 8', 'vector-effect': 'non-scaling-stroke' }, g)
		return { g, body, line, i }
	})
	const rings4 = [0.75, 1, 1.25].map(() => h('circle', { r: 0, fill: 'none', stroke: C.brand, 'stroke-width': 4 }, g4))
	const core4 = h('path', { d: sparkle(42), fill: C.soft, stroke: C.cream, 'stroke-width': 3 }, g4)
	const wipeWhite = h('rect', { fill: C.paper }, g4)

	// ================= 场景 5：文字 =================
	const g5 = h('g', {}, svg)
	const chars = [...tagline]
	const cell = Math.min(42, 820 / Math.max(1, chars.length - 1))
	const letters = chars
		.map((ch, i) => ({ ch, x: (i - (chars.length - 1) / 2) * cell }))
		.filter(l => l.ch !== ' ')
		.map((l, i) => {
			const el = h(
				'text',
				{
					x: 0,
					y: 0,
					'text-anchor': 'middle',
					'dominant-baseline': 'central',
					'font-size': 46,
					'font-family': "'SF Mono','JetBrains Mono',Menlo,monospace",
					'font-weight': 500,
					fill: C.ink
				},
				g5
			)
			el.textContent = l.ch
			return { el, x: l.x, i }
		})
	const r5 = rng(23)
	const dashes = letters.map((_, i) => {
		const el = h('line', { x1: -22, y1: 0, x2: 22, y2: 0, stroke: C.ink, 'stroke-width': 4, 'stroke-linecap': 'round' }, g5)
		const row = i % 2
		return { el, x: lerp(-430, 430, i / (letters.length - 1)) + (r5() - 0.5) * 30, y: row ? 70 : -60, d: r5() * 0.25 }
	})
	const nameEl = h(
		'text',
		{
			y: 92,
			'text-anchor': 'middle',
			'font-size': subline ? 36 : 30,
			'font-weight': subline ? 600 : 400,
			'letter-spacing': subline ? 14 : 10,
			'font-family': "'Averia Gruesa Libre','PingFang SC',sans-serif",
			fill: C.ink
		},
		g5
	)
	nameEl.textContent = subline ?? `— ${name.toUpperCase()} —`
	const ripple = h('ellipse', { cx: 0, cy: 34, rx: 0, ry: 0, fill: 'none', stroke: C.ink, 'stroke-width': 2 }, g5)
	const ripple2 = h('ellipse', { cx: 0, cy: 34, rx: 0, ry: 0, fill: 'none', stroke: C.brand, 'stroke-width': 2 }, g5)
	const dot = h('circle', { r: 0, fill: C.soft }, g5)

	function resize(width: number, height: number) {
		// 短边固定 1000 个单位，横竖屏都能完整看到中心 1000×1000 的区域
		const aspect = width / height
		const W = aspect >= 1 ? 1000 * aspect : 1000
		const H = aspect >= 1 ? 1000 : 1000 / aspect
		svg.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`)
	}

	function render(t: number) {
		// 背景色块慢慢飘，和首页一样
		bubbleList.forEach(b => set(b.el, { cx: b.cx + Math.sin(t * 0.35 + b.i * 1.7) * 60, cy: b.cy + Math.cos(t * 0.3 + b.i) * 40 }))
		show(g0, t < 0)
		if (t < 0) {
			;[g1, g2, g3, g4, g5].forEach(g => show(g, false))
			renderPrologue(t)
			return
		}
		t = warp(t)

		// ---------- 场景 1：卡片一张张浮进来，拼成首页的样子 ----------
		show(g1, t < 2.3)
		if (t < 2.3) {
			const exit = seg(t, 1.75, 2.3, E.inOut)
			cards1.forEach(c => {
				const p = seg(t, c.at, c.at + 0.7, E.out)
				const breathe = Math.sin((t - c.at) * 2.2) * 4 * p
				set(c.g, {
					transform: tf(c.x + c.from[0] * (1 - p), c.y + c.from[1] * (1 - p) + breathe - exit * 40, 0, 0.94 + 0.06 * p),
					opacity: p * (1 - exit)
				})
			})
		}

		// ---------- 场景 2：照片卡片慢慢滑过 ----------
		show(g2, t >= 1.75 && t < 4)
		if (t >= 1.75 && t < 4) {
			const fadeIn = seg(t, 1.75, 2.3, E.out)
			const fadeOut = seg(t, 3.5, 4, E.inOut)
			const x = rowX(t)
			// 「滋滋」那几下：每一下轻轻错一点角度
			const jolt = ZAP.reduce((sum, tk, k) => sum + pulse(t, tk, 0.1) * (k % 2 ? 1 : -1), 0)
			set(row, { transform: tf(x, 0, -4 + jolt * 1.2, 1 + 0.04 * fadeOut), opacity: fadeIn * (1 - fadeOut) })
			rowCards.forEach(c => {
				const bob = Math.sin(t * 1.6 + c.i) * 6
				// 每一下「滋」，正中间那张照片弹一下；3.0 的重拍所有照片一起轻轻弹
				const pop = ZAP.reduce((m, tk, k) => (zapCard[k] === c.i ? Math.max(m, pulse(t, tk, 0.16)) : m), 0)
				const down = 0.4 * pulse(t, 3, 0.22)
				set(c.g, { transform: tf(c.x, c.y + bob - pop * 14, c.i % 2 ? 2 : -2, 1 + 0.05 * pop + 0.02 * down) })
			})
		}

		// ---------- 场景 3 ----------
		show(g3, t >= 4 && t < 6)
		if (t >= 4 && t < 6) {
			orbits.forEach((o, i) => {
				o.el.setAttribute('stroke-dashoffset', String(o.len * (1 - seg(t, 4 + i * 0.08, 4.9 + i * 0.08, E.out))))
				const a = t * 2.2 + i * 1.7
				const x = o.rx * Math.cos(a)
				const y = o.ry * Math.sin(a)
				const rr = (o.rot * Math.PI) / 180
				set(orbitDots[i], { cx: x * Math.cos(rr) - y * Math.sin(rr), cy: x * Math.sin(rr) + y * Math.cos(rr), opacity: seg(t, 4.5, 4.7) })
			})
			const pop = seg(t, 4, 4.45, E.outBack)
			const steps = [4.75, 5, 5.25].reduce((sum, h0) => sum + seg(t, h0, h0 + 0.14, E.out), 0)
			const burst = seg(t, 5.5, 5.95, E.outExpo)
			set(flower, { transform: tf(0, 0, (t - 4) * 18 + steps * 22.5, Math.max(0.0001, pop)) })
			petals.forEach(({ g, mid }) => {
				const kick = 26 * Math.max(...[4.75, 5, 5.25].map(h0 => pulse(t, h0, 0.22))) + burst * 900
				const [dx, dy] = polar(kick, mid)
				g.setAttribute('transform', `translate(${dx} ${dy}) rotate(${burst * 140})`)
			})
			shards.forEach(s => {
				const p = seg(t, 5.25, 5.95, E.outExpo)
				const [x, y] = polar(s.dist * p, s.a)
				set(s.el, { transform: tf(x, y, s.spin * p, p > 0 ? 1 - 0.3 * p : 0.0001), opacity: 1 - seg(t, 5.7, 6) })
			})
			const w = 2600 * seg(t, 5.6, 6, E.in)
			set(wipeInk, { x: -w / 2, y: -w / 2, width: w, height: w, transform: `rotate(${45 * (1 - seg(t, 5.6, 6))})` })
		}

		// ---------- 场景 4 ----------
		show(g4, t >= 6 && t < 8)
		if (t >= 6 && t < 8) {
			const n = layers.length
			const speed = 2.3
			const depth = layers.map(l => ({ l, z: (((l.i + (t - 6) * speed) % n) + n) % n }))
			depth.sort((a, b) => b.z - a.z)
			depth.forEach(({ l, z }) => {
				tunnel.appendChild(l.g)
				const s = 34 * Math.pow(1.45, z)
				const r = s * 0.14
				set(l.body, { x: -s / 2, y: -s / 2, width: s, height: s, rx: r })
				set(l.line, { x: -s / 2 + s * 0.05, y: -s / 2 + s * 0.05, width: s * 0.9, height: s * 0.9, rx: r * 0.8 })
				set(l.g, { transform: `rotate(${z * 11 + (t - 6) * 32})`, opacity: seg(z, 0, 0.8) })
			})
			;[0.75, 1, 1.25].forEach((h0, i) => {
				const p = seg(t, 6 + h0, 6 + h0 + 0.5, E.out)
				set(rings4[i], { r: 30 + p * 420, opacity: p > 0 ? 1 - p : 0 })
			})
			const beat = Math.max(...[0, 0.75, 1, 1.25, 1.5].map(h0 => pulse(t, 6 + h0, 0.2)))
			set(core4, { transform: tf(0, 0, (t - 6) * 120, 1 + beat * 0.5) })
			const w = 2800 * seg(t, 7.55, 8, E.in)
			set(wipeWhite, { x: -w / 2, y: -w / 2, width: w, height: w, rx: w * 0.12 * (1 - seg(t, 7.55, 8)), transform: `rotate(${-45 * (1 - seg(t, 7.55, 8))})` })
		}

		// ---------- 场景 5 ----------
		show(g5, t >= 8)
		if (t >= 8) {
			const collapse = (i: number) => seg(t, 9.45 + Math.abs(i - letters.length / 2) * 0.012, 9.8, E.in)
			dashes.forEach((d, i) => {
				const draw = seg(t, 8 + d.d, 8.25 + d.d, E.out)
				const move = seg(t, 8.3, 8.6, E.inOut)
				const L = letters[i]
				set(d.el, {
					transform: tf(lerp(d.x, L.x, move), lerp(d.y, 0, move), lerp(-35, 90, move), Math.max(0.0001, draw * (1 - move * 0.5))),
					opacity: 1 - seg(t, 8.55, 8.7)
				})
			})
			letters.forEach(L => {
				const p = seg(t, 8.5 + L.i * 0.03, 8.85 + L.i * 0.03, E.out)
				const c = collapse(L.i)
				set(L.el, {
					transform: tf(lerp(L.x, 0, c), (1 - p) * 14, 0, [Math.max(0.0001, 1 - c), Math.max(0.0001, 1 - c)]),
					opacity: p
				})
			})
			set(nameEl, { opacity: seg(t, 9, 9.3) * (1 - seg(t, 9.4, 9.6)), transform: `translate(0 ${lerp(16, 0, seg(t, 9, 9.3, E.out))})` })
			const dp = seg(t, 9.7, 9.95, E.outBack)
			dot.setAttribute('r', String(Math.max(0, dp * 13 + seg(t, 9.95, 10.2, E.in) * 30)))
			const rp = seg(t, 9.8, 10.6, E.out)
			set(ripple, { rx: rp * 140, ry: rp * 26, opacity: rp > 0 ? 1 - rp : 0 })
			const rp2 = seg(t, 9.95, 10.8, E.out)
			set(ripple2, { rx: rp2 * 220, ry: rp2 * 40, opacity: rp2 > 0 ? 1 - rp2 : 0 })
		}
	}

	// 揭幕时圆形遮罩的半径（像素），从屏幕中心的那个点长出来
	function irisRadius(t: number, width: number, height: number) {
		return seg(warp(t), REVEAL[0], REVEAL[1], E.inOut) * Math.hypot(width, height) * 0.55
	}

	return {
		resize,
		render,
		irisRadius
	}
}
