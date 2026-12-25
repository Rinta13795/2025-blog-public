'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { Check, Copy, ExternalLink, GitPullRequest } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatSiteInfo, FRIEND_ISSUE_URL, FRIEND_PR_URL, MY_SITE_INFO, type SiteInfoFormat } from '../site-info'

const FORMAT_TABS: { key: SiteInfoFormat; label: string }[] = [
	{ key: 'text', label: '纯文本' },
	{ key: 'json', label: 'JSON' },
	{ key: 'yaml', label: 'YAML' }
]

const EXCHANGE_NOTES = [
	'欢迎个人独立博客与创作者站点互相串门，站点可稳定访问、以原创或生活记录为主即可。',
	'提交申请前，建议先在贵站添加本站友链，方便双方双向联通。',
	'若后续更换域名、头像或简介，可随时通过 Issue 或 PR 留言更新。'
]

async function copyTextWithFallback(text: string): Promise<void> {
	if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text)
			return
		} catch {
			// 受限环境下剪贴板 API 抛错时自动回落到 execCommand 兜底
		}
	}

	const textarea = document.createElement('textarea')
	textarea.value = text
	textarea.setAttribute('readonly', '')
	textarea.style.position = 'fixed'
	textarea.style.opacity = '0'
	document.body.appendChild(textarea)
	textarea.select()
	const copied = document.execCommand('copy')
	document.body.removeChild(textarea)
	if (!copied) {
		throw new Error('复制失败')
	}
}

export function SiteInfoPanel() {
	const [format, setFormat] = useState<SiteInfoFormat>('text')
	const [copied, setCopied] = useState(false)
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(() => {
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current)
		}
	}, [])

	const formattedText = formatSiteInfo(format)

	const handleCopy = async () => {
		try {
			await copyTextWithFallback(formattedText)
			setCopied(true)
			toast.success('已复制本站友链信息')
			if (timerRef.current) clearTimeout(timerRef.current)
			timerRef.current = setTimeout(() => setCopied(false), 1800)
		} catch (error) {
			console.error('Failed to copy site info:', error)
			toast.error('复制失败，请手动选中文本复制')
		}
	}

	return (
		<section className='mt-20 max-sm:mt-14'>
			<div className='mb-6 flex items-baseline gap-3 max-sm:mb-4'>
				<h2 className='text-primary text-xl font-bold'>交换友链</h2>
				<span className='text-secondary text-xs'>Exchange &amp; Apply</span>
				<span className='from-border h-px flex-1 self-center bg-gradient-to-r to-transparent' />
			</div>

			<div className='card relative rounded-[32px] p-7 max-sm:p-5'>
				<div className='grid grid-cols-1 gap-8 lg:grid-cols-12'>
					<div className='min-w-0 lg:col-span-7'>
						<div className='flex flex-wrap items-center justify-between gap-3'>
							<div>
								<h3 className='text-primary text-base font-bold'>本站信息 · {MY_SITE_INFO.name}</h3>
								<p className='text-secondary mt-0.5 text-xs'>支持切换格式，一键复制到贵站配置</p>
							</div>

							<div className='flex flex-wrap items-center gap-2'>
								<div className='bg-card relative flex rounded-full border p-1 backdrop-blur-sm'>
									{FORMAT_TABS.map(tab => (
										<button
											key={tab.key}
											type='button'
											onClick={() => setFormat(tab.key)}
											className={cn(
												'relative rounded-full px-3 py-1 text-xs transition-colors',
												format === tab.key ? 'text-primary font-medium' : 'text-secondary hover:text-primary'
											)}>
											{format === tab.key && (
												<motion.span
													layoutId='site-info-format'
													className='bg-article absolute inset-0 rounded-full shadow-sm'
													transition={{ type: 'spring', stiffness: 420, damping: 32 }}
												/>
											)}
											<span className='relative'>{tab.label}</span>
										</button>
									))}
								</div>

								<button
									type='button'
									onClick={handleCopy}
									className='bg-article hover:bg-secondary/15 text-primary inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors'>
									{copied ? <Check className='text-brand size-3.5' /> : <Copy className='size-3.5' />}
									{copied ? '已复制' : '一键复制'}
								</button>
							</div>
						</div>

						<pre className='bg-article/65 text-primary mt-4 overflow-x-auto rounded-2xl border p-4 font-mono text-xs leading-6 break-all whitespace-pre-wrap'>
							{formattedText}
						</pre>
					</div>

					<div className='flex flex-col justify-between gap-6 lg:col-span-5 lg:border-l lg:pl-8'>
						<div>
							<h3 className='text-primary text-base font-bold'>申请说明</h3>
							<ul className='text-secondary mt-3 space-y-2.5 text-sm leading-relaxed'>
								{EXCHANGE_NOTES.map((note, idx) => (
									<li key={idx} className='flex items-start gap-2.5'>
										<span className='bg-brand/15 text-brand mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium'>
											{idx + 1}
										</span>
										<span>{note}</span>
									</li>
								))}
							</ul>
						</div>

						<div className='flex flex-col gap-2.5 sm:flex-row lg:flex-col'>
							<a href={FRIEND_ISSUE_URL} target='_blank' rel='noopener noreferrer' className='brand-btn justify-center py-2.5 text-center'>
								<ExternalLink className='size-4' />
								通过 GitHub Issue 申请
							</a>
							<a
								href={FRIEND_PR_URL}
								target='_blank'
								rel='noopener noreferrer'
								className='bg-article hover:bg-secondary/15 text-primary inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors'>
								<GitPullRequest className='size-4' />
								直接编辑 list.json 提 PR
							</a>
						</div>
					</div>
				</div>
			</div>
		</section>
	)
}
