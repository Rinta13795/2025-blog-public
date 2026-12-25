export type FriendGroupKey = 'friends' | 'tech' | 'creative' | 'recommended'
export type FriendStatus = 'active' | 'unreachable'

export interface FriendItem {
	id: string
	name: string
	url: string
	avatar?: string
	description: string
	group: FriendGroupKey
	rss?: string
	status?: FriendStatus
	addedAt?: string
}

export interface FriendGroupMeta {
	key: FriendGroupKey
	label: string
	description: string
}

export interface PendingFriendAvatar {
	file: File
	previewUrl: string
	hash?: string
}

export type AvatarSelection = { type: 'file'; file: File; previewUrl: string; hash?: string } | { type: 'url'; url: string } | { type: 'clear' }

export interface FriendApplication {
	issueNumber: number
	issueUrl: string
	createdAt: string
	name: string
	url: string
	avatar?: string
	description: string
	group: FriendGroupKey
}

export interface IssueResolution {
	issueNumber: number
	action: 'approved' | 'ignored'
	friendId?: string
}

export const FRIEND_GROUPS: FriendGroupMeta[] = [
	{ key: 'friends', label: '挚友', description: '现实或线上常联系的朋友' },
	{ key: 'tech', label: '技术同行', description: '一起写代码、折腾技术的独立博客' },
	{ key: 'creative', label: '生活与设计', description: '记录日常、影像与设计灵感的小站' },
	{ key: 'recommended', label: '常逛站点', description: '长期订阅与推荐阅读的站点' }
]
