'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { getAvatarInitial, toSafeAvatarSrc } from '../utils'

interface FriendAvatarProps {
	src?: string
	name: string
	size?: number
	className?: string
}

const FALLBACK_TONES = ['bg-brand/15 text-primary', 'bg-brand-secondary/20 text-primary', 'bg-secondary/15 text-primary', 'bg-brand/20 text-primary'] as const

function pickTone(name: string): string {
	let hash = 0
	for (let i = 0; i < name.length; i++) {
		hash = (hash * 31 + name.charCodeAt(i)) >>> 0
	}
	return FALLBACK_TONES[hash % FALLBACK_TONES.length]
}

export function FriendAvatar({ src, name, size = 56, className }: FriendAvatarProps) {
	const safeSrc = toSafeAvatarSrc(src)
	const [failedSrc, setFailedSrc] = useState<string | null>(null)
	const imgRef = useRef<HTMLImageElement>(null)
	const showImage = Boolean(safeSrc && failedSrc !== safeSrc)

	useEffect(() => {
		if (!safeSrc || !showImage) return
		const img = imgRef.current
		if (img && img.complete && img.naturalWidth === 0) {
			setFailedSrc(safeSrc)
		}
	}, [safeSrc, showImage])

	return (
		<div
			style={{ width: size, height: size }}
			className={cn(
				'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border',
				showImage ? 'bg-secondary/10' : pickTone(name),
				className
			)}>
			{showImage ? (
				<img
					ref={imgRef}
					src={safeSrc!}
					alt={name}
					width={size}
					height={size}
					loading='lazy'
					decoding='async'
					referrerPolicy='no-referrer'
					onError={() => {
						if (safeSrc) setFailedSrc(safeSrc)
					}}
					className='h-full w-full object-cover'
				/>
			) : (
				<span aria-hidden='true' className='font-averia text-lg font-medium select-none'>
					{getAvatarInitial(name)}
				</span>
			)}
		</div>
	)
}
