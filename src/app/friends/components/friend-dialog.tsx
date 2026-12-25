'use client'

import { useEffect, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { toast } from 'sonner'
import { ImagePlus, X } from 'lucide-react'
import { DialogModal } from '@/components/dialog-modal'
import { Select } from '@/components/select'
import { FRIEND_GROUPS, type AvatarSelection, type FriendGroupKey, type FriendItem, type FriendStatus, type PendingFriendAvatar } from '../types'
import { generateFriendId, isLocalFriendAvatar, toSafeHttpUrl } from '../utils'
import { FriendAvatar } from './friend-avatar'
import AvatarUploadDialog from './avatar-upload-dialog'

interface FriendDialogProps {
	friend?: FriendItem
	resolvePreview?: (src?: string) => string | undefined
	onClose: () => void
	onSave: (friend: FriendItem, pendingAvatar: PendingFriendAvatar | null, replacePending: boolean) => void
}

const STATUS_OPTIONS: { value: FriendStatus; label: string }[] = [
	{ value: 'active', label: '正常访问' },
	{ value: 'unreachable', label: '暂时失联' }
]

const inputClass =
	'bg-article text-primary placeholder:text-secondary/70 focus:ring-brand/30 w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors focus:ring-2'

export default function FriendDialog({ friend, resolvePreview, onClose, onSave }: FriendDialogProps) {
	const [name, setName] = useState(friend?.name ?? '')
	const [url, setUrl] = useState(friend?.url ?? '')
	const [avatar, setAvatar] = useState(friend?.avatar ?? '')
	const [description, setDescription] = useState(friend?.description ?? '')
	const [group, setGroup] = useState<FriendGroupKey>(friend?.group ?? 'tech')
	const [rss, setRss] = useState(friend?.rss ?? '')
	const [status, setStatus] = useState<FriendStatus>(friend?.status ?? 'active')
	const [addedAt, setAddedAt] = useState(friend?.addedAt ?? dayjs().format('YYYY-MM-DD'))
	const [pendingAvatar, setPendingAvatar] = useState<PendingFriendAvatar | null>(null)
	const [avatarTouched, setAvatarTouched] = useState(false)
	const [showAvatarDialog, setShowAvatarDialog] = useState(false)

	const savedRef = useRef(false)
	const pendingRef = useRef<PendingFriendAvatar | null>(null)

	useEffect(() => {
		pendingRef.current = pendingAvatar
	}, [pendingAvatar])

	useEffect(() => {
		return () => {
			if (!savedRef.current && pendingRef.current) {
				URL.revokeObjectURL(pendingRef.current.previewUrl)
			}
		}
	}, [])

	const revokeLocalPending = () => {
		if (pendingAvatar) {
			URL.revokeObjectURL(pendingAvatar.previewUrl)
			setPendingAvatar(null)
		}
	}

	const handleAvatarSelect = (selection: AvatarSelection) => {
		setAvatarTouched(true)
		if (selection.type === 'file') {
			revokeLocalPending()
			const nextPending: PendingFriendAvatar = {
				file: selection.file,
				previewUrl: selection.previewUrl,
				hash: selection.hash
			}
			setPendingAvatar(nextPending)
			setAvatar(selection.previewUrl)
			return
		}

		// 切回外链或清空时，立即释放当前弹窗内的临时本地文件，并在保存时同步通知父级移除 pendingAvatars
		revokeLocalPending()
		if (selection.type === 'url') {
			setAvatar(selection.url)
		} else {
			setAvatar('')
		}
	}

	const handleClearAvatar = () => {
		setAvatarTouched(true)
		revokeLocalPending()
		setAvatar('')
	}

	const handleClose = () => {
		revokeLocalPending()
		onClose()
	}

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault()

		const trimmedName = name.trim()
		if (!trimmedName) {
			toast.error('请填写站点名称')
			return
		}

		const safeUrl = toSafeHttpUrl(url)
		if (!safeUrl) {
			toast.error('站点地址必须以 https:// 或 http:// 开头')
			return
		}

		const trimmedDescription = description.trim()
		if (!trimmedDescription) {
			toast.error('请填写一句话简介')
			return
		}

		let safeRss: string | undefined
		if (rss.trim()) {
			const parsedRss = toSafeHttpUrl(rss)
			if (!parsedRss) {
				toast.error('RSS 地址必须以 https:// 或 http:// 开头')
				return
			}
			safeRss = parsedRss
		}

		let finalAvatar: string | undefined
		if (pendingAvatar) {
			finalAvatar = pendingAvatar.previewUrl
		} else if (avatar.trim()) {
			const trimmedAvatar = avatar.trim()
			if (trimmedAvatar.startsWith('blob:') || isLocalFriendAvatar(trimmedAvatar)) {
				finalAvatar = trimmedAvatar
			} else {
				const safeAvatarUrl = toSafeHttpUrl(trimmedAvatar)
				if (!safeAvatarUrl) {
					toast.error('头像地址格式不合法，请重新设置')
					return
				}
				finalAvatar = safeAvatarUrl
			}
		}

		const nextFriend: FriendItem = {
			id: friend?.id ?? generateFriendId(),
			name: trimmedName,
			url: safeUrl,
			description: trimmedDescription,
			group,
			status,
			...(finalAvatar ? { avatar: finalAvatar } : {}),
			...(safeRss ? { rss: safeRss } : {}),
			...(addedAt.trim() ? { addedAt: addedAt.trim() } : {})
		}

		savedRef.current = true
		onSave(nextFriend, pendingAvatar, avatarTouched)
	}

	return (
		<>
			<DialogModal
				open
				onClose={handleClose}
				closeOnEsc={!showAvatarDialog}
				disableCloseOnOverlay={showAvatarDialog}
				className='card max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px]'>
				<h2 className='text-primary mb-5 text-xl font-bold'>{friend ? '编辑友链' : '添加友链'}</h2>

				<form onSubmit={handleSubmit} className='space-y-4'>
					<div className='bg-article/60 flex items-center gap-4 rounded-2xl border p-3.5'>
						<FriendAvatar src={resolvePreview ? resolvePreview(avatar) : avatar} name={name || '友'} size={56} className='h-14 w-14 shrink-0' />
						<div className='min-w-0 flex-1'>
							<div className='text-primary text-sm font-medium'>站点头像</div>
							<p className='text-secondary mt-0.5 text-xs'>可选，留空自动使用站点首字头像</p>
							<div className='mt-2.5 flex flex-wrap gap-2'>
								<button
									type='button'
									onClick={() => setShowAvatarDialog(true)}
									className='bg-card hover:bg-secondary/15 text-primary inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors'>
									<ImagePlus className='size-3.5' />
									{avatar ? '更换头像' : '上传或填链接'}
								</button>
								{avatar && (
									<button
										type='button'
										onClick={handleClearAvatar}
										className='bg-secondary/10 hover:bg-secondary/15 text-secondary hover:text-primary inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors'>
										<X className='size-3.5' />
										清空
									</button>
								)}
							</div>
						</div>
					</div>

					<div>
						<label className='text-secondary mb-1.5 block text-xs font-medium'>站点名称 *</label>
						<input type='text' value={name} onChange={e => setName(e.target.value)} placeholder='例如：Rinta' className={inputClass} required />
					</div>

					<div>
						<label className='text-secondary mb-1.5 block text-xs font-medium'>站点地址 *</label>
						<input type='url' value={url} onChange={e => setUrl(e.target.value)} placeholder='https://example.com' className={inputClass} required />
					</div>

					<div>
						<label className='text-secondary mb-1.5 block text-xs font-medium'>一句话简介 *</label>
						<textarea
							value={description}
							onChange={e => setDescription(e.target.value)}
							placeholder='介绍这个小站或这位朋友…'
							rows={3}
							className={`${inputClass} resize-none leading-relaxed`}
							required
						/>
					</div>

					<div className='grid grid-cols-2 gap-3 max-sm:grid-cols-1'>
						<div>
							<label className='text-secondary mb-1.5 block text-xs font-medium'>所属分组</label>
							<Select
								value={group}
								onChange={val => setGroup(val as FriendGroupKey)}
								options={FRIEND_GROUPS.map(item => ({ value: item.key, label: item.label }))}
								className='bg-article text-primary w-full rounded-xl py-2.5 text-sm'
							/>
						</div>
						<div>
							<label className='text-secondary mb-1.5 block text-xs font-medium'>访问状态</label>
							<Select
								value={status}
								onChange={val => setStatus(val as FriendStatus)}
								options={STATUS_OPTIONS}
								className='bg-article text-primary w-full rounded-xl py-2.5 text-sm'
							/>
						</div>
					</div>

					<div className='grid grid-cols-2 gap-3 max-sm:grid-cols-1'>
						<div>
							<label className='text-secondary mb-1.5 block text-xs font-medium'>RSS 地址（可选）</label>
							<input type='url' value={rss} onChange={e => setRss(e.target.value)} placeholder='https://example.com/rss.xml' className={inputClass} />
						</div>
						<div>
							<label className='text-secondary mb-1.5 block text-xs font-medium'>收录日期</label>
							<input type='date' value={addedAt} onChange={e => setAddedAt(e.target.value)} className={inputClass} />
						</div>
					</div>

					<div className='flex gap-3 pt-2'>
						<button
							type='button'
							onClick={handleClose}
							className='bg-card hover:bg-article text-primary flex-1 rounded-xl border px-4 py-2.5 text-sm transition-colors'>
							取消
						</button>
						<button type='submit' className='brand-btn flex-1 justify-center py-2.5'>
							{friend ? '保存修改' : '添加友链'}
						</button>
					</div>
				</form>
			</DialogModal>

			{showAvatarDialog && <AvatarUploadDialog currentAvatar={avatar} onClose={() => setShowAvatarDialog(false)} onSubmit={handleAvatarSelect} />}
		</>
	)
}
