import siteContent from '@/config/site-content.json'

const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://rinta.me').replace(/\/$/, '')

export const MY_SITE_INFO = {
	name: siteContent.meta.title || 'Rinta',
	url: SITE_ORIGIN,
	description: siteContent.meta.description || 'Rinta 的个人博客，记录开发、学习和生活里喜欢的小事。',
	avatar: `${SITE_ORIGIN}/images/avatar.png`,
	rss: `${SITE_ORIGIN}/rss.xml`
} as const

export function formatSiteCardText(): string {
	return [`名称：${MY_SITE_INFO.name}`, `链接：${MY_SITE_INFO.url}`, `简介：${MY_SITE_INFO.description}`, `头像：${MY_SITE_INFO.avatar}`].join('\n')
}
