import { NextResponse } from 'next/server'
import { GITHUB_CONFIG } from '@/consts'
import { parseFriendApplications } from '@/app/friends/apply-utils'

export const dynamic = 'force-dynamic'

export async function GET(): Promise<NextResponse> {
	const token = process.env.FRIENDS_GITHUB_TOKEN?.trim()
	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json',
		'X-GitHub-Api-Version': '2022-11-28',
		'User-Agent': 'rinta-blog-friends'
	}
	if (token) {
		headers.Authorization = `Bearer ${token}`
	}

	const url = `https://api.github.com/repos/${GITHUB_CONFIG.OWNER}/${GITHUB_CONFIG.REPO}/issues?state=open&labels=friend-link&per_page=30&sort=created&direction=desc`

	try {
		const res = await fetch(url, {
			headers,
			cache: 'no-store',
			signal: AbortSignal.timeout(10000)
		})

		if (!res.ok) {
			console.error(`[friends/applications] GitHub API error: ${res.status}`)
			return NextResponse.json({ error: '获取待审核申请失败，请稍后重试', applications: [] }, { status: 502 })
		}

		const raw = await res.json()
		const applications = parseFriendApplications(raw)
		return NextResponse.json({ applications }, { headers: { 'Cache-Control': 'no-store' } })
	} catch (error) {
		console.error('[friends/applications] Request failed:', error)
		return NextResponse.json({ error: '获取待审核申请超时，请稍后重试', applications: [] }, { status: 502 })
	}
}
