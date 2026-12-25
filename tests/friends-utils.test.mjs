import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const utilsPath = path.resolve(import.meta.dirname, '../src/app/friends/utils.ts')
const source = fs.readFileSync(utilsPath, 'utf8')
const transpiled = ts.transpileModule(source, {
	compilerOptions: {
		module: ts.ModuleKind.ESNext,
		target: ts.ScriptTarget.ES2022
	}
}).outputText

const utils = await import(`data:text/javascript;base64,${Buffer.from(transpiled, 'utf8').toString('base64')}`)

const {
	LOCAL_FRIEND_AVATAR_RE,
	MAX_AVATAR_BYTES,
	toSafeHttpUrl,
	isLocalFriendAvatar,
	toSafeAvatarSrc,
	getBitmapAvatarExt,
	validateAvatarFile,
	generateFriendId,
	extractDisplayHost,
	getAvatarInitial
} = utils

test('toSafeHttpUrl allows valid http and https URLs and rejects unsafe schemes', () => {
	assert.equal(toSafeHttpUrl('https://rinta.me'), 'https://rinta.me/')
	assert.equal(toSafeHttpUrl('  http://example.com/blog?a=1#top  '), 'http://example.com/blog?a=1#top')
	assert.equal(toSafeHttpUrl('HTTPS://Example.COM/path'), 'https://example.com/path')

	assert.equal(toSafeHttpUrl('javascript:alert(1)'), null)
	assert.equal(toSafeHttpUrl('JAVASCRIPT:alert(1)'), null)
	assert.equal(toSafeHttpUrl('data:text/html,<script>alert(1)</script>'), null)
	assert.equal(toSafeHttpUrl('vbscript:msgbox(1)'), null)
	assert.equal(toSafeHttpUrl('file:///etc/passwd'), null)
	assert.equal(toSafeHttpUrl('/relative/path'), null)
	assert.equal(toSafeHttpUrl('example.com'), null)
	assert.equal(toSafeHttpUrl('   '), null)
	assert.equal(toSafeHttpUrl(undefined), null)
})

test('toSafeAvatarSrc accepts http(s), blob and strict local bitmap avatar paths only', () => {
	assert.equal(toSafeAvatarSrc('https://rinta.me/images/avatar.png'), 'https://rinta.me/images/avatar.png')
	assert.equal(toSafeAvatarSrc('blob:https://rinta.me/1234-5678'), 'blob:https://rinta.me/1234-5678')
	assert.equal(toSafeAvatarSrc('/images/friends/0123456789abcdef.webp'), '/images/friends/0123456789abcdef.webp')
	assert.equal(toSafeAvatarSrc('/images/friends/abcdef0123456789.JPEG'), '/images/friends/abcdef0123456789.JPEG')

	// 防 SVG 同源 XSS 与路径穿越
	assert.equal(toSafeAvatarSrc('/images/friends/0123456789abcdef.svg'), null)
	assert.equal(toSafeAvatarSrc('/images/friends/../avatar.png'), null)
	assert.equal(toSafeAvatarSrc('/images/friends/../../etc/passwd'), null)
	assert.equal(toSafeAvatarSrc('/images/friends/short.png'), null)
	assert.equal(toSafeAvatarSrc('/images/friends/zzzzzzzzzzzzzzzz.png'), null)
	assert.equal(toSafeAvatarSrc('/images/avatar.png'), null)
	assert.equal(toSafeAvatarSrc('data:image/svg+xml,<svg onload=alert(1)>'), null)
	assert.equal(toSafeAvatarSrc('javascript:alert(1)'), null)
	assert.equal(toSafeAvatarSrc(''), null)
})

test('isLocalFriendAvatar matches LOCAL_FRIEND_AVATAR_RE strictly', () => {
	assert.equal(LOCAL_FRIEND_AVATAR_RE.test('/images/friends/a1b2c3d4e5f60789.png'), true)
	assert.equal(isLocalFriendAvatar('/images/friends/a1b2c3d4e5f60789.avif'), true)
	assert.equal(isLocalFriendAvatar('/images/friends/a1b2c3d4e5f60789.svg'), false)
	assert.equal(isLocalFriendAvatar('https://rinta.me/images/friends/a1b2c3d4e5f60789.png'), false)
})

test('getBitmapAvatarExt accepts bitmap extensions only and rejects svg/unknown', () => {
	assert.equal(getBitmapAvatarExt('avatar.png'), '.png')
	assert.equal(getBitmapAvatarExt('PHOTO.JPG'), '.jpg')
	assert.equal(getBitmapAvatarExt('photo.JPEG'), '.jpeg')
	assert.equal(getBitmapAvatarExt('pic.webp'), '.webp')
	assert.equal(getBitmapAvatarExt('pic.avif'), '.avif')
	assert.equal(getBitmapAvatarExt('anim.gif'), '.gif')

	assert.equal(getBitmapAvatarExt('vector.svg'), null)
	assert.equal(getBitmapAvatarExt('avatar.png.svg'), null)
	assert.equal(getBitmapAvatarExt('payload.html'), null)
	assert.equal(getBitmapAvatarExt('noext'), null)
	assert.equal(getBitmapAvatarExt(''), null)
})

test('validateAvatarFile enforces bitmap whitelist, blocks svg mime and caps size at 2MB', () => {
	assert.deepEqual(validateAvatarFile({ name: 'ok.webp', type: 'image/webp', size: 1024 }), { ok: true, ext: '.webp' })
	assert.deepEqual(validateAvatarFile({ name: 'boundary.png', type: 'image/png', size: MAX_AVATAR_BYTES }), { ok: true, ext: '.png' })

	const svgExt = validateAvatarFile({ name: 'evil.svg', type: 'image/svg+xml', size: 512 })
	assert.equal(svgExt.ok, false)

	const spoofedMime = validateAvatarFile({ name: 'evil.png', type: 'image/svg+xml', size: 512 })
	assert.equal(spoofedMime.ok, false)

	const badMime = validateAvatarFile({ name: 'fake.png', type: 'text/html', size: 512 })
	assert.equal(badMime.ok, false)

	const oversized = validateAvatarFile({ name: 'big.jpg', type: 'image/jpeg', size: MAX_AVATAR_BYTES + 1 })
	assert.equal(oversized.ok, false)

	const empty = validateAvatarFile({ name: 'empty.png', type: 'image/png', size: 0 })
	assert.equal(empty.ok, false)
})

test('generateFriendId returns non-empty unique ids', () => {
	const ids = new Set(Array.from({ length: 20 }, () => generateFriendId()))
	assert.equal(ids.size, 20)
	for (const id of ids) {
		assert.ok(typeof id === 'string' && id.length >= 6)
	}
})

test('extractDisplayHost and getAvatarInitial handle normal and edge inputs', () => {
	assert.equal(extractDisplayHost('https://rinta.me/'), 'rinta.me')
	assert.equal(extractDisplayHost('https://example.com/blog/'), 'example.com/blog')
	assert.equal(extractDisplayHost('javascript:alert(1)'), 'javascript:alert(1)')

	assert.equal(getAvatarInitial('rinta'), 'R')
	assert.equal(getAvatarInitial('小站'), '小')
	assert.equal(getAvatarInitial('  '), '?')
})
