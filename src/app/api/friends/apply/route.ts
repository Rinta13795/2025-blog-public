import { NextResponse } from 'next/server'
import { GITHUB_CONFIG } from '@/consts'
import { formatApplyIssueBody, formatApplyIssueTitle, MAX_APPLY_BODY_BYTES, validateFriendApplyInput } from '@/app/friends/apply-utils'

export const dynamic = 'force-dynamic'

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000 // 10 分钟
const RATE_LIMIT_MAX_REQUESTS = 3
const MAX_RATE_BUCKETS = 1000

const rateBuckets = new Map<string, number[]>()

function getClientIp(request: Request): string {
	const forwarded = request.headers.get('x-forwarded-for')
	if (forwarded) {
		const first = forwarded.split(',')[0]?.trim()
		if (first) return first
	}
	const realIp = request.headers.get('x-real-ip')?.trim()
	if (realIp) return realIp
	return 'unknown'
}

function pruneExpiredBuckets(now: number): void {
	for (const [ip, timestamps] of rateBuckets.entries()) {
		const active = timestamps.filter(ts => now - ts < RATE_LIMIT_WINDOW_MS)
		if (active.length === 0) {
			rateBuckets.delete(ip)
		} else if (active.length !== timestamps.length) {
			rateBuckets.set(ip, active)
		}
	}
}

function checkAndRecordRateLimit(ip: string, now: number): boolean {
	pruneExpiredBuckets(now)
	if (rateBuckets.size >= MAX_RATE_BUCKETS && !rateBuckets.has(ip)) {
		const oldestKey = rateBuckets.keys().next().value
		if (oldestKey) rateBuckets.delete(oldestKey)
	}

	const timestamps = rateBuckets.get(ip) ?? []
	if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
		return false
	}
	rateBuckets.set(ip, [...timestamps, now])
	return true
}

export async function POST(request: Request): Promise<NextResponse> {
	const contentLengthHeader = request.headers.get('content-length')
	if (contentLengthHeader) {
		const declaredBytes = Number(contentLengthHeader)
		if (Number.isFinite(declaredBytes) && declaredBytes > MAX_APPLY_BODY_BYTES) {
			return NextResponse.json({ error: '提交内容过大，请精简后再试' }, { status: 413 })
		}
	}

	let rawText = ''
	try {
		rawText = await request.text()
	} catch {
		return NextResponse.json({ error: '读取请求内容失败' }, { status: 400 })
	}

	if (Buffer.byteLength(rawText, 'utf8') > MAX_APPLY_BODY_BYTES) {
		return NextResponse.json({ error: '提交内容过大，请精简后再试' }, { status: 413 })
	}

	let body: unknown
	try {
		body = JSON.parse(rawText)
	} catch {
		return NextResponse.json({ error: '请求格式不是合法 JSON' }, { status: 400 })
	}

	// 蜜罐字段命中时静默返回成功，防爬虫且不消耗 GitHub API 配额
	if (body && typeof body === 'object' && !Array.isArray(body)) {
		const honeypot = (body as Record<string, unknown>).website
		if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
			return NextResponse.json({ ok: true })
		}
	}

	const validation = validateFriendApplyInput(body)
	if (!validation.ok) {
		return NextResponse.json({ error: validation.error }, { status: 400 })
	}

	const token = process.env.FRIENDS_GITHUB_TOKEN?.trim()
	if (!token) {
		return NextResponse.json({ error: '站长尚未配置申请通道，请稍后再试' }, { status: 503 })
	}

	const clientIp = getClientIp(request)
	if (!checkAndRecordRateLimit(clientIp, Date.now())) {
		return NextResponse.json({ error: '提交太频繁了，请 10 分钟后再试' }, { status: 429 })
	}

	const { data } = validation

	try {
		const res = await fetch(`https://api.github.com/repos/${GITHUB_CONFIG.OWNER}/${GITHUB_CONFIG.REPO}/issues`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: 'application/vnd.github+json',
				'X-GitHub-Api-Version': '2022-11-28',
				'Content-Type': 'application/json',
				'User-Agent': 'rinta-blog-friends'
			},
			body: JSON.stringify({
				title: formatApplyIssueTitle(data.name),
				body: formatApplyIssueBody(data),
				labels: ['friend-link']
			}),
			signal: AbortSignal.timeout(10000)
		})

		if (!res.ok) {
			console.error(`[friends/apply] GitHub API error: ${res.status}`)
			return NextResponse.json({ error: '提交申请失败，请稍后再试' }, { status: 502 })
		}

		const created = (await res.json()) as { number?: number }
		return NextResponse.json({ ok: true, issueNumber: created.number }, { status: 201 })
	} catch (error) {
		console.error('[friends/apply] Request failed:', error)
		return NextResponse.json({ error: '网络连接 GitHub 超时，请稍后再试' }, { status: 502 })
	}
}
