import type { FriendApplication, FriendGroupKey } from './types'
import { toSafeHttpUrl } from './utils'

export const MAX_NAME_LENGTH = 50
export const MAX_DESCRIPTION_LENGTH = 120
export const MAX_URL_LENGTH = 300
export const MAX_APPLY_BODY_BYTES = 4096

export const APPLY_BLOCK_START = '<!-- friend-apply:start -->'
export const APPLY_BLOCK_END = '<!-- friend-apply:end -->'

const VALID_GROUPS: readonly FriendGroupKey[] = ['friends', 'tech', 'creative', 'recommended']

export interface FriendApplyPayload {
	name: string
	url: string
	description: string
	avatar?: string
	group: FriendGroupKey
}

export type FriendApplyValidationResult = { ok: true; data: FriendApplyPayload } | { ok: false; error: string }

export interface GitHubIssueLike {
	number?: unknown
	html_url?: unknown
	body?: unknown
	created_at?: unknown
	pull_request?: unknown
}

function normalizeSingleLine(input: string): string {
	return input
		.replace(/[\r\n\t]+/g, ' ')
		.replace(/\s{2,}/g, ' ')
		.trim()
}

export function isValidFriendGroup(value: unknown): value is FriendGroupKey {
	return typeof value === 'string' && VALID_GROUPS.includes(value as FriendGroupKey)
}

export function validateFriendApplyInput(raw: unknown): FriendApplyValidationResult {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return { ok: false, error: '请求格式不正确' }
	}

	const input = raw as Record<string, unknown>

	const name = typeof input.name === 'string' ? normalizeSingleLine(input.name) : ''
	if (!name) {
		return { ok: false, error: '请填写站点名称' }
	}
	if (Array.from(name).length > MAX_NAME_LENGTH) {
		return { ok: false, error: `站点名称不能超过 ${MAX_NAME_LENGTH} 个字` }
	}

	const rawUrl = typeof input.url === 'string' ? input.url.trim() : ''
	if (!rawUrl) {
		return { ok: false, error: '请填写站点地址' }
	}
	if (rawUrl.length > MAX_URL_LENGTH) {
		return { ok: false, error: '站点地址过长' }
	}
	const safeUrl = toSafeHttpUrl(rawUrl)
	if (!safeUrl) {
		return { ok: false, error: '站点地址必须以 https:// 或 http:// 开头' }
	}

	const description = typeof input.description === 'string' ? normalizeSingleLine(input.description) : ''
	if (!description) {
		return { ok: false, error: '请填写一句话简介' }
	}
	if (Array.from(description).length > MAX_DESCRIPTION_LENGTH) {
		return { ok: false, error: `一句话简介不能超过 ${MAX_DESCRIPTION_LENGTH} 个字` }
	}

	let safeAvatar: string | undefined
	if (typeof input.avatar === 'string' && input.avatar.trim()) {
		const rawAvatar = input.avatar.trim()
		if (rawAvatar.length > MAX_URL_LENGTH) {
			return { ok: false, error: '头像链接过长' }
		}
		const parsedAvatar = toSafeHttpUrl(rawAvatar)
		if (!parsedAvatar) {
			return { ok: false, error: '头像链接必须以 https:// 或 http:// 开头' }
		}
		safeAvatar = parsedAvatar
	}

	let group: FriendGroupKey = 'tech'
	if (input.group !== undefined && input.group !== null && input.group !== '') {
		if (!isValidFriendGroup(input.group)) {
			return { ok: false, error: '期望分组不合法' }
		}
		group = input.group
	}

	return {
		ok: true,
		data: {
			name,
			url: safeUrl,
			description,
			group,
			...(safeAvatar ? { avatar: safeAvatar } : {})
		}
	}
}

export function sanitizeMarkdownText(input: string): string {
	return normalizeSingleLine(input)
		.replace(/[\u0000-\u001f\u007f]/g, '')
		.replace(/\\/g, '\\\\')
		.replace(/([`*_{}[\]()#+\-.!|<>~])/g, '\\$1')
		.replace(/@/g, '@\u200b')
}

export function formatApplyIssueTitle(name: string): string {
	const truncated = Array.from(normalizeSingleLine(name)).slice(0, MAX_NAME_LENGTH).join('')
	return `[友链申请] ${truncated}`
}

export function formatApplyIssueBody(data: FriendApplyPayload): string {
	// 转义 < 和 > 防止内容提前闭合 HTML 注释标记或注入标签，且保持严格合法 JSON
	const safeJson = JSON.stringify(data, null, 2).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
	const lines = [
		'通过站内友链申请表单提交：',
		'',
		`- **站点名称**：${sanitizeMarkdownText(data.name)}`,
		`- **站点地址**：${sanitizeMarkdownText(data.url)}`,
		`- **一句话简介**：${sanitizeMarkdownText(data.description)}`,
		`- **头像链接**：${data.avatar ? sanitizeMarkdownText(data.avatar) : '（未填写，使用首字头像）'}`,
		`- **期望分组**：\`${data.group}\``,
		'',
		APPLY_BLOCK_START,
		'```json',
		safeJson,
		'```',
		APPLY_BLOCK_END
	]
	return lines.join('\n')
}

function parseStructuredBlock(body: string): FriendApplyPayload | null {
	const startIdx = body.indexOf(APPLY_BLOCK_START)
	if (startIdx < 0) return null
	const endIdx = body.indexOf(APPLY_BLOCK_END, startIdx + APPLY_BLOCK_START.length)
	if (endIdx < 0) return null

	const rawBlock = body.slice(startIdx + APPLY_BLOCK_START.length, endIdx).trim()
	const jsonText = rawBlock
		.replace(/^```(?:json)?\s*/i, '')
		.replace(/\s*```$/, '')
		.trim()
	if (!jsonText) return null

	try {
		const parsed = JSON.parse(jsonText)
		const validated = validateFriendApplyInput(parsed)
		return validated.ok ? validated.data : null
	} catch {
		return null
	}
}

function parseIssueTemplateForm(body: string): FriendApplyPayload | null {
	const sections = new Map<string, string>()
	const headingRe = /^###\s+(.+)$/gm
	const matches: { heading: string; start: number; contentStart: number }[] = []

	let match = headingRe.exec(body)
	while (match !== null) {
		matches.push({
			heading: match[1].trim(),
			start: match.index,
			contentStart: match.index + match[0].length
		})
		match = headingRe.exec(body)
	}

	if (matches.length === 0) return null

	for (let i = 0; i < matches.length; i++) {
		const current = matches[i]
		const nextStart = i + 1 < matches.length ? matches[i + 1].start : body.length
		const value = body.slice(current.contentStart, nextStart).trim()
		if (value && value !== '_No response_') {
			sections.set(current.heading, value)
		}
	}

	const name = sections.get('站点名称')
	const url = sections.get('站点地址')
	const description = sections.get('一句话简介')
	if (!name || !url || !description) return null

	const avatar = sections.get('头像链接（可选）') ?? sections.get('头像链接')
	const rawGroup = sections.get('期望分组') ?? ''
	const groupMatch = rawGroup.match(/\(([a-z]+)\)/i)
	const extractedGroup = groupMatch ? groupMatch[1].toLowerCase() : rawGroup.trim().toLowerCase()
	const group: FriendGroupKey = isValidFriendGroup(extractedGroup) ? extractedGroup : 'tech'

	const validated = validateFriendApplyInput({
		name,
		url,
		description,
		avatar,
		group
	})
	return validated.ok ? validated.data : null
}

export function parseFriendApplicationFromIssue(issue: GitHubIssueLike): FriendApplication | null {
	if (!issue || typeof issue !== 'object') return null
	if (issue.pull_request) return null

	const issueNumber = typeof issue.number === 'number' && Number.isInteger(issue.number) && issue.number > 0 ? issue.number : null
	const issueUrl = typeof issue.html_url === 'string' ? toSafeHttpUrl(issue.html_url) : null
	const body = typeof issue.body === 'string' ? issue.body : ''
	if (!issueNumber || !issueUrl || !body) return null

	const payload = parseStructuredBlock(body) ?? parseIssueTemplateForm(body)
	if (!payload) return null

	const createdAt = typeof issue.created_at === 'string' ? issue.created_at : ''

	return {
		issueNumber,
		issueUrl,
		createdAt,
		name: payload.name,
		url: payload.url,
		description: payload.description,
		group: payload.group,
		...(payload.avatar ? { avatar: payload.avatar } : {})
	}
}

export function parseFriendApplications(issues: unknown): FriendApplication[] {
	if (!Array.isArray(issues)) return []
	const result: FriendApplication[] = []
	for (const item of issues) {
		const parsed = parseFriendApplicationFromIssue(item as GitHubIssueLike)
		if (parsed) result.push(parsed)
	}
	return result
}
