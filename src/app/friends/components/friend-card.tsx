'use client'

import { motion } from 'motion/react'
import { AlertTriangle, ArrowUpRight, Pencil, Rss, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSize } from '@/hooks/use-size'
import type { FriendItem } from '../types'
import { extractDisplayHost, toSafeHttpUrl } from '../utils'
import { FriendAvatar } from './friend-avatar'

interface FriendCardProps {
	friend: FriendItem
	index: number
	isEditMode: boolean
	onEdit?: () => void
	onDelete?: () => void
}

const ease = [0.22, 1, 0.36, 1] as const

export function FriendCard({ friend, index, isEditMode, onEdit, onDelete }: FriendCardProps) {
	const { maxSM } = useSize()
	const safeUrl = toSafeHttpUrl(friend.url)
	const safeRss = toSafeHttpUrl(friend.rss)
	const isUnreachable = friend.status === 'unreachable'
	const displayHost = extractDisplayHost(friend.url)

	const cardClassName = cn(
		'card group relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] p-5 transition-all duration-300',
		isUnreachable && 'opacity-65',
		!isEditMode && safeUrl && 'hover:bg-article/80 focus-visible:ring-brand hover:-translate-y-1 focus-visible:ring-2 focus-visible:outline-none'
	)

	const content = (
		<>
			<div className='flex items-start gap-3.5'>
				<FriendAvatar src={friend.avatar} name={friend.name} size={56} className='h-14 w-14 shrink-0' />

				<div className='min-w-0 flex-1'>
					<div className='flex items-center gap-1.5'>
						<h3
							className={cn('text-primary min-w-0 flex-1 truncate text-base font-bold transition-colors', !isEditMode && safeUrl && 'group-hover:text-brand')}>
							{friend.name}
						</h3>

						{!isEditMode && safeUrl && (
							<ArrowUpRight className='text-secondary group-hover:text-brand size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5' />
						)}
					</div>

					<p className='text-secondary mt-1 min-w-0 truncate text-xs'>{displayHost}</p>

					<div className='mt-2 flex flex-wrap items-center gap-1.5'>
						{isUnreachable && (
							<span className='bg-secondary/15 text-secondary inline-flex items-center rounded-full border px-2 py-0.5 text-[11px]'>暂时失联</span>
						)}
						{!safeUrl && (
							<span className='bg-secondary/15 text-primary inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]'>
								<AlertTriangle className='size-3' />
								链接格式异常
							</span>
						)}
						{safeRss && (
							<span className='bg-brand/10 text-brand inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]'>
								<Rss className='size-3' />
								RSS
							</span>
						)}
					</div>
				</div>
			</div>

			<p title={friend.description} className='text-secondary mt-4 line-clamp-2 min-h-[2.6rem] text-sm leading-relaxed'>
				{friend.description}
			</p>

			{isEditMode && (
				<div className='mt-4 flex items-center justify-end gap-2 border-t pt-3'>
					<button
						type='button'
						onClick={onEdit}
						className='bg-article hover:bg-secondary/15 text-primary inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors'>
						<Pencil className='size-3.5' />
						编辑
					</button>
					<button
						type='button'
						onClick={onDelete}
						className='bg-secondary/10 hover:bg-secondary/20 text-secondary hover:text-primary inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors'>
						<Trash2 className='size-3.5' />
						删除
					</button>
				</div>
			)}
		</>
	)

	const motionProps = {
		initial: { opacity: 0, y: 16 },
		...(maxSM ? { animate: { opacity: 1, y: 0 } } : { whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0.15 } }),
		transition: { duration: 0.45, delay: Math.min(index * 0.05, 0.25), ease }
	}

	if (!isEditMode && safeUrl) {
		return (
			<motion.div {...motionProps} className='h-full'>
				<a href={safeUrl} target='_blank' rel='noopener noreferrer' aria-label={`访问 ${friend.name}（新窗口打开）`} className={cardClassName}>
					{content}
				</a>
			</motion.div>
		)
	}

	return (
		<motion.div {...motionProps} className='h-full'>
			<div className={cardClassName}>{content}</div>
		</motion.div>
	)
}
