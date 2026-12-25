'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Check, Copy, Send } from 'lucide-react'
import { formatSiteCardText, MY_SITE_INFO } from '../site-info'

interface SiteInfoPanelProps {
	onApply: () => void
}

const SITE_CARD_ROWS = [
	{ label: '名称', value: MY_SITE_INFO.name },
	{ label: '链接', value: MY_SITE_INFO.url },
	{ label: '简介', value: MY_SITE_INFO.description },
	{ label: '头像', value: MY_SITE_INFO.avatar }
] as const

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

export function SiteInfoPanel({ onApply }: SiteInfoPanelProps) {
	const [copied, setCopied] = useState(false)
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	useEffect(() => {
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current)
		}
	}, [])

	const handleCopy = async () => {
		try {
			await copyTextWithFallback(formatSiteCardText())
			setCopied(true)
			toast.success('已复制本站信息')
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
							<h3 className='text-primary text-base font-bold'>本站名片</h3>

							<button
								type='button'
								onClick={handleCopy}
								className='bg-article hover:bg-secondary/15 text-primary inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors'>
								{copied ? <Check className='text-brand size-3.5' /> : <Copy className='size-3.5' />}
								{copied ? '已复制' : '复制本站信息'}
							</button>
						</div>

						<dl className='bg-article/65 mt-4 space-y-2.5 rounded-2xl border p-4 text-sm'>
							{SITE_CARD_ROWS.map(row => (
								<div key={row.label} className='flex items-start gap-3 max-sm:flex-col max-sm:gap-0.5'>
									<dt className='text-secondary w-10 shrink-0 text-xs leading-6'>{row.label}</dt>
									<dd className='text-primary min-w-0 flex-1 text-xs leading-6 break-all'>{row.value}</dd>
								</div>
							))}
						</dl>
					</div>

					<div className='flex flex-col justify-between gap-6 lg:col-span-5 lg:border-l lg:pl-8'>
						<div>
							<h3 className='text-primary text-base font-bold'>互换说明</h3>
							<div className='text-secondary mt-3 space-y-2.5 text-sm leading-relaxed'>
								<p>欢迎个人独立博客和创作者小站互相串门，站点能正常访问、有持续记录就好。</p>
								<p>建议先在贵站加上本站友链，点下面直接提交，不用登录账号，我看到通过后会尽快挂上。</p>
							</div>
						</div>

						<div>
							<button type='button' onClick={onApply} className='brand-btn w-full justify-center py-3 text-sm'>
								<Send className='size-4' />
								申请友链
							</button>
						</div>
					</div>
				</div>
			</div>
		</section>
	)
}
