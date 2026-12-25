'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Loader2, Send } from 'lucide-react'
import { DialogModal } from '@/components/dialog-modal'
import { Select } from '@/components/select'
import { FRIEND_GROUPS, type FriendGroupKey } from '../types'
import { MAX_DESCRIPTION_LENGTH, MAX_NAME_LENGTH, validateFriendApplyInput } from '../apply-utils'

interface ApplyDialogProps {
	onClose: () => void
}

type SubmitApplyResult = { ok: true } | { ok: false; error: string }

const inputClass =
	'bg-article text-primary placeholder:text-secondary/70 focus:ring-brand/30 w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors focus:ring-2'

async function submitFriendApplication(payload: {
	name: string
	url: string
	description: string
	avatar: string
	group: FriendGroupKey
	website: string
}): Promise<SubmitApplyResult> {
	try {
		const res = await fetch('/api/friends/apply', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		})
		const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
		if (!res.ok) {
			return { ok: false, error: data.error || '提交失败，请稍后再试' }
		}
		return { ok: true }
	} catch {
		return { ok: false, error: '网络请求失败，请检查网络后重试' }
	}
}

export default function ApplyDialog({ onClose }: ApplyDialogProps) {
	const [name, setName] = useState('')
	const [url, setUrl] = useState('')
	const [description, setDescription] = useState('')
	const [avatar, setAvatar] = useState('')
	const [group, setGroup] = useState<FriendGroupKey>('tech')
	const [honeypot, setHoneypot] = useState('')
	const [submitting, setSubmitting] = useState(false)

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault()
		if (submitting) return

		const validation = validateFriendApplyInput({ name, url, description, avatar, group })
		if (!validation.ok) {
			toast.error(validation.error)
			return
		}

		setSubmitting(true)
		const result = await submitFriendApplication({
			name: validation.data.name,
			url: validation.data.url,
			description: validation.data.description,
			avatar: validation.data.avatar ?? '',
			group: validation.data.group,
			website: honeypot
		})
		setSubmitting(false)

		if (!result.ok) {
			toast.error(result.error)
			return
		}

		toast.success('申请已提交！审核通过后会展示在友链页')
		onClose()
	}

	return (
		<DialogModal
			open
			onClose={onClose}
			closeOnEsc={!submitting}
			disableCloseOnOverlay={submitting}
			className='card max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px]'>
			<h2 className='text-primary text-xl font-bold'>申请友情链接</h2>
			<p className='text-secondary mt-1 mb-5 text-xs leading-relaxed'>无需登录账号，以下信息将公开展示在友链页，请勿填写私人联系方式。</p>

			<form onSubmit={handleSubmit} className='space-y-4'>
				{/* 隐藏蜜罐字段，拦截自动填表爬虫 */}
				<div aria-hidden='true' className='pointer-events-none fixed -left-[9999px] h-0 w-0 overflow-hidden opacity-0'>
					<label htmlFor='friend-apply-website'>Website</label>
					<input
						id='friend-apply-website'
						name='website'
						type='text'
						tabIndex={-1}
						autoComplete='off'
						aria-hidden='true'
						value={honeypot}
						onChange={e => setHoneypot(e.target.value)}
					/>
				</div>

				<div>
					<div className='mb-1.5 flex items-center justify-between'>
						<label className='text-secondary text-xs font-medium'>站点名称 *</label>
						<span className='text-secondary text-[11px]'>
							{Array.from(name.trim()).length}/{MAX_NAME_LENGTH}
						</span>
					</div>
					<input
						type='text'
						value={name}
						onChange={e => setName(e.target.value)}
						maxLength={MAX_NAME_LENGTH}
						placeholder='例如：Rinta 的小站'
						className={inputClass}
						required
					/>
				</div>

				<div>
					<label className='text-secondary mb-1.5 block text-xs font-medium'>站点地址 *</label>
					<input type='url' value={url} onChange={e => setUrl(e.target.value)} placeholder='https://example.com' className={inputClass} required />
				</div>

				<div>
					<div className='mb-1.5 flex items-center justify-between'>
						<label className='text-secondary text-xs font-medium'>一句话简介 *</label>
						<span className='text-secondary text-[11px]'>
							{Array.from(description.trim()).length}/{MAX_DESCRIPTION_LENGTH}
						</span>
					</div>
					<textarea
						value={description}
						onChange={e => setDescription(e.target.value)}
						maxLength={MAX_DESCRIPTION_LENGTH}
						placeholder='简单介绍一下你的小站…'
						rows={3}
						className={`${inputClass} resize-none leading-relaxed`}
						required
					/>
				</div>

				<div>
					<label className='text-secondary mb-1.5 block text-xs font-medium'>头像链接（可选，留空使用首字头像）</label>
					<input type='url' value={avatar} onChange={e => setAvatar(e.target.value)} placeholder='https://example.com/avatar.png' className={inputClass} />
				</div>

				<div>
					<label className='text-secondary mb-1.5 block text-xs font-medium'>期望分组</label>
					<Select
						value={group}
						onChange={val => setGroup(val as FriendGroupKey)}
						options={FRIEND_GROUPS.map(item => ({ value: item.key, label: item.label }))}
						className='bg-article text-primary w-full rounded-xl py-2.5 text-sm'
					/>
				</div>

				<div className='flex gap-3 pt-2'>
					<button
						type='button'
						onClick={onClose}
						disabled={submitting}
						className='bg-card hover:bg-article text-primary flex-1 rounded-xl border px-4 py-2.5 text-sm transition-colors'>
						取消
					</button>
					<button type='submit' disabled={submitting} className='brand-btn flex-1 justify-center py-2.5'>
						{submitting ? <Loader2 className='size-4 animate-spin' /> : <Send className='size-4' />}
						{submitting ? '提交中...' : '提交申请'}
					</button>
				</div>
			</form>
		</DialogModal>
	)
}
