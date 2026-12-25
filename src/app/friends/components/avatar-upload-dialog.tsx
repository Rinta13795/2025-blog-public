'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImagePlus, Trash2 } from 'lucide-react'
import { DialogModal } from '@/components/dialog-modal'
import type { AvatarSelection } from '../types'
import { isLocalFriendAvatar, toSafeHttpUrl, validateAvatarFile } from '../utils'

interface AvatarUploadDialogProps {
	currentAvatar?: string
	onClose: () => void
	onSubmit: (selection: AvatarSelection) => void
}

export default function AvatarUploadDialog({ currentAvatar, onClose, onSubmit }: AvatarUploadDialogProps) {
	const initialUrl = currentAvatar && !currentAvatar.startsWith('blob:') ? currentAvatar : ''
	const [urlInput, setUrlInput] = useState(initialUrl)
	const [previewFile, setPreviewFile] = useState<{ file: File; previewUrl: string } | null>(null)
	const fileInputRef = useRef<HTMLInputElement>(null)
	const submittedRef = useRef(false)
	const previewRef = useRef<{ file: File; previewUrl: string } | null>(null)

	useEffect(() => {
		previewRef.current = previewFile
	}, [previewFile])

	useEffect(() => {
		return () => {
			if (!submittedRef.current && previewRef.current) {
				URL.revokeObjectURL(previewRef.current.previewUrl)
			}
		}
	}, [])

	const clearPreviewFile = () => {
		if (previewFile) {
			URL.revokeObjectURL(previewFile.previewUrl)
			setPreviewFile(null)
		}
	}

	const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		e.currentTarget.value = ''
		if (!file) return

		const validation = validateAvatarFile(file)
		if (!validation.ok) {
			toast.error(validation.error)
			return
		}

		clearPreviewFile()
		const previewUrl = URL.createObjectURL(file)
		setPreviewFile({ file, previewUrl })
		setUrlInput('')
	}

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault()

		if (previewFile) {
			submittedRef.current = true
			onSubmit({
				type: 'file',
				file: previewFile.file,
				previewUrl: previewFile.previewUrl
			})
			onClose()
			return
		}

		const trimmed = urlInput.trim()
		if (!trimmed) {
			toast.error('请上传位图图片、输入合法链接，或选择清空头像')
			return
		}

		if (isLocalFriendAvatar(trimmed)) {
			onSubmit({ type: 'url', url: trimmed })
			onClose()
			return
		}

		const safeUrl = toSafeHttpUrl(trimmed)
		if (!safeUrl) {
			toast.error('请输入以 https:// 或 http:// 开头的合法图片地址')
			return
		}

		onSubmit({ type: 'url', url: safeUrl })
		onClose()
	}

	const handleClear = () => {
		clearPreviewFile()
		onSubmit({ type: 'clear' })
		onClose()
	}

	const handleClose = () => {
		clearPreviewFile()
		onClose()
	}

	return (
		<DialogModal open onClose={handleClose} className='card max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[28px]'>
			<h2 className='text-primary mb-4 text-xl font-bold'>设置友链头像</h2>

			<form onSubmit={handleSubmit} className='space-y-4'>
				<div>
					<label className='text-secondary mb-2 block text-sm font-medium'>本地上传（PNG / JPG / WebP / AVIF / GIF，≤ 2MB）</label>
					<input
						ref={fileInputRef}
						type='file'
						accept='.png,.jpg,.jpeg,.webp,.avif,.gif,image/png,image/jpeg,image/webp,image/avif,image/gif'
						className='hidden'
						onChange={handleFileSelect}
					/>
					<button
						type='button'
						onClick={() => fileInputRef.current?.click()}
						className='bg-secondary/10 hover:bg-secondary/15 mx-auto flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border border-dashed transition-colors'>
						{previewFile ? (
							<img src={previewFile.previewUrl} alt='头像预览' className='h-full w-full object-cover' />
						) : (
							<div className='text-secondary px-2 text-center'>
								<ImagePlus className='mx-auto mb-1.5 size-7 opacity-75' />
								<p className='text-xs'>点击选择图片</p>
							</div>
						)}
					</button>
				</div>

				<div className='relative py-1'>
					<div className='absolute inset-0 flex items-center'>
						<div className='w-full border-t' />
					</div>
					<div className='relative flex justify-center text-xs'>
						<span className='bg-article text-secondary rounded-full border px-3 py-0.5'>或填写头像链接</span>
					</div>
				</div>

				<div>
					<label className='text-secondary mb-2 block text-sm font-medium'>图片 URL</label>
					<input
						type='text'
						value={urlInput}
						onChange={e => {
							setUrlInput(e.target.value)
							clearPreviewFile()
						}}
						placeholder='https://example.com/avatar.png'
						className='bg-article text-primary placeholder:text-secondary/70 focus:ring-brand/30 w-full rounded-xl border px-3.5 py-2.5 text-sm focus:ring-2'
					/>
				</div>

				<div className='flex flex-wrap items-center gap-2.5 pt-2'>
					<button type='submit' className='brand-btn flex-1 justify-center'>
						确认
					</button>
					{currentAvatar && (
						<button
							type='button'
							onClick={handleClear}
							className='bg-secondary/10 hover:bg-secondary/15 text-secondary hover:text-primary inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm transition-colors'>
							<Trash2 className='size-4' />
							清空
						</button>
					)}
					<button type='button' onClick={handleClose} className='bg-card hover:bg-article text-primary rounded-xl border px-4 py-2 text-sm transition-colors'>
						取消
					</button>
				</div>
			</form>
		</DialogModal>
	)
}
