import { getNimInstance, isNimLoggedIn } from './nim'
import { requestApi } from './request'

const DAY_IN_MS = 24 * 60 * 60 * 1000
const CONVERSATION_PAGE_SIZE = 100
const DEFAULT_AVATAR = '/static/default_avatar.png'
const NIM_USER_PAGE_SIZE = 150

export const NIM_GET_ALL_SESSIONS_API = 'Chat.Chat.GetAllSessions'

const MESSAGE_TYPE_TEXT = 0
const MESSAGE_STATE_REVOKED = 1
const MESSAGE_STATE_BACKFILL = 2

const MESSAGE_TYPE_PREVIEW = Object.freeze({
	1: '[图片]',
	2: '[语音]',
	3: '[视频]',
	4: '[位置]',
	5: '[通知消息]',
	6: '[文件]',
	7: '[音视频通话]',
	10: '[提示消息]',
	11: '[机器人消息]',
	12: '[通话消息]',
	100: '[自定义消息]'
})

function toTimestamp(value) {
	const timestamp = Number(value)
	return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0
}

/**
 * 使用会话目标账号批量获取网易云用户资料，并合并回会话对象。
 * 本地会话缓存通常只包含会话状态，不一定带有对方的昵称和头像；
 * 列表页需要把用户资料补齐后再做展示。资料获取失败时不阻塞会话列表。
 */
async function enrichConversationsWithUserProfiles(conversationList, nim) {
	if (!Array.isArray(conversationList) || !conversationList.length) return conversationList

	const userService = nim && nim.V2NIMUserService
	const getUserList = userService && (
		typeof userService.getUserListFromCloud === 'function'
			? userService.getUserListFromCloud.bind(userService)
			: typeof userService.getUserList === 'function'
				? userService.getUserList.bind(userService)
				: null
	)
	if (!getUserList) return conversationList

	const accountIdSet = new Set()
	conversationList.forEach(conversation => {
		if (!conversation || Number(conversation.type) !== 1) return
		const targetId = getConversationTargetId(conversation.conversationId)
		if (targetId) accountIdSet.add(String(targetId))
	})
	const accountIds = Array.from(accountIdSet)
	if (!accountIds.length) return conversationList

	const userMap = new Map()
	try {
		for (let start = 0; start < accountIds.length; start += NIM_USER_PAGE_SIZE) {
			const users = await getUserList(accountIds.slice(start, start + NIM_USER_PAGE_SIZE))
			;(Array.isArray(users) ? users : []).forEach(user => {
				if (user && user.accountId !== undefined && user.accountId !== null) {
					userMap.set(String(user.accountId), user)
				}
			})
		}
	} catch (error) {
		console.warn('[NIM] 获取会话用户资料失败，继续使用会话缓存', error)
		return conversationList
	}

	return conversationList.map(conversation => {
		if (!conversation || Number(conversation.type) !== 1) return conversation
		const targetId = getConversationTargetId(conversation.conversationId)
		const user = targetId ? userMap.get(String(targetId)) : null
		if (!user) return conversation

		const name = typeof user.name === 'string' ? user.name.trim() : ''
		const avatar = typeof user.avatar === 'string' ? user.avatar.trim() : ''
		return {
			...conversation,
			name: name || conversation.name,
			avatar: avatar || conversation.avatar,
			gender: user.gender !== undefined ? user.gender : conversation.gender
		}
	})
}

/** 最近消息时间用于会话排序和时间文案，避免置顶操作改变 updateTime 后扰乱排序。 */
export function getConversationActivityTime(conversation) {
	const normalizedActivityTime = toTimestamp(conversation && conversation.activityTime)
	if (normalizedActivityTime) return normalizedActivityTime

	const messageRefer = conversation && conversation.lastMessage
		? conversation.lastMessage.messageRefer
		: null

	return toTimestamp(messageRefer && messageRefer.createTime)
		// 没有可用的最新消息时间时使用 SDK 提供的排序时间，保证会话仍按活跃度排列。
		|| toTimestamp(conversation && conversation.sortOrder)
		|| toTimestamp(conversation && conversation.createTime)
		|| toTimestamp(conversation && conversation.updateTime)
}

/**
 * 分页拉完 SDK 本地会话缓存，避免只展示第一页会话。
 * 结果按 conversationId 去重，兼容同步期间页面重复刷新。
 */
export async function getAllNimConversations() {
	if (!isNimLoggedIn()) {
		throw new Error('网易云信尚未登录')
	}

	const nim = getNimInstance()
	const conversationService = nim.V2NIMLocalConversationService
	if (!conversationService) {
		throw new Error('当前网易云信 SDK 不支持本地会话服务')
	}

	const conversationMap = new Map()
	let offset = 0
	let finished = false

	while (!finished) {
		const result = await conversationService.getConversationList(offset, CONVERSATION_PAGE_SIZE)
		const conversationList = result && Array.isArray(result.conversationList)
			? result.conversationList
			: []

		conversationList.forEach(conversation => {
			if (conversation && conversation.conversationId) {
				conversationMap.set(conversation.conversationId, conversation)
			}
		})

		finished = Boolean(result && result.finished)
		if (finished) break

		const nextOffset = Number(result && result.offset)
		if (!Number.isFinite(nextOffset) || nextOffset === offset) {
			throw new Error('拉取网易云信会话列表失败：分页偏移量无效')
		}
		offset = nextOffset
	}

	const conversations = await enrichConversationsWithUserProfiles(Array.from(conversationMap.values()), nim)
	const messageService = nim.V2NIMMessageService
	const loginService = nim.V2NIMLoginService
	const account = loginService && typeof loginService.getLoginUser === 'function' ? loginService.getLoginUser() : ''
	if (!account || !messageService || typeof messageService.getP2PMessageReceipt !== 'function') return conversations
	// 只查询自己发送的最新单聊消息；查询失败时状态保持未知，不误报已读。
	return Promise.all(conversations.map(async conversation => {
		const last = conversation.lastMessage
		const refer = last && last.messageRefer
		if (Number(conversation.type) !== 1 || !refer || refer.senderId !== account ||
			Number(last.lastMessageState || 0) !== 0 || [2, 3].includes(Number(last.sendingState)) ||
			!Number(refer.createTime)) return conversation
		try {
			const receipt = await messageService.getP2PMessageReceipt(conversation.conversationId)
			return { ...conversation, peerReadTimestamp: Number(receipt && receipt.timestamp) || 0,
				peerReadSender: refer.senderId, peerReadMessageId: refer.messageClientId,
				peerReadMessageTime: Number(refer.createTime), peerReadKnown: true }
		} catch (error) {
			console.warn('[NIM] 查询单聊已读回执失败', error)
			return conversation
		}
	}))
}

function parseResponseData(data) {
	if (typeof data !== 'string') return data || {}
	if (!data.trim()) return {}

	try {
		return JSON.parse(data)
	} catch (error) {
		throw new Error('获取历史会话失败：接口 Data 不是有效 JSON')
	}
}

function assertHistoryResponse(response) {
	if (!response || Number(response.Code) !== 0) {
		const code = response && response.Code !== undefined ? response.Code : 'unknown'
		throw new Error(`获取历史会话失败，业务错误码：${code}`)
	}

	const data = parseResponseData(response.Data)
	if (data.Code !== undefined && Number(data.Code) !== 0) {
		throw new Error(`获取历史会话失败，数据错误码：${data.Code}`)
	}

	return Array.isArray(data.Sessions) ? data.Sessions : []
}

function createP2pConversationId(accountId) {
	try {
		return getNimInstance().V2NIMConversationIdUtil.p2pConversationId(accountId)
	} catch (error) {
		// SDK 工具不可用时仍保留目标账号，避免整条历史会话无法展示。
		return accountId
	}
}

/** 将 texhr 会话库返回结构转换成 index.vue 共用的聊天列表结构。 */
export function normalizeHistoryConversation(session, now = Date.now()) {
	const targetId = session && session.Accid !== undefined && session.Accid !== null
		? String(session.Accid).trim()
		: ''
	if (!targetId) return null

	const conversationId = createP2pConversationId(targetId)
	const showTime = session.ShowTime || ''
	// 有完整日期时统一格式化；只有时分或相对日期的文案保留接口展示值。
	const time = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]|$)/.test(showTime)
		? formatConversationListTime(showTime, now) || showTime
		: showTime
	return {
		id: conversationId,
		conversationId,
		targetId,
		type: 1,
		name: session.Name || targetId,
		avatar: session.Icon || DEFAULT_AVATAR,
		gender: session.Gender !== undefined ? session.Gender : session.Sex,
		message: session.LastMsg || '暂无消息',
		time,
		stickTop: false,
		mute: false,
		unreadCount: 0,
		unreadText: '0',
		isHistory: true
	}
}

/** start 是接口定义的页码；未传时保留移动端原有的请求方式。 */
async function getHistorySessions(start) {
	if (!isNimLoggedIn()) throw new Error('网易云信尚未登录')

	const loginService = getNimInstance().V2NIMLoginService
	const accountId = loginService && typeof loginService.getLoginUser === 'function'
		? loginService.getLoginUser()
		: ''
	if (!accountId) throw new Error('获取历史会话失败：未获取到当前网易云账号')

	const content = { accid: accountId }
	if (start !== undefined) content.start = start
	const response = await requestApi({
		Name: NIM_GET_ALL_SESSIONS_API,
		Content: content
	})
	return assertHistoryResponse(response)
}

function normalizeHistoryConversations(sessions) {
	const conversationMap = new Map()
	sessions.forEach(session => {
		const conversation = normalizeHistoryConversation(session)
		if (conversation) conversationMap.set(conversation.targetId, conversation)
	})

	return Array.from(conversationMap.values())
}

/** 按接口文档中的 start 页码读取历史会话，页码从 1 开始。 */
export async function getHistoryConversationsPage(page = 1) {
	const pageNumber = Number(page)
	if (!Number.isInteger(pageNumber) || pageNumber < 1) {
		throw new Error('获取历史会话失败：分页页码无效')
	}
	const sessions = await getHistorySessions(pageNumber)
	return normalizeHistoryConversations(sessions)
}

/** 移动端保留原有不传 start 的历史会话请求方式。 */
export async function getAllHistoryConversations() {
	const sessions = await getHistorySessions()
	return normalizeHistoryConversations(sessions)
}

/** 进入聊天页后清除该会话未读数，SDK 会再通过 onConversationChanged 回推最新会话。 */
export async function markNimConversationRead(conversationId) {
	if (!conversationId || !isNimLoggedIn()) return

	const conversationService = getNimInstance().V2NIMLocalConversationService
	if (!conversationService) return
	await conversationService.clearUnreadCountByIds([conversationId])
}

const sentReadBoundaries = new Map()
const readReceiptQueues = new Map()

/** 向对方发送当前可见单聊中最新一条收到的消息作为已读边界。 */
export async function sendNimP2PReadReceipt(conversationId, messages, isVisible = () => true) {
	if (!conversationId || !isNimLoggedIn()) return
	const nim = getNimInstance()
	const service = nim.V2NIMMessageService
	const login = nim.V2NIMLoginService
	const account = login && typeof login.getLoginUser === 'function' ? login.getLoginUser() : ''
	if (!account || !service || typeof service.sendP2PMessageReceipt !== 'function') return
	const received = message => message && message.conversationId === conversationId && message.senderId &&
		message.senderId !== account && !message.isSelf && !message.isRevoked && Number(message.createTime) > 0
	let page = Array.isArray(messages) ? messages.slice() : []
	let latest = page.filter(received).sort((a, b) => Number(b.createTime) - Number(a.createTime))[0]
	// 最近一页可能全是自己发送的消息，向前查找真正的最后一条对方消息。
	while (!latest && page.length && isVisible() && typeof service.getMessageList === 'function') {
		const anchor = page.slice().sort((a, b) => Number(a.createTime) - Number(b.createTime))[0]
		if (!anchor) break
		const older = await service.getMessageList({ conversationId, limit: 50, anchorMessage: anchor, direction: 0 })
		page = Array.isArray(older) ? older : []
		if (page.some(message => message === anchor || (message.messageClientId && message.messageClientId === anchor.messageClientId))) break
		latest = page.filter(received).sort((a, b) => Number(b.createTime) - Number(a.createTime))[0]
	}
	if (!latest || !isVisible()) return
	const key = `${account}:${conversationId}`
	const previous = readReceiptQueues.get(key) || Promise.resolve()
	const current = previous.catch(() => {}).then(async () => {
		// 串行发送并保留最高边界，防止历史查询晚于实时消息导致回执倒退。
		if (!isVisible() || !isNimLoggedIn() || login.getLoginUser() !== account ||
			Number(latest.createTime) <= (sentReadBoundaries.get(key) || 0)) return
		await service.sendP2PMessageReceipt(latest)
		sentReadBoundaries.set(key, Number(latest.createTime))
	})
	readReceiptQueues.set(key, current)
	try { await current } finally { if (readReceiptQueues.get(key) === current) readReceiptQueues.delete(key) }
}

function padNumber(value) {
	return value < 10 ? `0${value}` : String(value)
}

function formatConversationClock(date) {
	return `${padNumber(date.getHours())}:${padNumber(date.getMinutes())}`
}

/** 沟通时间优先显示最近 24 小时，再按昨天、前天、今年和往年展示，精确到分钟。 */
export function formatConversationTime(timestamp, now = Date.now()) {
	if (!timestamp) return ''

	const date = new Date(timestamp)
	const currentDate = new Date(now)
	if (Number.isNaN(date.getTime()) || Number.isNaN(currentDate.getTime())) return ''
	const todayStart = new Date(
		currentDate.getFullYear(),
		currentDate.getMonth(),
		currentDate.getDate()
	).getTime()
	const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
	const calendarDayDiff = Math.round((todayStart - dateStart) / DAY_IN_MS)
	const clock = formatConversationClock(date)

	const elapsed = currentDate.getTime() - date.getTime()
	if (calendarDayDiff === 0 || (elapsed >= 0 && elapsed < DAY_IN_MS)) return clock
	if (calendarDayDiff === 1) return `昨天 ${clock}`
	if (calendarDayDiff === 2) return `前天 ${clock}`
	const day = `${padNumber(date.getMonth() + 1)}月${padNumber(date.getDate())}日 ${clock}`
	if (date.getFullYear() === currentDate.getFullYear()) {
		return day
	}
	return `${date.getFullYear()}年${day}`
}

/** 会话列表的较早日期只显示日期；最近三天仍保留具体时分。 */
export function formatConversationListTime(timestamp, now = Date.now()) {
	if (!timestamp) return ''

	const date = new Date(timestamp)
	const currentDate = new Date(now)
	if (Number.isNaN(date.getTime()) || Number.isNaN(currentDate.getTime())) return ''
	const todayStart = new Date(
		currentDate.getFullYear(),
		currentDate.getMonth(),
		currentDate.getDate()
	).getTime()
	const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
	const calendarDayDiff = Math.round((todayStart - dateStart) / DAY_IN_MS)
	const clock = formatConversationClock(date)
	const elapsed = currentDate.getTime() - date.getTime()

	if (calendarDayDiff === 0 || (elapsed >= 0 && elapsed < DAY_IN_MS)) return clock
	if (calendarDayDiff === 1) return '昨天 ' + clock
	if (calendarDayDiff === 2) return '前天 ' + clock

	const day = padNumber(date.getMonth() + 1) + '月' + padNumber(date.getDate()) + '日'
	if (date.getFullYear() === currentDate.getFullYear()) return day
	return date.getFullYear() + '年' + day
}

export function getLastMessagePreview(lastMessage, conversationType) {
	if (!lastMessage) return '暂无消息'
	if (lastMessage.lastMessageState === MESSAGE_STATE_REVOKED) {
		return lastMessage.text || '[消息已撤回]'
	}
	if (lastMessage.lastMessageState === MESSAGE_STATE_BACKFILL) return '[消息已删除]'

	const messageType = Number(lastMessage.messageType)
	const content = messageType === MESSAGE_TYPE_TEXT
		? (lastMessage.text || '[文本消息]')
		: (MESSAGE_TYPE_PREVIEW[messageType] || '[未知消息]')

	// 群聊摘要带上发送者，单聊直接显示内容，符合常见会话列表展示方式。
	if (conversationType !== 1 && lastMessage.senderName) {
		return `${lastMessage.senderName}: ${content}`
	}
	return content
}

function getConversationTargetId(conversationId) {
	try {
		return getNimInstance().V2NIMConversationIdUtil.parseConversationTargetId(conversationId)
	} catch (error) {
		return conversationId
	}
}

export function normalizeConversation(conversation, now = Date.now()) {
	const conversationId = conversation && conversation.conversationId
		? String(conversation.conversationId)
		: ''
	const activityTime = getConversationActivityTime(conversation)
	const unreadCount = Math.max(0, Number(conversation && conversation.unreadCount) || 0)
	const targetId = getConversationTargetId(conversationId)
	const last = conversation && conversation.lastMessage
	const refer = last && last.messageRefer
	const readState = conversation && conversation.peerReadKnown && refer && Number(refer.createTime) > 0 &&
		conversation.peerReadSender === refer.senderId && conversation.peerReadMessageId === refer.messageClientId &&
		conversation.peerReadMessageTime === Number(refer.createTime) &&
		Number(last.lastMessageState || 0) === 0 && ![2, 3].includes(Number(last.sendingState))
		&& Number(conversation.peerReadTimestamp) >= Number(refer.createTime) ? '已读' : ''

	return {
		id: conversationId,
		conversationId,
		targetId,
		type: Number(conversation && conversation.type) || 0,
		name: conversation && conversation.name ? conversation.name : targetId || '未知会话',
		avatar: conversation && conversation.avatar ? conversation.avatar : DEFAULT_AVATAR,
		gender: conversation && conversation.gender !== undefined ? conversation.gender : conversation && conversation.sex,
		message: getLastMessagePreview(
			conversation && conversation.lastMessage,
			Number(conversation && conversation.type)
		),
		readState,
		time: formatConversationListTime(activityTime, now),
		activityTime,
		stickTop: Boolean(conversation && conversation.stickTop),
		mute: Boolean(conversation && conversation.mute),
		unreadCount,
		unreadText: unreadCount > 99 ? '99+' : String(unreadCount),
		// 页面级新消息监听的兜底标记；SDK 未及时更新 unreadCount 时仍能显示红点。
		hasNewMessage: Boolean(conversation && conversation.hasNewMessage)
	}
}

/** 会话列表排序规则：置顶优先；同一层级按最近消息时间倒序。 */
export function normalizeAndSortConversations(conversationList, now = Date.now()) {
	return (Array.isArray(conversationList) ? conversationList : [])
		.map(conversation => normalizeConversation(conversation, now))
		.filter(conversation => conversation.id)
		.sort((left, right) => {
			if (left.stickTop !== right.stickTop) return left.stickTop ? -1 : 1
			if (left.activityTime !== right.activityTime) return right.activityTime - left.activityTime
			return left.id.localeCompare(right.id)
		})
}
