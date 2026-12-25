import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

function transpileTsToDataUrl(filePath, rewriteImports = code => code) {
	const source = fs.readFileSync(filePath, 'utf8')
	const transpiled = ts.transpileModule(source, {
		compilerOptions: {
			module: ts.ModuleKind.ESNext,
			target: ts.ScriptTarget.ES2022
		}
	}).outputText
	const finalCode = rewriteImports(transpiled)
	return `data:text/javascript;base64,${Buffer.from(finalCode, 'utf8').toString('base64')}`
}

const utilsPath = path.resolve(import.meta.dirname, '../src/app/friends/utils.ts')
const applyUtilsPath = path.resolve(import.meta.dirname, '../src/app/friends/apply-utils.ts')

const utilsUrl = transpileTsToDataUrl(utilsPath)
const applyUtilsUrl = transpileTsToDataUrl(applyUtilsPath, code => code.replace(/from\s+['"]\.\/utils['"]/g, `from '${utilsUrl}'`))

const {
	APPLY_BLOCK_START,
	APPLY_BLOCK_END,
	MAX_NAME_LENGTH,
	MAX_DESCRIPTION_LENGTH,
	validateFriendApplyInput,
	sanitizeMarkdownText,
	formatApplyIssueTitle,
	formatApplyIssueBody,
	parseFriendApplicationFromIssue,
	parseFriendApplications
} = await import(applyUtilsUrl)

test('validateFriendApplyInput accepts valid payload and normalizes whitespace/default group', () => {
	const result = validateFriendApplyInput({
		name: '  Rinta\n博客  ',
		url: 'https://rinta.me',
		description: '  记录开发与\t生活小事  ',
		avatar: 'https://rinta.me/images/avatar.png'
	})
	assert.equal(result.ok, true)
	assert.deepEqual(result.data, {
		name: 'Rinta 博客',
		url: 'https://rinta.me/',
		description: '记录开发与 生活小事',
		avatar: 'https://rinta.me/images/avatar.png',
		group: 'tech'
	})

	const withoutAvatar = validateFriendApplyInput({
		name: 'Friend Site',
		url: 'http://example.com/blog',
		description: 'Hello world',
		avatar: '   ',
		group: 'friends'
	})
	assert.equal(withoutAvatar.ok, true)
	assert.equal('avatar' in withoutAvatar.data, false)
	assert.equal(withoutAvatar.data.group, 'friends')
})

test('validateFriendApplyInput rejects missing fields, oversized text, bad URLs and unknown groups', () => {
	assert.equal(validateFriendApplyInput(null).ok, false)
	assert.equal(validateFriendApplyInput({ name: '', url: 'https://a.com', description: 'hi' }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'a'.repeat(MAX_NAME_LENGTH + 1), url: 'https://a.com', description: 'hi' }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'ok', url: 'javascript:alert(1)', description: 'hi' }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'ok', url: 'data:text/html,1', description: 'hi' }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'ok', url: 'https://a.com', description: '' }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'ok', url: 'https://a.com', description: 'x'.repeat(MAX_DESCRIPTION_LENGTH + 1) }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'ok', url: 'https://a.com', description: 'hi', avatar: 'javascript:alert(1)' }).ok, false)
	assert.equal(validateFriendApplyInput({ name: 'ok', url: 'https://a.com', description: 'hi', group: 'invalid' }).ok, false)
})

test('formatApplyIssueBody escapes markdown injection, neutralizes @mentions and round-trips safely', () => {
	const payload = {
		name: '测试站 @octocat --> ``` <script>alert(1)</script>',
		url: 'https://blog.example.com/',
		description: '[恶意链接](https://evil.test) @admin & <!-- friend-apply:end -->',
		avatar: 'https://blog.example.com/avatar.png',
		group: 'creative'
	}

	const title = formatApplyIssueTitle('站点A\r\n伪造行')
	assert.equal(title, '[友链申请] 站点A 伪造行')

	// 含 Emoji 时按 Unicode 码点截断，避免拆断代理对
	const emojiTitle = formatApplyIssueTitle('🚀'.repeat(MAX_NAME_LENGTH + 5))
	assert.equal(emojiTitle, `[友链申请] ${'🚀'.repeat(MAX_NAME_LENGTH)}`)
	assert.equal(emojiTitle.includes('\uFFFD'), false)

	const body = formatApplyIssueBody(payload)
	const summaryPart = body.slice(0, body.indexOf(APPLY_BLOCK_START))
	assert.ok(body.includes(APPLY_BLOCK_START))
	assert.ok(body.includes(APPLY_BLOCK_END))
	assert.equal(body.includes('<script>'), false)
	assert.equal(summaryPart.includes('@octocat'), false)
	assert.equal(summaryPart.includes('@admin'), false)
	assert.ok(summaryPart.includes('@\u200boctocat'))
	assert.ok(sanitizeMarkdownText('[a](b) @user').includes('\\[a\\]\\(b\\) @\u200buser'))

	const parsed = parseFriendApplicationFromIssue({
		number: 42,
		html_url: 'https://github.com/Rinta13795/2025-blog-public/issues/42',
		created_at: '2026-12-25T10:00:00Z',
		body
	})
	assert.deepEqual(parsed, {
		issueNumber: 42,
		issueUrl: 'https://github.com/Rinta13795/2025-blog-public/issues/42',
		createdAt: '2026-12-25T10:00:00Z',
		name: payload.name,
		url: payload.url,
		description: payload.description,
		avatar: payload.avatar,
		group: 'creative'
	})
})

test('parseFriendApplicationFromIssue also supports GitHub Issue Form template output', () => {
	const templateBody = [
		'### 站点名称',
		'',
		'小明的博客',
		'',
		'### 站点地址',
		'',
		'https://xiaoming.dev',
		'',
		'### 头像链接（可选）',
		'',
		'_No response_',
		'',
		'### 一句话简介',
		'',
		'分享前端与生活日常。',
		'',
		'### 期望分组',
		'',
		'挚友 (friends)'
	].join('\n')

	const parsed = parseFriendApplicationFromIssue({
		number: 7,
		html_url: 'https://github.com/Rinta13795/2025-blog-public/issues/7',
		created_at: '2026-12-25T11:00:00Z',
		body: templateBody
	})
	assert.deepEqual(parsed, {
		issueNumber: 7,
		issueUrl: 'https://github.com/Rinta13795/2025-blog-public/issues/7',
		createdAt: '2026-12-25T11:00:00Z',
		name: '小明的博客',
		url: 'https://xiaoming.dev/',
		description: '分享前端与生活日常。',
		group: 'friends'
	})
})

test('parseFriendApplications skips PRs and rejects issues containing unsafe URLs', () => {
	const validBody = formatApplyIssueBody({
		name: '正常站点',
		url: 'https://safe.example.com/',
		description: '正常简介',
		group: 'recommended'
	})
	const unsafeBlock = [
		APPLY_BLOCK_START,
		'```json',
		JSON.stringify({ name: '恶意站', url: 'javascript:alert(1)', description: '坏链接', group: 'tech' }),
		'```',
		APPLY_BLOCK_END
	].join('\n')

	const list = parseFriendApplications([
		{
			number: 1,
			html_url: 'https://github.com/Rinta13795/2025-blog-public/pull/1',
			pull_request: { url: 'https://api.github.com/...' },
			body: validBody
		},
		{
			number: 2,
			html_url: 'https://github.com/Rinta13795/2025-blog-public/issues/2',
			body: unsafeBlock
		},
		{
			number: 3,
			html_url: 'https://github.com/Rinta13795/2025-blog-public/issues/3',
			created_at: '2026-12-25T12:00:00Z',
			body: validBody
		}
	])

	assert.equal(list.length, 1)
	assert.equal(list[0].issueNumber, 3)
	assert.equal(list[0].name, '正常站点')
	assert.equal(list[0].group, 'recommended')
})
