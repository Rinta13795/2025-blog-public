export const LOCAL_FRIEND_AVATAR_RE = /^\/images\/friends\/[a-f0-9]{16}\.(png|jpe?g|webp|avif|gif)$/i
export const ALLOWED_AVATAR_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif'] as const
export const ALLOWED_AVATAR_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif'] as const
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024 // 2MB

export function toSafeHttpUrl(raw?: string): string | null {
	if (!raw) return null
	const trimmed = raw.trim()
	if (!trimmed) return null
	try {
		const parsed = new URL(trimmed)
		if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
			return parsed.href
		}
		return null
	} catch {
		return null
	}
}

export function isLocalFriendAvatar(raw?: string): boolean {
	if (!raw) return false
	return LOCAL_FRIEND_AVATAR_RE.test(raw.trim())
}

export function toSafeAvatarSrc(raw?: string): string | null {
	if (!raw) return null
	const trimmed = raw.trim()
	if (!trimmed) return null
	if (trimmed.startsWith('blob:') || LOCAL_FRIEND_AVATAR_RE.test(trimmed)) return trimmed
	return toSafeHttpUrl(trimmed)
}

export function getBitmapAvatarExt(filename: string): string | null {
	const lower = filename.trim().toLowerCase()
	if (!lower) return null
	return ALLOWED_AVATAR_EXTS.find(ext => lower.endsWith(ext)) ?? null
}

export type AvatarFileValidationResult = { ok: true; ext: string } | { ok: false; error: string }

export function validateAvatarFile(file: { name: string; type?: string; size: number }): AvatarFileValidationResult {
	const mime = (file.type || '').trim().toLowerCase()
	if (mime === 'image/svg+xml') {
		return { ok: false, error: '出于安全考虑，不支持上传 SVG 格式头像' }
	}

	const ext = getBitmapAvatarExt(file.name)
	if (!ext) {
		return { ok: false, error: '仅支持 PNG、JPG、WebP、AVIF、GIF 位图格式' }
	}

	if (mime && !ALLOWED_AVATAR_MIME_TYPES.includes(mime as (typeof ALLOWED_AVATAR_MIME_TYPES)[number])) {
		return { ok: false, error: '图片格式不受支持，请上传常见位图文件' }
	}

	if (!Number.isFinite(file.size) || file.size <= 0) {
		return { ok: false, error: '文件内容为空，请重新选择' }
	}

	if (file.size > MAX_AVATAR_BYTES) {
		return { ok: false, error: '头像文件不能超过 2MB' }
	}

	return { ok: true, ext }
}

// 兼容非 HTTPS 局域网手机调试（此时 crypto.randomUUID 不可用）
export function generateFriendId(): string {
	if (typeof globalThis.crypto?.randomUUID === 'function') {
		return globalThis.crypto.randomUUID().slice(0, 8)
	}
	return `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 6)}`
}

export function extractDisplayHost(rawUrl: string): string {
	const safe = toSafeHttpUrl(rawUrl)
	if (!safe) return rawUrl.trim()
	try {
		const parsed = new URL(safe)
		const pathname = parsed.pathname.replace(/\/+$/, '')
		return pathname && pathname !== '/' ? `${parsed.host}${pathname}` : parsed.host
	} catch {
		return rawUrl.trim()
	}
}

export function getAvatarInitial(name: string): string {
	const trimmed = name.trim()
	if (!trimmed) return '?'
	return Array.from(trimmed)[0].toUpperCase()
}
