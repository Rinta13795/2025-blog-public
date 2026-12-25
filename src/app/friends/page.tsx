'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import dayjs from 'dayjs'
import { toast } from 'sonner'
import { Check, ChevronDown, ExternalLink, Inbox, Loader2, Plus, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/hooks/use-auth'
import { useConfigStore } from '@/app/(home)/stores/config-store'
import initialList from './list.json'
import { FRIEND_GROUPS, type FriendApplication, type FriendGroupKey, type FriendItem, type IssueResolution, type PendingFriendAvatar } from './types'
import { extractDisplayHost, generateFriendId, toSafeHttpUrl } from './utils'
import { FriendAvatar } from './components/friend-avatar'
import { FriendCard } from './components/friend-card'
import FriendDialog from './components/friend-dialog'
import ApplyDialog from './components/apply-dialog'
import { SiteInfoPanel } from './components/site-info-panel'
import { pushFriends } from './services/push-friends'

type GroupFilter = 'all' | FriendGroupKey

const ease = [0.22, 1, 0.36, 1] as const

const GROUP_LABEL_MAP = new Map<FriendGroupKey, string>(FRIEND_GROUPS.map(g => [g.key, g.label]))

function matchesFriendQuery(item: FriendItem, normalizedQuery: string): boolean {
	if (!normalizedQuery) return true
	return (
		item.name.toLowerCase().includes(normalizedQuery) ||
		item.description.toLowerCase().includes(normalizedQuery) ||
		item.url.toLowerCase().includes(normalizedQuery)
	)
}

function mergeSavedAvatarUrls(
	saved: FriendItem[],
	pendingAvatars: Map<string, PendingFriendAvatar>,
	currentLocalUrls: Record<string, string>
): Record<string, string> {
	const nextLocal = { ...currentLocalUrls }
	for (const item of saved) {
		const pending = pendingAvatars.get(item.id)
		if (pending && item.avatar) {
			nextLocal[item.avatar] = pending.previewUrl
		}
	}
	// 已被保存接管的预览 URL 留在 localAvatarUrls 中，未关联的释放掉
	pendingAvatars.forEach((pending, id) => {
		const savedItem = saved.find(item => item.id === id)
		if (!savedItem?.avatar || nextLocal[savedItem.avatar] !== pending.previewUrl) {
			URL.revokeObjectURL(pending.previewUrl)
		}
	})
	return nextLocal
}

type FetchApplicationsResult = { ok: true; applications: FriendApplication[] } | { ok: false; error: string }

async function fetchPendingApplications(signal: AbortSignal): Promise<FetchApplicationsResult> {
	try {
		const res = await fetch('/api/friends/applications', { cache: 'no-store', signal })
		const data = (await res.json().catch(() => ({}))) as { applications?: FriendApplication[]; error?: string }
		if (!res.ok) {
			return { ok: false, error: data.error || '加载待审核申请失败' }
		}
		return { ok: true, applications: Array.isArray(data.applications) ? data.applications : [] }
	} catch (error) {
		if (signal.aborted) return { ok: true, applications: [] }
		console.error('Failed to fetch friend applications:', error)
		return { ok: false, error: '加载待审核申请失败，请稍后重试' }
	}
}

export default function FriendsPage() {
	const [friends, setFriends] = useState<FriendItem[]>(() => initialList as FriendItem[])
	const [originalFriends, setOriginalFriends] = useState<FriendItem[]>(() => initialList as FriendItem[])
	const [pendingAvatars, setPendingAvatars] = useState<Map<string, PendingFriendAvatar>>(new Map())
	// 刚上传的本地头像要等 Vercel 重新部署后才能通过路径访问，在那之前继续用本地预览 URL 显示
	const [localAvatarUrls, setLocalAvatarUrls] = useState<Record<string, string>>({})
	const [filter, setFilter] = useState<GroupFilter>('all')
	const [searchTerm, setSearchTerm] = useState('')
	const [isEditMode, setIsEditMode] = useState(false)
	const [isSaving, setIsSaving] = useState(false)
	const [dialog, setDialog] = useState<{ friend?: FriendItem } | null>(null)
	const [showApplyDialog, setShowApplyDialog] = useState(false)
	const [applications, setApplications] = useState<FriendApplication[]>([])
	const [loadingApplications, setLoadingApplications] = useState(false)
	const [applicationsError, setApplicationsError] = useState<string | null>(null)
	const [resolvedIssues, setResolvedIssues] = useState<IssueResolution[]>([])
	const keyInputRef = useRef<HTMLInputElement>(null)

	const pendingRef = useRef(pendingAvatars)
	const localUrlsRef = useRef(localAvatarUrls)

	const { isAuth, setPrivateKey } = useAuthStore()
	const { siteContent } = useConfigStore()
	const hideEditButton = siteContent.hideEditButton ?? false

	useEffect(() => {
		pendingRef.current = pendingAvatars
	}, [pendingAvatars])

	useEffect(() => {
		localUrlsRef.current = localAvatarUrls
	}, [localAvatarUrls])

	useEffect(() => {
		return () => {
			pendingRef.current.forEach(item => URL.revokeObjectURL(item.previewUrl))
			Object.values(localUrlsRef.current).forEach(url => {
				if (url.startsWith('blob:')) URL.revokeObjectURL(url)
			})
		}
	}, [])

	useEffect(() => {
		if (!isEditMode) return
		const controller = new AbortController()
		let active = true

		const load = async () => {
			setLoadingApplications(true)
			setApplicationsError(null)
			const result = await fetchPendingApplications(controller.signal)
			if (!active || controller.signal.aborted) return
			if (result.ok) {
				setApplications(result.applications)
			} else {
				setApplicationsError(result.error)
			}
			setLoadingApplications(false)
		}

		void load()
		return () => {
			active = false
			controller.abort()
		}
	}, [isEditMode])

	const displayedFriends = useMemo(() => {
		return friends.map(item => {
			const localPreview = item.avatar ? localAvatarUrls[item.avatar] : undefined
			return localPreview ? { ...item, avatar: localPreview } : item
		})
	}, [friends, localAvatarUrls])

	const visibleApplications = useMemo(() => {
		const resolvedSet = new Set(resolvedIssues.map(item => item.issueNumber))
		return applications.filter(app => !resolvedSet.has(app.issueNumber))
	}, [applications, resolvedIssues])

	const normalizedSearch = searchTerm.trim().toLowerCase()
	const showSearch = friends.length >= 6

	const activeFriends = useMemo(
		() => displayedFriends.filter(item => item.status !== 'unreachable' && matchesFriendQuery(item, normalizedSearch)),
		[displayedFriends, normalizedSearch]
	)

	const unreachableFriends = useMemo(
		() =>
			displayedFriends.filter(
				item => item.status === 'unreachable' && (filter === 'all' || item.group === filter) && matchesFriendQuery(item, normalizedSearch)
			),
		[displayedFriends, filter, normalizedSearch]
	)

	const totalActiveCount = useMemo(() => friends.filter(item => item.status !== 'unreachable').length, [friends])
	const totalUnreachableCount = friends.length - totalActiveCount
	const activeGroupCount = useMemo(() => {
		const set = new Set(friends.filter(item => item.status !== 'unreachable').map(item => item.group))
		return set.size
	}, [friends])

	const visibleGroups = useMemo(() => {
		const targetGroups = filter === 'all' ? FRIEND_GROUPS : FRIEND_GROUPS.filter(g => g.key === filter)
		return targetGroups
			.map(groupMeta => ({
				meta: groupMeta,
				items: activeFriends.filter(item => item.group === groupMeta.key)
			}))
			.filter(entry => entry.items.length > 0)
	}, [activeFriends, filter])

	const dropPendingAvatar = (friendId: string) => {
		setPendingAvatars(prev => {
			const existing = prev.get(friendId)
			if (!existing) return prev
			URL.revokeObjectURL(existing.previewUrl)
			const next = new Map(prev)
			next.delete(friendId)
			return next
		})
	}

	const handleDialogSave = (nextFriend: FriendItem, pendingAvatar: PendingFriendAvatar | null, replacePending: boolean) => {
		if (replacePending) {
			setPendingAvatars(prev => {
				const existing = prev.get(nextFriend.id)
				if (existing) {
					URL.revokeObjectURL(existing.previewUrl)
				}
				const next = new Map(prev)
				if (pendingAvatar) {
					next.set(nextFriend.id, pendingAvatar)
				} else {
					next.delete(nextFriend.id)
				}
				return next
			})
		}

		setFriends(prev => {
			const exists = prev.some(item => item.id === nextFriend.id)
			return exists ? prev.map(item => (item.id === nextFriend.id ? nextFriend : item)) : [...prev, nextFriend]
		})
		setDialog(null)
	}

	const handleApproveApplication = (app: FriendApplication) => {
		const newFriend: FriendItem = {
			id: generateFriendId(),
			name: app.name,
			url: app.url,
			description: app.description,
			group: app.group,
			status: 'active',
			addedAt: dayjs().format('YYYY-MM-DD'),
			...(app.avatar ? { avatar: app.avatar } : {})
		}
		setFriends(prev => [...prev, newFriend])
		setResolvedIssues(prev => [
			...prev.filter(item => item.issueNumber !== app.issueNumber),
			{ issueNumber: app.issueNumber, action: 'approved', friendId: newFriend.id }
		])
		toast.success(`已采纳「${app.name}」，点击保存后正式发布`)
	}

	const handleIgnoreApplication = (app: FriendApplication) => {
		setResolvedIssues(prev => [...prev.filter(item => item.issueNumber !== app.issueNumber), { issueNumber: app.issueNumber, action: 'ignored' }])
	}

	const handleDelete = (friend: FriendItem) => {
		if (!confirm(`确定要删除友链「${friend.name}」吗？`)) return
		dropPendingAvatar(friend.id)
		setFriends(prev => prev.filter(item => item.id !== friend.id))
		setResolvedIssues(prev => prev.filter(item => item.friendId !== friend.id))
	}

	const handleSave = async () => {
		setIsSaving(true)
		try {
			const { friends: saved } = await pushFriends({ friends, pendingAvatars, resolvedIssues })
			const nextLocal = mergeSavedAvatarUrls(saved, pendingAvatars, localAvatarUrls)
			const closedNumbers = new Set(resolvedIssues.map(item => item.issueNumber))
			setLocalAvatarUrls(nextLocal)
			setPendingAvatars(new Map())
			setFriends(saved)
			setOriginalFriends(saved)
			setApplications(prev => prev.filter(app => !closedNumbers.has(app.issueNumber)))
			setResolvedIssues([])
			setIsEditMode(false)
		} catch (error: unknown) {
			console.error('Failed to save friends:', error)
			const message = error instanceof Error ? error.message : '未知错误'
			toast.error(`保存失败: ${message}`)
		}
		setIsSaving(false)
	}

	const handleChoosePrivateKey = async (file: File) => {
		try {
			setPrivateKey(await file.text())
			await handleSave()
		} catch (error) {
			console.error('Failed to read private key:', error)
			toast.error('读取密钥文件失败')
		}
	}

	const handleCancel = () => {
		pendingAvatars.forEach(item => URL.revokeObjectURL(item.previewUrl))
		setPendingAvatars(new Map())
		setFriends(originalFriends)
		setResolvedIssues([])
		setIsEditMode(false)
	}

	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (!isEditMode && (e.ctrlKey || e.metaKey) && e.key === ',') {
				e.preventDefault()
				setIsEditMode(true)
			}
		}
		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [isEditMode])

	const pillButton = 'bg-card hover:bg-article text-primary rounded-xl border px-5 py-2 text-sm backdrop-blur-sm transition-colors'
	const filterTabs: { key: GroupFilter; label: string }[] = [{ key: 'all', label: '全部' }, ...FRIEND_GROUPS.map(g => ({ key: g.key, label: g.label }))]

	const hasAnyVisible = visibleGroups.length > 0 || unreachableFriends.length > 0
	const pendingChangeCount = pendingAvatars.size + resolvedIssues.length
	const showApplicationsPanel = isEditMode && (loadingApplications || Boolean(applicationsError) || visibleApplications.length > 0)

	return (
		<div className='mx-auto w-full max-w-[1200px] px-6 pt-32 pb-28 max-sm:px-4 max-sm:pt-28'>
			<input
				ref={keyInputRef}
				type='file'
				accept='.pem'
				className='hidden'
				onChange={async e => {
					const f = e.target.files?.[0]
					if (f) await handleChoosePrivateKey(f)
					if (e.currentTarget) e.currentTarget.value = ''
				}}
			/>

			<header className='flex items-end justify-between gap-6 max-lg:flex-col max-lg:items-start'>
				<motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
					<p className='text-secondary text-xs font-medium tracking-[0.32em] uppercase'>Friends · 友链</p>
					<h1 className='font-averia text-primary mt-3 text-5xl leading-tight max-sm:text-4xl'>
						Friends <span className='text-linear'>&amp; Links</span>
					</h1>
					<p className='text-secondary mt-3 max-w-md text-sm leading-relaxed'>在互联网的不同角落里，各自认真记录生活与技术的朋友们。</p>
					<div className='text-secondary mt-5 flex flex-wrap items-center gap-2 text-xs'>
						<span className='bg-card rounded-full border px-3 py-1.5 backdrop-blur-sm'>{totalActiveCount} 位友链</span>
						{activeGroupCount > 0 && <span className='bg-card rounded-full border px-3 py-1.5 backdrop-blur-sm'>{activeGroupCount} 个分组</span>}
						{totalUnreachableCount > 0 && <span className='bg-card rounded-full border px-3 py-1.5 backdrop-blur-sm'>{totalUnreachableCount} 个暂时失联</span>}
					</div>
				</motion.div>

				<motion.div
					initial={{ opacity: 0, y: 16 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.6, delay: 0.1, ease }}
					className='bg-card scrollbar-none relative flex max-w-full overflow-x-auto rounded-full border p-1 backdrop-blur-sm'>
					{filterTabs.map(tab => (
						<button
							key={tab.key}
							type='button'
							onClick={() => setFilter(tab.key)}
							className={cn(
								'relative shrink-0 rounded-full px-4 py-2 text-sm transition-colors max-sm:px-3.5 max-sm:text-xs',
								filter === tab.key ? 'text-primary font-medium' : 'text-secondary hover:text-primary'
							)}>
							{filter === tab.key && (
								<motion.span
									layoutId='friends-filter'
									className='bg-article absolute inset-0 rounded-full shadow-sm'
									transition={{ type: 'spring', stiffness: 400, damping: 32 }}
								/>
							)}
							<span className='relative'>{tab.label}</span>
						</button>
					))}
				</motion.div>
			</header>

			{showSearch && (
				<motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }} className='mt-8 max-w-md'>
					<div className='bg-card focus-within:ring-brand/30 flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 backdrop-blur-sm transition-shadow focus-within:ring-2'>
						<Search className='text-secondary size-4 shrink-0' />
						<input
							type='text'
							value={searchTerm}
							onChange={e => setSearchTerm(e.target.value)}
							placeholder='搜索站点名称、简介或域名...'
							className='text-primary placeholder:text-secondary/70 min-w-0 flex-1 bg-transparent text-sm'
						/>
						{searchTerm && (
							<button
								type='button'
								onClick={() => setSearchTerm('')}
								aria-label='清空搜索'
								className='text-secondary hover:text-primary rounded-full p-0.5 transition-colors'>
								<X className='size-4' />
							</button>
						)}
					</div>
				</motion.div>
			)}

			{showApplicationsPanel && (
				<section className='card relative mt-10 rounded-[28px] p-5'>
					<div className='flex items-center justify-between gap-3'>
						<div className='flex items-center gap-2'>
							<Inbox className='text-brand size-4 shrink-0' />
							<h2 className='text-primary text-base font-bold'>
								待审核申请{!loadingApplications && visibleApplications.length > 0 ? `（${visibleApplications.length}）` : ''}
							</h2>
						</div>
						{loadingApplications && (
							<span className='text-secondary inline-flex items-center gap-1.5 text-xs'>
								<Loader2 className='size-3.5 animate-spin' />
								读取中...
							</span>
						)}
					</div>

					{applicationsError && <p className='text-secondary mt-3 text-xs'>{applicationsError}</p>}

					{visibleApplications.length > 0 && (
						<div className='mt-4 space-y-3'>
							{visibleApplications.map(app => {
								const safeUrl = toSafeHttpUrl(app.url)
								return (
									<div
										key={app.issueNumber}
										className='bg-article/65 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 max-sm:flex-col max-sm:items-stretch'>
										<div className='flex min-w-0 flex-1 items-start gap-3'>
											<FriendAvatar src={app.avatar} name={app.name} size={44} className='h-11 w-11 shrink-0' />
											<div className='min-w-0 flex-1'>
												<div className='flex flex-wrap items-center gap-2'>
													<span className='text-primary truncate text-sm font-bold'>{app.name}</span>
													<span className='bg-brand/10 text-primary rounded-full px-2 py-0.5 text-[11px]'>{GROUP_LABEL_MAP.get(app.group) ?? app.group}</span>
													<span className='text-secondary text-[11px]'>#{app.issueNumber}</span>
												</div>
												{safeUrl && (
													<a
														href={safeUrl}
														target='_blank'
														rel='noopener noreferrer'
														className='text-secondary hover:text-brand mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs transition-colors'>
														<span className='truncate'>{extractDisplayHost(safeUrl)}</span>
														<ExternalLink className='size-3 shrink-0' />
													</a>
												)}
												<p className='text-secondary mt-1.5 line-clamp-2 text-xs leading-relaxed'>{app.description}</p>
											</div>
										</div>

										<div className='flex shrink-0 items-center gap-2 max-sm:justify-end'>
											<button
												type='button'
												onClick={() => handleIgnoreApplication(app)}
												className='bg-secondary/10 hover:bg-secondary/20 text-secondary hover:text-primary rounded-xl border px-3.5 py-1.5 text-xs transition-colors'>
												忽略
											</button>
											<button type='button' onClick={() => handleApproveApplication(app)} className='brand-btn px-3.5 py-1.5 text-xs'>
												<Check className='size-3.5' />
												采纳
											</button>
										</div>
									</div>
								)
							})}
						</div>
					)}
				</section>
			)}

			{isEditMode && (
				<motion.button
					type='button'
					initial={{ opacity: 0, y: 12 }}
					animate={{ opacity: 1, y: 0 }}
					onClick={() => setDialog({})}
					className='bg-card hover:bg-article text-secondary hover:text-primary mt-8 flex w-full items-center justify-center gap-2 rounded-[28px] border-2 border-dashed py-6 text-sm backdrop-blur-sm transition-colors'>
					<Plus className='size-4' />
					添加一位新友链
				</motion.button>
			)}

			{visibleGroups.map(({ meta, items }) => (
				<section key={`${filter}-${meta.key}`} className='mt-14 max-sm:mt-10'>
					<div className='mb-6 flex items-baseline gap-3 max-sm:mb-4'>
						<h2 className='text-primary text-xl font-bold'>{meta.label}</h2>
						<span className='text-secondary text-xs max-sm:hidden'>{meta.description}</span>
						<span className='from-border h-px flex-1 self-center bg-gradient-to-r to-transparent' />
						<span className='text-secondary font-averia text-xs'>{items.length}</span>
					</div>

					<div className='grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'>
						{items.map((friend, index) => (
							<FriendCard
								key={friend.id}
								friend={friend}
								index={index}
								isEditMode={isEditMode}
								onEdit={() => setDialog({ friend: friends.find(raw => raw.id === friend.id) ?? friend })}
								onDelete={() => handleDelete(friend)}
							/>
						))}
					</div>
				</section>
			))}

			{!hasAnyVisible && (
				<div className='card relative mt-14 rounded-[32px] p-10 text-center max-sm:mt-10 max-sm:p-7'>
					{friends.length === 0 ? (
						<>
							<p className='text-primary text-base font-medium'>这里还在等待第一位串门的朋友</p>
							<p className='text-secondary mx-auto mt-2 max-w-md text-sm leading-relaxed'>
								欢迎在下方直接点击「申请友链」提交你的小站；博主也可以点击右上角「编辑」审核申请或手动收录。
							</p>
							{isEditMode && (
								<button type='button' onClick={() => setDialog({})} className='brand-btn mx-auto mt-5'>
									<Plus className='size-4' />
									添加第一位友链
								</button>
							)}
						</>
					) : (
						<>
							<p className='text-primary text-base font-medium'>当前筛选下没有匹配的友链</p>
							<p className='text-secondary mt-2 text-sm'>试试切换分组或清空搜索词。</p>
							<button
								type='button'
								onClick={() => {
									setFilter('all')
									setSearchTerm('')
								}}
								className='bg-article hover:bg-secondary/15 text-primary mt-5 inline-flex items-center rounded-xl border px-4 py-2 text-sm transition-colors'>
								重置筛选
							</button>
						</>
					)}
				</div>
			)}

			{unreachableFriends.length > 0 && (
				<section className='mt-14 max-sm:mt-10'>
					<details className='group'>
						<summary className='text-secondary hover:text-primary flex cursor-pointer list-none items-center gap-3 text-sm transition-colors [&::-webkit-details-marker]:hidden'>
							<ChevronDown className='size-4 transition-transform duration-200 group-open:rotate-180' />
							<span className='font-medium'>暂时失联（{unreachableFriends.length}）</span>
							<span className='from-border h-px flex-1 bg-gradient-to-r to-transparent' />
						</summary>

						<div className='mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3'>
							{unreachableFriends.map((friend, index) => (
								<FriendCard
									key={friend.id}
									friend={friend}
									index={index}
									isEditMode={isEditMode}
									onEdit={() => setDialog({ friend: friends.find(raw => raw.id === friend.id) ?? friend })}
									onDelete={() => handleDelete(friend)}
								/>
							))}
						</div>
					</details>
				</section>
			)}

			<SiteInfoPanel onApply={() => setShowApplyDialog(true)} />

			{showApplyDialog && <ApplyDialog onClose={() => setShowApplyDialog(false)} />}

			{dialog && (
				<FriendDialog
					friend={dialog.friend}
					resolvePreview={src => (src ? (localAvatarUrls[src] ?? src) : undefined)}
					onClose={() => setDialog(null)}
					onSave={handleDialogSave}
				/>
			)}

			<motion.div
				initial={{ opacity: 0, scale: 0.6 }}
				animate={{ opacity: 1, scale: 1 }}
				className={cn(
					'absolute top-4 right-6 flex gap-3',
					'max-sm:bg-card max-sm:fixed max-sm:top-auto max-sm:right-auto max-sm:bottom-6 max-sm:left-4 max-sm:z-40 max-sm:gap-1.5 max-sm:rounded-2xl max-sm:border max-sm:p-1.5 max-sm:backdrop-blur-xl'
				)}>
				{isEditMode ? (
					<>
						<motion.button
							type='button'
							whileHover={{ scale: 1.05 }}
							whileTap={{ scale: 0.95 }}
							onClick={handleCancel}
							disabled={isSaving}
							className={pillButton}>
							取消
						</motion.button>
						<motion.button type='button' whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => setDialog({})} className={pillButton}>
							新增
						</motion.button>
						<motion.button
							type='button'
							whileHover={{ scale: 1.05 }}
							whileTap={{ scale: 0.95 }}
							onClick={() => (isAuth ? handleSave() : keyInputRef.current?.click())}
							disabled={isSaving}
							className='brand-btn px-6'>
							{isSaving ? '保存中...' : isAuth ? `保存${pendingChangeCount ? `（${pendingChangeCount}）` : ''}` : '导入密钥'}
						</motion.button>
					</>
				) : (
					!hideEditButton && (
						<motion.button type='button' whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => setIsEditMode(true)} className={pillButton}>
							编辑
						</motion.button>
					)
				)}
			</motion.div>
		</div>
	)
}
