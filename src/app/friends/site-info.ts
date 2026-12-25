import siteContent from '@/config/site-content.json'
import { GITHUB_CONFIG } from '@/consts'

const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://rinta.me').replace(/\/$/, '')

export const MY_SITE_INFO = {
	name: siteContent.meta.title || 'Rinta',
	url: SITE_ORIGIN,
	description: siteContent.meta.description || 'Rinta 的个人博客，记录开发、学习和生活里喜欢的小事。',
	avatar: `${SITE_ORIGIN}/images/avatar.png`,
	rss: `${SITE_ORIGIN}/rss.xml`
} as const

export const FRIEND_ISSUE_URL = `https://github.com/${GITHUB_CONFIG.OWNER}/${GITHUB_CONFIG.REPO}/issues/new?template=friend-link.yml`
export const FRIEND_PR_URL = `https://github.com/${GITHUB_CONFIG.OWNER}/${GITHUB_CONFIG.REPO}/edit/${GITHUB_CONFIG.BRANCH}/src/app/friends/list.json`

export type SiteInfoFormat = 'text' | 'json' | 'yaml'

export function formatSiteInfo(format: SiteInfoFormat): string {
	if (format === 'json') {
		return JSON.stringify(
			{
				name: MY_SITE_INFO.name,
				url: MY_SITE_INFO.url,
				avatar: MY_SITE_INFO.avatar,
				description: MY_SITE_INFO.description,
				rss: MY_SITE_INFO.rss
			},
			null,
			2
		)
	}

	if (format === 'yaml') {
		const escapeYaml = (value: string) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
		return [
			`name: "${escapeYaml(MY_SITE_INFO.name)}"`,
			`url: "${escapeYaml(MY_SITE_INFO.url)}"`,
			`avatar: "${escapeYaml(MY_SITE_INFO.avatar)}"`,
			`description: "${escapeYaml(MY_SITE_INFO.description)}"`,
			`rss: "${escapeYaml(MY_SITE_INFO.rss)}"`
		].join('\n')
	}

	return [
		`名称：${MY_SITE_INFO.name}`,
		`地址：${MY_SITE_INFO.url}`,
		`头像：${MY_SITE_INFO.avatar}`,
		`简介：${MY_SITE_INFO.description}`,
		`RSS：${MY_SITE_INFO.rss}`
	].join('\n')
}
