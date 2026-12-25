import {
	createBlob,
	createCommit,
	createTree,
	getRef,
	listRepoFilesRecursive,
	readTextFileFromRepo,
	toBase64Utf8,
	updateRef,
	type TreeItem
} from '@/lib/github-client'
import { fileToBase64NoPrefix, hashFileSHA256 } from '@/lib/file-utils'
import { getAuthToken } from '@/lib/auth'
import { GITHUB_CONFIG } from '@/consts'
import { toast } from 'sonner'
import type { FriendItem, PendingFriendAvatar } from '../types'
import { LOCAL_FRIEND_AVATAR_RE, validateAvatarFile } from '../utils'

const LIST_PATH = 'src/app/friends/list.json'
const AVATAR_DIR = 'public/images/friends'

export type PushFriendsParams = {
	friends: FriendItem[]
	pendingAvatars: Map<string, PendingFriendAvatar>
}

function collectLocalAvatars(items: FriendItem[]): Set<string> {
	const result = new Set<string>()
	for (const item of items) {
		const avatar = item.avatar?.trim()
		if (avatar && LOCAL_FRIEND_AVATAR_RE.test(avatar)) {
			result.add(avatar)
		}
	}
	return result
}

export async function pushFriends({ friends, pendingAvatars }: PushFriendsParams): Promise<FriendItem[]> {
	const token = await getAuthToken()

	toast.info('正在获取分支信息...')
	const refData = await getRef(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, `heads/${GITHUB_CONFIG.BRANCH}`)
	const latestCommitSha = refData.sha

	const treeItems: TreeItem[] = []
	const uploadedFiles = new Set<string>()
	const updatedFriends: FriendItem[] = []

	if (pendingAvatars.size > 0) {
		toast.info('正在上传头像...')
	}

	for (const friend of friends) {
		const pending = pendingAvatars.get(friend.id)
		if (!pending) {
			if (friend.avatar?.trim().startsWith('blob:')) {
				throw new Error(`友链「${friend.name}」的头像尚未就绪，请重新选择后再保存`)
			}
			updatedFriends.push(friend)
			continue
		}

		const validation = validateAvatarFile(pending.file)
		if (!validation.ok) {
			throw new Error(`友链「${friend.name}」头像校验失败：${validation.error}`)
		}

		const hash = pending.hash || (await hashFileSHA256(pending.file))
		const filename = `${hash}${validation.ext}`
		const publicPath = `/images/friends/${filename}`
		const repoPath = `${AVATAR_DIR}/${filename}`

		if (!uploadedFiles.has(filename)) {
			const contentBase64 = await fileToBase64NoPrefix(pending.file)
			const blobData = await createBlob(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, contentBase64, 'base64')
			treeItems.push({
				path: repoPath,
				mode: '100644',
				type: 'blob',
				sha: blobData.sha
			})
			uploadedFiles.add(filename)
		}

		updatedFriends.push({ ...friend, avatar: publicPath })
	}

	// 清理不再引用的旧本地头像：仅删除匹配白名单且远端真实存在的文件，防止 GitHub createTree 422
	toast.info('正在检查需要清理的头像...')
	const previousJson = await readTextFileFromRepo(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, LIST_PATH, GITHUB_CONFIG.BRANCH)
	if (previousJson) {
		try {
			const previousFriends = JSON.parse(previousJson) as FriendItem[]
			if (Array.isArray(previousFriends)) {
				const currentLocalAvatars = collectLocalAvatars(updatedFriends)
				const orphanAvatars = [...collectLocalAvatars(previousFriends)].filter(avatar => !currentLocalAvatars.has(avatar))

				if (orphanAvatars.length > 0) {
					const remoteFiles = new Set(await listRepoFilesRecursive(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, AVATAR_DIR, GITHUB_CONFIG.BRANCH))
					const deletedPaths = new Set<string>()

					for (const avatar of orphanAvatars) {
						if (!LOCAL_FRIEND_AVATAR_RE.test(avatar)) continue
						const repoPath = `public${avatar}`
						if (remoteFiles.has(repoPath) && !deletedPaths.has(repoPath)) {
							treeItems.push({
								path: repoPath,
								mode: '100644',
								type: 'blob',
								sha: null
							})
							deletedPaths.add(repoPath)
						}
					}
				}
			}
		} catch (error) {
			console.error('Failed to inspect previous friends list.json:', error)
		}
	}

	const listBlob = await createBlob(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, toBase64Utf8(JSON.stringify(updatedFriends, null, '\t') + '\n'), 'base64')
	treeItems.push({
		path: LIST_PATH,
		mode: '100644',
		type: 'blob',
		sha: listBlob.sha
	})

	toast.info('正在创建提交...')
	const treeData = await createTree(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, treeItems, latestCommitSha)
	const commitData = await createCommit(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, '更新友情链接', treeData.sha, [latestCommitSha])
	await updateRef(token, GITHUB_CONFIG.OWNER, GITHUB_CONFIG.REPO, `heads/${GITHUB_CONFIG.BRANCH}`, commitData.sha)

	toast.success('发布成功！部署完成后线上就能看到')
	return updatedFriends
}
