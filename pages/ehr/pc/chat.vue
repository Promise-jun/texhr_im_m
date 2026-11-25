<template>
	<view class="pc-chat-page" @click="closeConversationMenu()" @keydown.esc="closeConversationMenu()">
		<view class="site-header">
			<view class="site-header-inner">
				<a class="site-logo" href="http://www.texhr.cn" target="_blank" rel="noopener noreferrer" aria-label="CFW 首页">
					<image class="site-logo-image" src="/static/pc/logo.png" mode="aspectFit"></image>
				</a>
				<nav class="site-nav" aria-label="企业导航">
					<view class="site-nav-group">
						<a class="site-nav-link" href="http://www.texhr.cn/ehr/jobrecruit/?Active=1" target="_blank" rel="noopener noreferrer">职位管理<image class="nav-arrow" src="/static/pc/icon_down.png"></image></a>
						<view class="site-submenu">
							<a href="http://www.texhr.cn/ehr/jobpost/" target="_blank" rel="noopener noreferrer">发布职位</a>
							<a href="http://www.texhr.cn/ehr/jobrecruit/?Active=1" target="_blank" rel="noopener noreferrer">标准职位</a>
							<a href="http://www.texhr.cn/ehr/jobtemplate/" target="_blank" rel="noopener noreferrer">职位模板</a>
							<a href="http://www.texhr.cn/ehr/jobcomment/" target="_blank" rel="noopener noreferrer">职位留言</a>
						</view>
					</view>
					<view class="site-nav-group">
						<a class="site-nav-link" href="http://www.texhr.cn/ehr/resumereceive/" target="_blank" rel="noopener noreferrer">应聘管理<image class="nav-arrow" src="/static/pc/icon_down.png"></image></a>
						<view class="site-submenu">
							<a href="http://www.texhr.cn/ehr/resumereceive/" target="_blank" rel="noopener noreferrer">标准简历</a>
							<a href="http://www.texhr.cn/ehr/interviewtemplate/" target="_blank" rel="noopener noreferrer">面试模板</a>
						</view>
					</view>
				</nav>
				<view class="site-nav-right">
					<a class="site-nav-link" href="http://www.texhr.cn/ehr/resumesearch/" target="_blank" rel="noopener noreferrer"><image class="nav-icon" src="/static/pc/icon_search.png"></image>简历搜索</a>
					<view class="site-nav-link site-nav-link--active" aria-current="page"><image class="nav-icon" src="/static/pc/icon_chat.png"></image>沟通</view>
					<view class="site-nav-group company-menu">
						<a class="site-nav-link company-link" href="http://www.texhr.cn/ehr/basicinformation/" target="_blank" rel="noopener noreferrer" :title="companyName || '企业账号'"><text class="company-name">{{ companyName || '企业账号' }}</text><image class="nav-arrow" src="/static/pc/icon_down.png"></image></a>
						<view class="site-submenu site-submenu--right">
							<a href="http://www.texhr.cn/ehr/basicinformation/" target="_blank" rel="noopener noreferrer">账号设置</a>
							<view class="site-submenu-action" role="button" tabindex="0" @click="confirmLogout"
								@keydown.enter.prevent="confirmLogout" @keydown.space.prevent="confirmLogout">退出登录</view>
						</view>
					</view>
				</view>
			</view>
		</view>
		<view class="chat-shell">
			<view class="top-bar">
				<view class="main-tabs">
					<view v-for="tab in mainTabs" :key="tab.key" class="main-tab"
						:class="{ 'main-tab--active': activeMainTab === tab.key }" @click="switchMainTab(tab.key)">
						{{ tab.label }}
					</view>
				</view>
				<view class="service-phone">
					<image src="/static/pc/icon_phone.png" class="phone-icon"></image>
					<text>400-672-6607</text>
				</view>
			</view>

			<view class="chat-workspace">
				<view class="chat-sidebar">
					<view v-if="activeMainTab === 'recent'" class="message-tabs">
						<view v-for="tab in messageTabs" :key="tab.key" class="message-tab"
							:class="{ 'message-tab--active': activeMessageTab === tab.key }"
							@click="activeMessageTab = tab.key">
							<text>{{ tab.label }}</text>
							<text v-if="tab.key === 'unread' && unreadTotal" class="tab-badge">{{ unreadTotal > 99 ? '99+' : unreadTotal }}</text>
						</view>
					</view>

					<view ref="conversationList" class="conversation-list"
						:class="{ 'conversation-list--full': activeMainTab === 'history' }"
						@scroll="handleConversationListScroll">
						<view v-for="conversation in visibleConversations" :key="conversation.id"
							class="conversation-item" :class="{ 'conversation-item--selected': visibleSelectedId === conversation.id,
								'conversation-item--opening': openingConversationId === conversation.id,
								'conversation-item--menu-open': activeConversationMenuId === conversation.id }"
							@click="selectConversation(conversation)">
							<image :src="getConversationAvatar(conversation)" class="avatar" mode="aspectFill"
								@error="handleAvatarError(conversation)"></image>
							<view class="conversation-copy">
								<text class="conversation-name">{{ conversation.name }}</text>
								<view class="conversation-preview">
									<text v-if="conversation.readState" class="conversation-read-state">[{{ conversation.readState }}] </text>
									<view class="conversation-message">{{ singleLinePreview(conversation.message) }}</view>
								</view>
							</view>
							<view class="conversation-meta" @mouseleave="closeConversationMenu(conversation)">
								<!-- 悬停时间后原位显示三个点；菜单与时间同属一个容器，移入菜单不会提前关闭。 -->
								<view class="conversation-meta-top" @mouseenter="openConversationMenu(conversation)">
									<text class="conversation-time">{{ conversation.time }}</text>
									<view v-if="activeMainTab === 'recent' && conversation.type === 1"
										class="conversation-menu-trigger" role="button" aria-label="会话操作"
										@click.stop="openConversationMenu(conversation)">
										<text></text><text></text><text></text>
									</view>
								</view>
								<text v-if="conversation.unreadCount > 0" class="unread-badge"
									:class="{ 'unread-badge--dot': conversation.mute }">
									{{ conversation.mute ? '' : conversation.unreadText }}
								</text>
								<!-- 复用现有会话置顶、删除处理；仅最近会话（非历史列表）提供操作入口。 -->
								<view v-if="activeMainTab === 'recent' && activeConversationMenuId === conversation.id"
									class="conversation-action-menu" :class="{ 'conversation-action-menu--above': conversationMenuAbove }" @click.stop>
									<view class="conversation-action-item" :class="{ 'is-disabled': updatingPinConversationId || deletingConversationId }"
										@click.stop="toggleConversationPin(conversation)">
										{{ conversation.stickTop ? '取消置顶' : '置顶' }}
									</view>
									<view class="conversation-action-item" :class="{ 'is-disabled': updatingPinConversationId || deletingConversationId }"
										@click.stop="confirmDeleteConversation(conversation)">删除</view>
								</view>
							</view>
							<view v-if="conversation.stickTop" class="pinned-corner"></view>
						</view>

						<view v-if="visibleIsLoading && !visibleConversations.length"
							class="conversation-empty">
							正在加载会话...
						</view>
						<view v-else-if="visibleLoadError && !visibleConversations.length"
							class="conversation-empty conversation-empty--error" @click="retryVisibleConversations">
							{{ visibleLoadError }}，点击重试
						</view>
						<view v-else-if="!visibleConversations.length" class="conversation-empty">
							{{ activeMainTab === 'recent' && activeMessageTab === 'unread' ? '暂无未读消息' : '暂无会话' }}
						</view>
						<button v-if="activeMainTab === 'history' && hasMoreHistoryConversations"
							class="conversation-load-more" :disabled="isHistoryLoadingMore"
							@click.stop="loadMoreHistoryConversations">
							{{ isHistoryLoadingMore ? '正在加载更多...' : historyLoadMoreError ? '加载失败，点击重试' : '加载更多' }}
						</button>
						<view v-else-if="activeMainTab === 'history' && historyConversations.length"
							class="conversation-list-end">没有更多会话了</view>
					</view>
				</view>

				<view class="chat-content">
					<!-- 详情具备职位/简历上下文后创建聊天组件；外链首个 Limits 响应由组件统一展示结果。 -->
					<pc-chat-panel v-if="chatDetail && activeMainTab === 'recent'" :key="chatDetail.conversationId"
						:conversation="activeConversation" :job-id="chatDetail.jobId" :resume-id="chatDetail.resumeId"
						:person-acc-id="chatDetail.personAccId" :enterprise-acc-id="chatDetail.enterpriseAccId"
						:initial-access="chatDetail.initialAccess"
						:skip-initial-access="Boolean(chatDetail.skipInitialAccess)"
						:detail="chatDetail" :drafts="conversationDrafts" :visible="pageVisible"
						:skip-greeting="Boolean(chatDetail.skipGreeting)"
						:opening="Boolean(openingConversationId)" @read="handleConversationRead"
						@access-consumed="handleInitialAccessConsumed"
						@navigate-back="handleChatNavigateBack"
						@changed="scheduleConversationReload" @pin-changed="handleConversationPinChanged" @action="handleChatAction" />
					<!-- 历史页只读：详情接口成功后才挂载，组件再按企业→人才方向请求全部聊天记录。 -->
					<pc-chat-history-panel v-else-if="historyChatDetail && activeMainTab === 'history'"
						:key="historyChatDetail.conversationId" :detail="historyChatDetail" :visible="pageVisible"
						:opening="Boolean(openingConversationId)" :continuing="isContinuingHistoryChat"
						@action="handleChatAction" @continue="continueHistoryChat" />
					<view v-else-if="openingConversationId" class="chat-loading-state">
						正在打开会话...
					</view>
					<view v-else class="empty-state">
						<!-- 未选择会话或接口失败时保留原空状态；只有 GetSingleChat 成功后才切换聊天面板。 -->
						<image src="/static/pc_chat_empty.png" class="empty-image" mode="aspectFit"></image>
						<text class="empty-tip">主动出击，心仪人才聊出来</text>
						<view class="search-button" @click="searchTalent">搜索人才</view>
					</view>
				</view>
			</view>
		</view>
		<!-- 历史职位失效/招满时复用实时聊天的职位列表，让用户选择新的沟通职位。 -->
		<view v-if="historyJobPickerVisible" class="history-job-picker-mask" @click="cancelHistoryJobPicker">
			<view class="history-job-picker" @click.stop>
				<view class="history-job-picker-header">
					<text class="history-job-picker-title">选择沟通职位</text>
					<button class="history-job-picker-close" aria-label="关闭职位列表" title="关闭"
						@click="cancelHistoryJobPicker">×</button>
				</view>
				<view v-if="historyJobListLoading" class="history-job-picker-state">职位加载中...</view>
				<button v-else-if="historyJobListError" class="history-job-picker-state history-job-picker-error"
					@click="loadHistoryJobList">{{ historyJobListError }}，点击重试</button>
				<view v-else-if="!historyJobList.length" class="history-job-picker-empty">
					<text class="history-job-picker-empty-text">暂无职位数据，马上发布发起聊天吧</text>
					<button class="history-job-publish-button" @click="openHistoryJobPublish">马上发布</button>
				</view>
				<scroll-view v-else scroll-y class="history-job-picker-list">
					<button v-for="job in historyJobList" :key="job.key || job.JobId" class="history-job-picker-item"
						@click="selectHistoryJob(job)">
						<text class="history-job-picker-name">{{ job.JobName || '未命名职位' }}</text>
						<text class="history-job-picker-detail">{{ job.Location || '-' }} - {{ job.Salary || '-' }}</text>
					</button>
				</scroll-view>
			</view>
		</view>
		<view v-if="reportModalVisible" class="report-modal-mask" @click="closeReportModal">
			<view class="report-modal" @click.stop>
				<button class="report-modal-close" aria-label="关闭举报窗口" title="关闭" @click="closeReportModal">×</button>
				<iframe class="report-modal-frame" :src="reportModalUrl" title="举报" frameborder="0"></iframe>
			</view>
		</view>
	</view>
</template>

<script>
	import {
		NIM_EVENT,
		getNimInstance,
		getNimLoginError,
		isNimConversationSynced,
		isNimLoggedIn
	} from '../../../services/nim'
	import {
		getAllNimConversations,
		getHistoryConversationsPage,
		normalizeAndSortConversations
	} from '../../../services/conversation'
	import {
		getHistoryChatJobState, getHistoryChatButton, changeHistoryChatJob, getPcHistoryChatJobList
	} from '../../../services/chat-history'
	import { createRequestPayload, hasEnterpriseAuth, requestApi } from '../../../services/request'
	import { getTalentAvatar } from '../../../services/talent-avatar'
	import { maskPhoneNumbers } from '../../../services/mask-phone'
	import PcChatPanel from '../../../components/pc-chat-panel/pc-chat-panel.vue'
	import PcChatHistoryPanel from '../../../components/pc-chat-history-panel/pc-chat-history-panel.vue'

	const DEFAULT_AVATAR = '/static/default_avatar.png'
	const COMPANY_INFORMATION_API = 'Enterprise.BasicInformation.GetById'
	const ENTERPRISE_TOKEN_API = 'Enterprise.Account.GetEnterpriseToken'
	const ENTERPRISE_TOKEN_ERROR_MESSAGE = '发起聊天需升级成为VIP会员，热线:400-672-6607'
	const CONTINUE_CHAT_TEXT = '好久没互动了，我对你简历很感兴趣，快来聊聊~'
	const PC_JOB_LIST_API = 'Chat.Chat.GetJobList'
	const CHAT_SAVE_API = 'Chat.Chat.Save'
	const CHAT_DELETE_API = 'Chat.Chat.Delete'
	const EXPIRED_ROUTE_MESSAGE = '该会话已经过期，请重新在简历页面发起会话!'

	function parseResponseObject(value) {
		if (typeof value === 'string') {
			try { value = JSON.parse(value) } catch (error) { return null }
		}
		return value && typeof value === 'object' && !Array.isArray(value) ? value : null
	}

	function getConversationJobName(response, data, useRouteAccess) {
		const message = parseResponseObject(data.Message !== undefined ? data.Message : response.Message)
		if (useRouteAccess) {
			// Limits 的职位信息位于 Message 中，不使用 GetSingleChat 的顶层取值规则。
			if (message && message.JobName !== undefined && message.JobName !== null) {
				return String(message.JobName).trim()
			}
		}
		// 已有会话的职位名称来自 GetSingleChat；顶层字段同时兼容旧 Limits 返回。
		const value = data.JobName !== undefined ? data.JobName : response.JobName
		if (value !== undefined && value !== null && String(value).trim()) return String(value).trim()
		// 兼容 GetSingleChat 的旧响应将职位信息放在 Message 中。
		return !useRouteAccess && message && message.JobName !== undefined && message.JobName !== null ?
			String(message.JobName).trim() : ''
	}

	export default {
		components: { PcChatPanel, PcChatHistoryPanel },
		data() {
			return {
				companyName: '',
				activeMainTab: 'recent',
				activeMessageTab: 'all',
				// 外部链接可通过 personAccId 指定进入某个人才的实时会话。
				routePersonAccId: '',
				// 保留外链参数兼容；列表缺失时以 Limits 返回值决定后续处理。
				routeMessageExisted: false,
				// 记录调用方是否传入该参数，便于兼容旧外链。
				routeMessageExistedProvided: false,
				routeJobId: '',
				routeResumeId: '',
				selectedId: '',
				openingConversationId: '',
				activeConversationMenuId: '',
				conversationMenuAbove: false,
				updatingPinConversationId: '',
				deletingConversationId: '',
				chatDetail: null,
				historyChatDetail: null,
				isContinuingHistoryChat: false,
				historyJobPickerVisible: false,
				historyJobListLoading: false,
				historyJobListError: '',
				historyJobList: [],
				reportModalVisible: false,
				reportModalUrl: '',
				pageVisible: false,
				// 草稿以会话 ID 隔离，切换会话后仍可恢复，异步发送也不会清空其他会话的草稿。
				conversationDrafts: {},
				rawConversations: [],
				historyConversations: [],
				historyPage: 0,
				hasMoreHistoryConversations: false,
				isLoading: true,
				isHistoryLoading: true,
				isHistoryLoadingMore: false,
				loadError: '',
				historyLoadError: '',
				historyLoadMoreError: '',
				currentTime: Date.now(),
				// 记录加载失败的远程头像 URL；资料更新成新 URL 后会自动重新尝试加载。
				failedAvatarMap: {},
				mainTabs: [{
						key: 'recent',
						label: '最近7天会话'
					},
					{
						key: 'history',
						label: '历史会话'
					}
				],
				messageTabs: [{
						key: 'all',
						label: '全部消息'
					},
					{
						key: 'unread',
						label: '未读消息'
					}
				]
			}
		},
		computed: {
			visibleSelectedId() {
				return this.activeMainTab === 'history'
					? (this.historyChatDetail && this.historyChatDetail.conversationId) || '' : this.selectedId
			},
			activeConversation() {
				if (!this.chatDetail) return null
				return this.conversations.find(item => item.id === this.chatDetail.conversationId)
					|| this.chatDetail.conversation
			},
			/**
			 * “最近7天会话”只是产品标签：这里标准化并展示 SDK 返回的全部会话，
			 * 不按消息时间做七天范围过滤。排序遵循置顶优先、最新消息优先。
			 */
			conversations() {
				return normalizeAndSortConversations(this.rawConversations, this.currentTime)
			},
			unreadTotal() {
				return this.conversations.reduce((total, conversation) => {
					return total + Number(conversation.unreadCount || 0)
				}, 0)
			},
			visibleConversations() {
				if (this.activeMainTab === 'history') return this.historyConversations
				// 未读页签只判断 SDK 会话未读数，全部页签不做任何时间或未读过滤。
				if (this.activeMessageTab === 'unread') {
					return this.conversations.filter(conversation => conversation.unreadCount > 0)
				}
				return this.conversations
			},
			visibleIsLoading() {
				return this.activeMainTab === 'history' ? this.isHistoryLoading : this.isLoading
			},
			visibleLoadError() {
				return this.activeMainTab === 'history' ? this.historyLoadError : this.loadError
			}
		},
		onLoad(options = {}) {
			this._conversationPageAlive = true
			this._companyNameRequestId = 0
			this._historyConversationsLoaded = false
			this._historyConversationsRequested = false
			this._historyConversationRequestId = 0
			this._openConversationRequestId = 0
			this._continueHistoryRequestId = 0
			this._routeConversationPromise = null
			this._routeConversationOpened = false
			this._expiredRouteNoticePending = false
			this._enterpriseTokenChecked = false
			this._enterpriseTokenDenied = false
			this._enterpriseTokenErrorRedirected = false
			this._enterpriseTokenCheckPromise = null
			// uni-app 会把 URL 查询参数传给 onLoad；兼容大小写，方便外部链接传参。
			this.routePersonAccId = String(options.personAccId || options.PersonAccId || '').trim()
			const messageExistedOption = options.messageExisted === undefined
				? options.MessageExisted : options.messageExisted
			this.routeMessageExistedProvided = messageExistedOption !== undefined
			this.routeMessageExisted = ['true', '1'].includes(String(messageExistedOption).trim().toLowerCase())
			this.routeJobId = String(options.jobId || options.JobId || '').trim()
			this.routeResumeId = String(options.resumeId || options.ResumeId || '').trim()
			this.bindConversationEvents()
		},
		onShow() {
			this.pageVisible = true
			const isLoggedIn = typeof hasEnterpriseAuth === 'function' && hasEnterpriseAuth()
			if (!isLoggedIn) return this.loadVisiblePageData()

			return this.checkEnterpriseToken().then(canChat => {
				if (!this._conversationPageAlive || !this.pageVisible) return
				if (!canChat) return this.redirectEnterpriseTokenError()
				this.loadVisiblePageData()
			})
		},
		onHide() {
			this.pageVisible = false
			this.closeConversationMenu()
			if (this._routeConversationPromise) this._routeConversationRetryAfterHide = true
			this.cancelOpeningConversation()
			this.cancelContinueHistory()
		},
		onUnload() {
			this._conversationPageAlive = false
			this.closeConversationMenu()
			this.pageVisible = false
			this.reportModalVisible = false
			this.reportModalUrl = ''
			this.cancelOpeningConversation()
			this.cancelContinueHistory()
			this.unbindConversationEvents()
			if (this._conversationRefreshTimer) clearTimeout(this._conversationRefreshTimer)
		},
		methods: {
			loadVisiblePageData() {
				if (!this._conversationPageAlive || !this.pageVisible) return
				this.loadCompanyName()
				this.showExpiredRouteNotice()
				// 页面恢复显示时主动刷新，覆盖页面隐藏期间发生的会话变化。
				this.currentTime = Date.now()
				if (this.routePersonAccId) this.openRouteConversationAfterLoad()
				else this.loadConversations()
			},
			async checkEnterpriseToken() {
				if (this._enterpriseTokenDenied) return false
				const isLoggedIn = typeof hasEnterpriseAuth === 'function' && hasEnterpriseAuth()
				if (this._enterpriseTokenChecked || !isLoggedIn) return true
				if (this._enterpriseTokenCheckPromise) return this._enterpriseTokenCheckPromise

				const checkPromise = (async () => {
					try {
						const response = await requestApi({ Name: ENTERPRISE_TOKEN_API })
						if (!this._conversationPageAlive) return false
						const data = parseResponseObject(response && response.Data)
						if ((response && response.IsSuccessed === false) || (data && data.IsSuccessed === false)) {
							this._enterpriseTokenDenied = true
							return false
						}
						this._enterpriseTokenChecked = true
					} catch (error) {
						console.error('[PC Chat] 获取企业聊天权限失败', error)
					} finally {
						this._enterpriseTokenCheckPromise = null
					}
					return true
				})()
				this._enterpriseTokenCheckPromise = checkPromise
				return checkPromise
			},
			redirectEnterpriseTokenError() {
				if (!this._enterpriseTokenDenied || this._enterpriseTokenErrorRedirected) return false
				const redirected = this.redirectToRouteError(ENTERPRISE_TOKEN_ERROR_MESSAGE, '立即升级')
				if (redirected) this._enterpriseTokenErrorRedirected = true
				return redirected
			},
			// 历史列表滚动到底部时请求下一页；最近会话仍沿用原有滚动行为。
			handleConversationListScroll(event) {
				this.closeConversationMenu()
				if (this.activeMainTab !== 'history' || !this.hasMoreHistoryConversations || this.isHistoryLoadingMore) {
					return
				}

				// uni-app 的滚动事件可能只提供 detail.scrollTop，容器尺寸从 ref 读取。
				const eventElement = event && (event.currentTarget || event.target)
				const listRef = this.$refs && this.$refs.conversationList
				const listElement = listRef && (listRef.$el || listRef)
				const element = eventElement && Number(eventElement.clientHeight) > 0
					? eventElement : listElement
				const detail = event && event.detail
				const scrollTop = Number(detail && detail.scrollTop !== undefined
					? detail.scrollTop : element && element.scrollTop)
				const clientHeight = Number(element && element.clientHeight)
				const scrollHeight = Number(element && element.scrollHeight)
				if (clientHeight > 0 && scrollTop + clientHeight >= scrollHeight - 24) {
					return this.loadMoreHistoryConversations()
				}
			},
			async loadMoreHistoryConversations() {
				if (this.activeMainTab !== 'history' || !this.hasMoreHistoryConversations ||
					!this._historyConversationsLoaded) return
				if (this._historyConversationLoadMorePromise) return this._historyConversationLoadMorePromise

				const nextPage = this.historyPage + 1
				const requestId = this._historyConversationRequestId
				this.isHistoryLoadingMore = true
				this.historyLoadMoreError = ''
				this._historyConversationLoadMorePromise = getHistoryConversationsPage(nextPage)
					.then(conversationList => {
						if (!this._conversationPageAlive || requestId !== this._historyConversationRequestId) return
						if (!conversationList.length) {
							this.hasMoreHistoryConversations = false
							return
						}

						// 接口按页返回；合并时按人才 Accid 去重，防止相邻页重复项。
						const knownTargetIds = new Set(this.historyConversations.map(item => String(item.targetId)))
						const newConversations = conversationList.filter(item => {
							const targetId = String(item.targetId || '')
							if (!targetId || knownTargetIds.has(targetId)) return false
							knownTargetIds.add(targetId)
							return true
						})
						this.historyConversations = this.historyConversations.concat(newConversations)
						this.historyPage = nextPage
						this.hasMoreHistoryConversations = true
					})
					.catch(error => {
						if (!this._conversationPageAlive || requestId !== this._historyConversationRequestId) return
						console.error('[NIM] PC 端加载更多历史会话失败', error)
						this.historyLoadMoreError = error && error.message ? error.message : '历史会话加载失败'
					})
					.finally(() => {
						if (requestId === this._historyConversationRequestId) {
							if (this._conversationPageAlive) this.isHistoryLoadingMore = false
							this._historyConversationLoadMorePromise = null
						}
					})

				return this._historyConversationLoadMorePromise
			},
			singleLinePreview(message) {
				return String(message || '').replace(/\s+/g, ' ').trim()
			},
			confirmLogout() {
				uni.showModal({
					title: '退出登录',
					content: '确定退出登录吗？',
					confirmText: '退出登录',
					confirmColor: '#f37324',
					success: result => {
						if (result.confirm && typeof window !== 'undefined') {
							window.location.href = 'http://www.texhr.cn/ehr/loginout/'
						}
					}
				})
			},
			async loadCompanyName() {
				const requestId = ++this._companyNameRequestId
				this.companyName = ''
				try {
					// 取与网关外层一致的企业鉴权，接口还要求在 Content 中传入这些字段。
					const auth = createRequestPayload({ Name: COMPANY_INFORMATION_API })
					const response = await requestApi({
						Name: COMPANY_INFORMATION_API,
						Content: { EnterpriseId: String(auth.EnterpriseId), AccountToken: auth.Token,
							EnterpriseType: String(auth.EnterpriseType) }
					})
					if (!response || response.Code === undefined || Number(response.Code) !== 0) return
					let data = response.Data
					if (typeof data === 'string') data = JSON.parse(data)
					if (!data || typeof data !== 'object' || Array.isArray(data)
						|| (data.Code !== undefined && Number(data.Code) !== 0)) return
					if (this._conversationPageAlive && this.pageVisible && requestId === this._companyNameRequestId) {
						this.companyName = typeof data.CompanyName === 'string' ? data.CompanyName.trim() : ''
					}
				} catch (error) {
					console.error('[PC Chat] 获取企业名称失败', error)
				}
			},
			openConversationMenu(conversation) {
				if (this.activeMainTab !== 'recent' || !conversation || conversation.type !== 1
					|| this.updatingPinConversationId || this.deletingConversationId) return
				this.conversationMenuAbove = false
				this.activeConversationMenuId = conversation.id
				// 菜单渲染后测量实际占用空间，避免滚动容器裁切。
				this.$nextTick(() => {
					if (this.activeConversationMenuId !== conversation.id) return
					const listRef = this.$refs && this.$refs.conversationList
					let list = listRef && (listRef.$el || listRef)
					if ((!list || typeof list.querySelector !== 'function') && typeof document !== 'undefined') {
						list = document.querySelector('.conversation-list')
					}
					if (!list || typeof list.querySelector !== 'function') return
					const row = list.querySelector('.conversation-item--menu-open')
					const menu = row && row.querySelector('.conversation-action-menu')
					if (!row || !menu) return
					const listRect = list.getBoundingClientRect()
					const rowRect = row.getBoundingClientRect()
					const menuRect = menu.getBoundingClientRect()
					const availableBelow = listRect.bottom - menuRect.top
					const availableAbove = rowRect.top + 16 - listRect.top
					this.conversationMenuAbove = availableBelow < menuRect.height && availableAbove > availableBelow
				})
			},
			closeConversationMenu(conversation) {
				if (!conversation || this.activeConversationMenuId === conversation.id) this.activeConversationMenuId = ''
			},
			async toggleConversationPin(conversation) {
				if (!this._conversationPageAlive || !this.pageVisible || this.activeMainTab !== 'recent'
					|| !conversation || conversation.isHistory || conversation.type !== 1 || !conversation.id
					|| this.updatingPinConversationId || this.deletingConversationId) return
				if (!isNimLoggedIn()) {
					return
				}
				const nim = getNimInstance()
				const loginService = nim && nim.V2NIMLoginService
				// 企业端账号方向与 selectConversation 一致，不能照搬个人端列表的账号顺序。
				const enterpriseAccId = loginService && typeof loginService.getLoginUser === 'function'
					? String(loginService.getLoginUser() || '').trim() : ''
				const personAccId = String(conversation.targetId || '').trim()
				if (!enterpriseAccId || !personAccId) {
					uni.showToast({ title: '未获取到会话账号信息', icon: 'none' })
					return
				}
				const conversationId = conversation.id
				const isPinned = !conversation.stickTop
				let saved = false
				let toastTitle = ''
				this.updatingPinConversationId = conversationId
				this.closeConversationMenu()
				try {
					// 复用 pc-chat-panel 的保存规则：先写业务状态，成功后再同步云信置顶。
					const response = await requestApi({ Name: CHAT_SAVE_API, Content: {
						PersonAccId: personAccId, EnterpriseAccId: enterpriseAccId, IsTop: isPinned
					} })
					const responseCode = response && response.Code !== undefined ? Number(response.Code) : NaN
					if (responseCode !== 0) {
						if (responseCode === 4400002) throw new Error('置顶数量已达上限')
						throw new Error(`更新置顶状态失败，业务错误码：${response && response.Code !== undefined ? response.Code : 'unknown'}`)
					}
					let data = response.Data
					if (typeof data === 'string') {
						try { data = data.trim() ? JSON.parse(data) : {} }
						catch (error) { throw new Error('保存会话接口返回的数据格式不正确') }
					}
					data = data === undefined || data === null ? {} : data
					if (typeof data !== 'object' || Array.isArray(data)) throw new Error('保存会话接口返回的数据格式不正确')
					if (data.Code !== undefined && Number(data.Code) !== 0) {
						if (Number(data.Code) === 4400002) throw new Error('置顶数量已达上限')
						throw new Error(`更新置顶状态失败，数据错误码：${data.Code}`)
					}
					saved = true
					if (!isNimLoggedIn() || String(loginService.getLoginUser() || '').trim() !== enterpriseAccId) {
						throw new Error('聊天账号已切换')
					}
					// 直接复用面板 pin-changed 的页面处理，保留时间、未读数、草稿并同步排序。
					this.handleConversationPinChanged({ conversationId, isPinned })
					const conversationService = nim.V2NIMLocalConversationService
					if (!conversationService || typeof conversationService.stickTopConversation !== 'function') {
						throw new Error('当前网易云信 SDK 不支持会话置顶')
					}
					await conversationService.stickTopConversation(conversationId, isPinned)
					toastTitle = isPinned ? '会话已置顶' : '已取消置顶'
				} catch (error) {
					toastTitle = saved ? '状态已保存，会话列表同步失败' : error && error.message ? error.message : '更新置顶状态失败'
					console.error('[PC Chat] 列表更新会话置顶状态失败', error)
				} finally {
					this.updatingPinConversationId = ''
				}
				if (this._conversationPageAlive && this.pageVisible && toastTitle) uni.showToast({ title: toastTitle, icon: 'none' })
			},
			confirmDeleteConversation(conversation) {
				if (!this._conversationPageAlive || !this.pageVisible || this.activeMainTab !== 'recent'
					|| !conversation || conversation.isHistory || conversation.type !== 1 || !conversation.id
					|| this.deletingConversationId || this.updatingPinConversationId) return
				this.closeConversationMenu()
				// 复用手机端列表的删除确认交互，确认后才调用业务和云信删除。
				uni.showModal({
					title: '提示', content: '确认删除该条会话所有聊天记录吗？',
					confirmText: '确认删除', confirmColor: '#ff5a00',
					success: result => { if (result.confirm) this.deleteConversation(conversation) }
				})
			},
			async deleteConversation(conversation) {
				if (!this._conversationPageAlive || !this.pageVisible || this.activeMainTab !== 'recent'
					|| !conversation || conversation.isHistory || conversation.type !== 1 || !conversation.id
					|| this.deletingConversationId || this.updatingPinConversationId) return
				if (!isNimLoggedIn()) {
					return
				}
				this.closeConversationMenu()
				this.deletingConversationId = conversation.id
				uni.showLoading({ title: '删除中', mask: true })
				try {
					// 复用当前页已有的企业端删除流程；列表删除额外清空云端历史，不弹过期提示。
					const personAccId = String(conversation.targetId || '').trim()
					const deleted = await this.deleteExpiredRouteConversation(personAccId, {
						conversationId: conversation.id, clearHistory: true, showExpiredNotice: false
					})
					if (deleted && this._conversationPageAlive && this.pageVisible) {
						if (this.routePersonAccId && this.routePersonAccId === personAccId) {
							// 删除外链指定的会话后清除参数，避免刷新时再次打开该会话。
							uni.redirectTo({ url: '/pages/ehr/pc/chat' })
						} else {
							uni.showToast({ title: '会话已删除', icon: 'none' })
						}
					}
				} finally {
					uni.hideLoading()
					this.deletingConversationId = ''
				}
			},
			bindConversationEvents() {
				// SDK 单例已把原生监听转成 uni 全局事件；页面只负责订阅和在卸载时解绑。
				uni.$on(NIM_EVENT.LOGIN_STATUS, this.handleLoginStatus)
				uni.$on(NIM_EVENT.LOGIN_FAILED, this.handleNimLoginFailed)
				uni.$on(NIM_EVENT.CONVERSATION_SYNC_STARTED, this.handleConversationSyncStarted)
				uni.$on(NIM_EVENT.CONVERSATION_SYNC_FINISHED, this.handleConversationSyncFinished)
				uni.$on(NIM_EVENT.CONVERSATION_SYNC_FAILED, this.handleConversationLoadFailed)
				uni.$on(NIM_EVENT.CONVERSATION_CREATED, this.handleConversationCreated)
				uni.$on(NIM_EVENT.CONVERSATION_CHANGED, this.handleConversationChanged)
				uni.$on(NIM_EVENT.CONVERSATION_DELETED, this.handleConversationDeleted)
				uni.$on(NIM_EVENT.TOTAL_UNREAD_COUNT_CHANGED, this.scheduleConversationReload)
				uni.$on(NIM_EVENT.MESSAGE_RECEIVED, this.scheduleConversationReload)
				uni.$on(NIM_EVENT.P2P_READ_RECEIPTS, this.scheduleConversationReload)
			},
			unbindConversationEvents() {
				uni.$off(NIM_EVENT.LOGIN_STATUS, this.handleLoginStatus)
				uni.$off(NIM_EVENT.LOGIN_FAILED, this.handleNimLoginFailed)
				uni.$off(NIM_EVENT.CONVERSATION_SYNC_STARTED, this.handleConversationSyncStarted)
				uni.$off(NIM_EVENT.CONVERSATION_SYNC_FINISHED, this.handleConversationSyncFinished)
				uni.$off(NIM_EVENT.CONVERSATION_SYNC_FAILED, this.handleConversationLoadFailed)
				uni.$off(NIM_EVENT.CONVERSATION_CREATED, this.handleConversationCreated)
				uni.$off(NIM_EVENT.CONVERSATION_CHANGED, this.handleConversationChanged)
				uni.$off(NIM_EVENT.CONVERSATION_DELETED, this.handleConversationDeleted)
				uni.$off(NIM_EVENT.TOTAL_UNREAD_COUNT_CHANGED, this.scheduleConversationReload)
				uni.$off(NIM_EVENT.MESSAGE_RECEIVED, this.scheduleConversationReload)
				uni.$off(NIM_EVENT.P2P_READ_RECEIPTS, this.scheduleConversationReload)
			},
			handleLoginStatus(status) {
				if (status !== 1) return
				this.scheduleConversationReload()
				if (this._historyConversationsRequested) this.loadHistoryConversations()
				// 已同步时可以直接打开；首次登录仍由会话同步完成事件触发。
				this.openRouteConversationAfterLoad()
			},
			handleNimLoginFailed(error) {
				this.handleConversationLoadFailed(error)
				if (!this._historyConversationsRequested || this._historyConversationsLoaded) return
				this.isHistoryLoading = false
				this.historyLoadError = error && (error.message || error.desc)
					? error.message || error.desc
					: '历史会话加载失败'
			},
			handleConversationSyncStarted() {
				if (!this.rawConversations.length) this.isLoading = true
			},
			handleConversationSyncFinished() {
				// 先发起同步后的列表查询，外链逻辑复用并等待同一个加载 Promise。
				this.loadConversations()
				this.openRouteConversationAfterLoad()
			},
			handleConversationLoadFailed(error) {
				this.isLoading = false
				this.loadError = error && (error.message || error.desc)
					? error.message || error.desc
					: '会话加载失败'
			},
			handleConversationCreated(conversation) {
				this.upsertConversations([conversation])
				// 完整刷新会同时从网易云获取新会话用户的昵称与头像。
				this.scheduleConversationReload()
			},
			handleConversationChanged(conversationList) {
				this.upsertConversations(conversationList)
				// 更新消息摘要、未读数后再次补齐最新用户资料。
				this.scheduleConversationReload()
			},
			handleConversationDeleted(conversationIds) {
				const deletedIdSet = new Set((Array.isArray(conversationIds) ? conversationIds : [])
					.map(conversationId => String(conversationId)))
				this.rawConversations = this.rawConversations.filter(conversation => {
					return !deletedIdSet.has(String(conversation.conversationId))
				})
				if (deletedIdSet.has(String(this.activeConversationMenuId))) this.closeConversationMenu()
				if (deletedIdSet.has(String(this.selectedId))) {
					this.selectedId = ''
					this.chatDetail = null
				}
				if (deletedIdSet.has(String(this.openingConversationId))) this.cancelOpeningConversation()
				if (this._conversationLoadPromise) this._conversationReloadPending = true
			},
			upsertConversations(conversationList) {
				if (!Array.isArray(conversationList) || !conversationList.length) return

				const conversationMap = new Map(this.rawConversations.map(conversation => [
					String(conversation.conversationId),
					conversation
				]))
				conversationList.forEach(conversation => {
					if (!conversation || !conversation.conversationId) return
					const conversationId = String(conversation.conversationId)
					const previous = conversationMap.get(conversationId) || {}
					conversationMap.set(conversationId, {
						...previous,
						...conversation,
						// 事件对象资料为空时保留上次从 V2NIMUserService 获取的展示信息。
						name: conversation.name || previous.name,
						avatar: conversation.avatar || previous.avatar
					})
				})

				this.currentTime = Date.now()
				this.rawConversations = Array.from(conversationMap.values())
			},
			scheduleConversationReload() {
				if (!this._conversationPageAlive) return
				if (this._conversationRefreshTimer) clearTimeout(this._conversationRefreshTimer)
				// 合并同批消息触发的多个 SDK 通知，避免重复分页和重复拉取用户资料。
				this._conversationRefreshTimer = setTimeout(() => {
					this._conversationRefreshTimer = null
					this.loadConversations()
				}, 80)
			},
			async loadConversations() {
				if (!this._conversationPageAlive) return
				if (!isNimLoggedIn()) {
					const loginError = getNimLoginError()
					if (loginError) {
						this.handleConversationLoadFailed(loginError)
						return
					}
					// App.vue 正在异步登录，等待本地会话同步完成后实际加载。
					this.isLoading = !this.rawConversations.length
					return
				}
				if (!isNimConversationSynced()) {
					this.isLoading = !this.rawConversations.length
					return
				}
				if (this._conversationLoadPromise) {
					this._conversationReloadPending = true
					return this._conversationLoadPromise
				}

				this.isLoading = !this.rawConversations.length
				this.loadError = ''
				// getAllNimConversations 会拉完全部分页，并批量获取 P2P 对方的网易云用户资料。
				this._conversationLoadPromise = getAllNimConversations()
					.then(conversationList => {
						if (!this._conversationPageAlive || !isNimConversationSynced()) return
						this.currentTime = Date.now()
						this.rawConversations = conversationList
					})
					.catch(error => {
						if (!this._conversationPageAlive) return
						console.error('[NIM] PC 端获取会话列表失败', error)
						this.handleConversationLoadFailed(error)
					})
					.finally(() => {
						if (this._conversationPageAlive) this.isLoading = false
						this._conversationLoadPromise = null
						if (this._conversationReloadPending && this._conversationPageAlive) {
							this._conversationReloadPending = false
							return this.loadConversations()
						}
					})

				return this._conversationLoadPromise
			},
			async openRouteConversationAfterLoad() {
				if (!this.routePersonAccId || !this._conversationPageAlive || !this.pageVisible
					|| !isNimConversationSynced() || this._routeConversationOpened || this._routeConversationPromise) return

				// 云信同步成功后，再等完整列表加载完成，才执行会话查找及后续逻辑。
				this._routeConversationRetryAfterHide = false
				this._routeConversationPromise = Promise.resolve(this._conversationLoadPromise || this.loadConversations())
					.then(async () => {
						// 列表加载失败时不能把“未加载到”当成“不存在”，尤其不能误删旧会话。
						if (!this._conversationPageAlive || !this.pageVisible || !isNimConversationSynced()
							|| this.loadError || this._routeConversationOpened) return
						this.activeMainTab = 'recent'
						this.activeMessageTab = 'all'

						const targetId = this.routePersonAccId
						const existing = this.conversations.find(conversation => conversation.type === 1
							&& String(conversation.targetId || '').trim() === targetId)
						// 列表没有该人才时，先用职位和简历请求 Limits，再决定错误、创建或删除。
						const conversation = existing || this.createRouteConversation(targetId)
						if (!conversation) return
						return this.selectConversation(conversation, {
							// 外链同时提供职位和简历时，优先用于本次自动打开的会话。
							useRouteIds: Boolean(this.routeJobId && this.routeResumeId),
							// 已有会话沿用 GetSingleChat；列表缺失时不再由 messageExisted 决定分支。
							useRouteAccess: !existing
						}).then(() => {
							if (this.chatDetail && this.chatDetail.conversationId === conversation.id) {
								this._routeConversationOpened = true
								// 云信创建事件到达前先把新会话加入列表，保证选中状态可见。
								if (!existing) this.upsertConversations([conversation])
							}
						})
					})
					.catch(error => {
						if (this._conversationPageAlive && this.pageVisible) {
							console.warn('[NIM] 自动打开指定会话失败', error)
						}
					})
					.finally(() => {
						this._routeConversationPromise = null
						if (this._routeConversationRetryAfterHide && this._conversationPageAlive
							&& this.pageVisible && !this._routeConversationOpened) {
							this.openRouteConversationAfterLoad()
						}
					})
				return this._routeConversationPromise
			},
			async deleteExpiredRouteBusinessConversation(personAccId) {
				if (!this._conversationPageAlive || !this.pageVisible || !isNimLoggedIn()) return false
				try {
					// 接口需要双方云信账号；企业账号取自当前登录信息，不操作云信会话。
					const nim = getNimInstance()
					const loginService = nim && nim.V2NIMLoginService
					const enterpriseAccId = loginService && typeof loginService.getLoginUser === 'function'
						? String(loginService.getLoginUser() || '').trim() : ''
					if (!enterpriseAccId || !personAccId) throw new Error('未获取到会话账号信息')
					const response = await requestApi({
						Name: CHAT_DELETE_API,
						Content: { EnterpriseAccId: enterpriseAccId, PersonAccId: personAccId }
					})
					if (!response || response.Code === undefined || Number(response.Code) !== 0) {
						const code = response && response.Code !== undefined ? response.Code : 'unknown'
						throw new Error(`删除过期会话失败，业务错误码：${code}`)
					}
					let data = response.Data
					if (data === undefined || data === null || data === '') data = {}
					if (typeof data === 'string') data = data.trim() ? JSON.parse(data) : {}
					if (!data || typeof data !== 'object' || Array.isArray(data)) {
						throw new Error('删除会话接口返回的数据格式不正确')
					}
					if (data.Code !== undefined && Number(data.Code) !== 0) {
						throw new Error(`删除过期会话失败，数据错误码：${data.Code}`)
					}
					if (this._conversationPageAlive) {
						// 页面隐藏期间完成删除时，返回页面再显示过期提示。
						this._expiredRouteNoticePending = true
						this.showExpiredRouteNotice()
					}
					return true
				} catch (error) {
					if (this._conversationPageAlive && this.pageVisible) {
						uni.showToast({ title: error && error.message ? error.message : '删除过期会话失败', icon: 'none' })
					}
					return false
				}
			},
			async deleteExpiredRouteConversation(personAccId, options = {}) {
				if (!this._conversationPageAlive || !this.pageVisible || !isNimLoggedIn()) return false
				let businessDeleted = false
				let historyCleared = false
				try {
					const nim = getNimInstance()
					const loginService = nim && nim.V2NIMLoginService
					const enterpriseAccId = loginService && typeof loginService.getLoginUser === 'function'
						? String(loginService.getLoginUser() || '').trim() : ''
					if (!enterpriseAccId || !personAccId) throw new Error('未获取到会话账号信息')
					// 删除必须使用 SDK 生成的完整 P2P ID，不能使用临时展示会话的账号兜底 ID。
					const util = nim.V2NIMConversationIdUtil
					const conversationId = util && typeof util.p2pConversationId === 'function'
						? String(util.p2pConversationId(personAccId) || '').trim() : ''
					if (!conversationId) throw new Error('未获取到网易云会话 ID，请重试')
					if (options.conversationId && String(options.conversationId) !== conversationId) {
						throw new Error('会话账号与所选人才不一致，请刷新后重试')
					}
					const conversationService = nim.V2NIMLocalConversationService
					if (!conversationService || typeof conversationService.deleteConversation !== 'function') {
						throw new Error('当前聊天服务不支持删除会话')
					}
					const messageService = nim.V2NIMMessageService
					if (options.clearHistory && (!messageService || typeof messageService.clearHistoryMessage !== 'function')) {
						throw new Error('当前聊天服务不支持清空历史消息')
					}
					if (typeof conversationService.getStickTopConversationList !== 'function') {
						throw new Error('当前聊天服务不支持查询置顶会话')
					}
					// 主列表没有该人才时仍查询云信置顶列表；查询失败则停止，避免遗留置顶记录。
					const pinnedList = await conversationService.getStickTopConversationList()
					if (!Array.isArray(pinnedList)) throw new Error('查询会话置顶状态失败，请重试')
					const isPinned = pinnedList.some(item => {
						const id = item && (item.conversationId || item.id)
						return String(id || '').trim() === conversationId
					})
					if (isPinned && typeof conversationService.stickTopConversation !== 'function') {
						throw new Error('当前聊天服务不支持取消置顶')
					}
					// 等待期间若页面已离开或账号改变，不再发起业务删除。
					if (!this._conversationPageAlive || !this.pageVisible || !isNimLoggedIn()
						|| String(loginService.getLoginUser() || '').trim() !== enterpriseAccId) return false
					// 文档 2268：企业端用登录企业账号和 URL 人才账号删除业务会话，不传职位/简历 ID。
					const response = await requestApi({
						Name: CHAT_DELETE_API,
						Content: { EnterpriseAccId: enterpriseAccId, PersonAccId: personAccId }
					})
					if (!response || Number(response.Code) !== 0) {
						const code = response && response.Code !== undefined ? response.Code : 'unknown'
						throw new Error(`删除过期会话失败，业务错误码：${code}`)
					}
					let data = response.Data
					if (data === undefined || data === null || data === '') data = {}
					if (typeof data === 'string') data = data.trim() ? JSON.parse(data) : {}
					if (!data || typeof data !== 'object' || Array.isArray(data)) {
						throw new Error('删除会话接口返回的数据格式不正确')
					}
					if (data.Code !== undefined && Number(data.Code) !== 0) {
						throw new Error(`删除过期会话失败，数据错误码：${data.Code}`)
					}
					businessDeleted = true

					// 业务成功后即使页面隐藏，也完成云信同步；账号切换时不操作新账号的 SDK 会话。
					if (!isNimLoggedIn() || String(loginService.getLoginUser() || '').trim() !== enterpriseAccId) {
						throw new Error('聊天账号已切换')
					}
					// 网易云置顶会话先取消置顶，再删除会话；true 表示同时清除本地消息缓存。
					if (isPinned) {
						await conversationService.stickTopConversation(conversationId, false)
						this.handleConversationPinChanged({ conversationId, isPinned: false })
					}
					// 列表删除沿用 person/m/list.vue：清空历史消息后再移除本地会话。
					if (options.clearHistory) {
						await messageService.clearHistoryMessage({ conversationId })
						historyCleared = true
					}
					await conversationService.deleteConversation(conversationId, true)
					if (this._conversationPageAlive) {
						this.handleConversationDeleted([conversationId])
						// 隐藏期间完成清理时，回到页面再展示提示，不重复删除或打开过期聊天。
						if (options.showExpiredNotice !== false) {
							this._expiredRouteNoticePending = true
							this.showExpiredRouteNotice()
						}
					}
					return true
				} catch (error) {
					if (this._conversationPageAlive && this.pageVisible) {
						uni.showToast({
							title: businessDeleted ? (options.clearHistory && !historyCleared
								? '业务会话已删除，网易云历史消息清理失败' : '业务会话已删除，网易云会话同步失败，请重试')
								: (error && error.message ? error.message : '删除过期会话失败'),
							icon: 'none'
						})
					}
					return false
				}
			},
			showExpiredRouteNotice() {
				if (!this._conversationPageAlive || !this.pageVisible || !this._expiredRouteNoticePending) return
				this._expiredRouteNoticePending = false
				uni.showModal({
					title: '提示', content: EXPIRED_ROUTE_MESSAGE, showCancel: false, confirmText: '确定',
					success: result => {
						if (!result || !result.confirm || !this._conversationPageAlive) return
						if (!this.pageVisible) {
							// 页面隐藏时不触发跳转，回到页面后重新提示。
							this._expiredRouteNoticePending = true
							return
						}
						// 清除外链参数，避免刷新后重复处理已删除的过期会话。
						uni.redirectTo({ url: '/pages/ehr/pc/chat' })
					}
				})
			},
			redirectToRouteError(message, stepName = '') {
				if (!this._conversationPageAlive || !this.pageVisible) return false
				this._routeConversationOpened = true
				const action = String(stepName || '').trim()
				uni.redirectTo({
					url: `/pages/ehr/pc/error?tips=${encodeURIComponent(String(message || ''))}`
						+ (action ? `&stepName=${encodeURIComponent(action)}` : ''),
					fail: () => {
						if (!this._conversationPageAlive) return
						this._routeConversationOpened = false
						uni.showToast({ title: '打开提示页面失败，请重试', icon: 'none' })
					}
				})
				return true
			},
			createRouteConversation(personAccId) {
				if (!personAccId) return null
				let conversationId = ''
				try {
					const util = getNimInstance().V2NIMConversationIdUtil
					if (util && typeof util.p2pConversationId === 'function') {
						conversationId = String(util.p2pConversationId(personAccId) || '').trim()
					}
				} catch (error) {
					// SDK 工具短暂不可用时保留账号作为兜底 ID，登录完成后仍可重试加载。
				}
				if (!conversationId) conversationId = personAccId
				return {
					id: conversationId,
					conversationId,
					targetId: personAccId,
					type: 1,
					name: personAccId,
					avatar: DEFAULT_AVATAR,
					message: '暂无消息',
					time: '',
					stickTop: false,
					mute: false,
					unreadCount: 0,
					unreadText: '0'
				}
			},
			async loadHistoryConversations() {
				if (!this._conversationPageAlive || !this._historyConversationsRequested || this._historyConversationsLoaded) return
				if (!isNimLoggedIn()) {
					const loginError = getNimLoginError()
					if (loginError) {
						this.handleNimLoginFailed(loginError)
						return
					}
					this.isHistoryLoading = !this.historyConversations.length
					return
				}
				if (this._historyConversationLoadPromise) return this._historyConversationLoadPromise

				this.isHistoryLoading = !this.historyConversations.length
				this.historyLoadError = ''
				const requestId = this._historyConversationRequestId
				// PC 端按接口页码逐页读取，避免一次请求和渲染全部历史会话。
				this._historyConversationLoadPromise = getHistoryConversationsPage(1)
					.then(conversationList => {
						if (!this._conversationPageAlive || requestId !== this._historyConversationRequestId) return
						this.historyConversations = conversationList
						this.historyPage = conversationList.length ? 1 : 0
						this.hasMoreHistoryConversations = conversationList.length > 0
						this.historyLoadMoreError = ''
						this._historyConversationsLoaded = true
					})
					.catch(error => {
						if (!this._conversationPageAlive || requestId !== this._historyConversationRequestId) return
						console.error('[NIM] PC 端获取历史会话列表失败', error)
						this.historyLoadError = error && error.message ? error.message : '历史会话加载失败'
					})
					.finally(() => {
						if (requestId === this._historyConversationRequestId) {
							if (this._conversationPageAlive) this.isHistoryLoading = false
							this._historyConversationLoadPromise = null
						}
					})

				return this._historyConversationLoadPromise
			},
			retryVisibleConversations() {
				return this.activeMainTab === 'history' ? this.requestHistoryConversations() : this.loadConversations()
			},
			requestHistoryConversations() {
				if (!this._conversationPageAlive) return
				this._historyConversationsRequested = true
				this._historyConversationsLoaded = false
				this._historyConversationRequestId += 1
				this._historyConversationLoadPromise = null
				this._historyConversationLoadMorePromise = null
				this.historyConversations = []
				this.historyPage = 0
				this.hasMoreHistoryConversations = false
				this.isHistoryLoadingMore = false
				this.historyLoadError = ''
				this.historyLoadMoreError = ''
				return this.loadHistoryConversations()
			},
			getConversationAvatar(conversation) {
			const avatar = conversation && conversation.avatar ? conversation.avatar : ''
			const fallback = getTalentAvatar(conversation)
			return !avatar || avatar === DEFAULT_AVATAR || this.failedAvatarMap[conversation.id] === avatar ? fallback : avatar
			},
			handleAvatarError(conversation) {
			if (!conversation || !conversation.id || !conversation.avatar ||
				conversation.avatar === getTalentAvatar(conversation)) return
				this.$set(this.failedAvatarMap, conversation.id, conversation.avatar)
			},
			cancelOpeningConversation() {
				// 无需取消底层网络请求：递增序号即可让旧响应在切换、隐藏或卸载后失效。
				this._openConversationRequestId += 1
				this.openingConversationId = ''
			},
			handleInitialAccessConsumed(conversationId) {
				// 首次 Limits 响应只允许一个面板实例消费；切换页签重新挂载时必须重新请求，
				// 避免把旧职位/简历的权限结果误用到同一人才的新会话状态。
				if (this.chatDetail && this.chatDetail.conversationId === conversationId
					&& this.chatDetail.initialAccess) {
					this.$set(this.chatDetail, 'initialAccess', null)
				}
			},
			cancelContinueHistory() {
				this._continueHistoryRequestId = (this._continueHistoryRequestId || 0) + 1
				this.isContinuingHistoryChat = false
				this.cancelHistoryJobPicker()
			},
			cancelHistoryJobPicker() {
				this.historyJobPickerVisible = false
				this._historyJobListRequestId = (this._historyJobListRequestId || 0) + 1
				this.historyJobListLoading = false
				const resolve = this._historyJobPickerResolve
				this._historyJobPickerResolve = null
				if (resolve) resolve(null)
			},
			chooseHistoryJob() {
				return new Promise(resolve => {
					this._historyJobPickerResolve = resolve
					this._historyJobPickerNoJobs = false
					this.historyJobPickerVisible = true
					this.historyJobList = []
					this.historyJobListError = ''
					this.loadHistoryJobList()
				})
			},
			async loadHistoryJobList() {
				if (!this._conversationPageAlive || !this.historyJobPickerVisible || this.historyJobListLoading) return
				const requestId = this._historyJobListRequestId = (this._historyJobListRequestId || 0) + 1
				this.historyJobListLoading = true
				this.historyJobListError = ''
				try {
					// 与实时聊天组件完全一致：请求企业当前发布中的首批 50 个职位。
					let jobs
					if (typeof getPcHistoryChatJobList === 'function') jobs = await getPcHistoryChatJobList()
					else {
						// 保留页面层兜底，便于旧构建缓存未包含服务方法时仍能完成职位切换。
						const response = await requestApi({ Name: PC_JOB_LIST_API, Content: { Start: 0, pageSize: 50 } })
						if (!response || Number(response.Code) !== 0) throw new Error('获取职位列表失败')
						let data = response.Data
						if (typeof data === 'string') data = JSON.parse(data)
						const rows = data && Array.isArray(data.Rows) ? data.Rows : data && Array.isArray(data.List) ? data.List : []
						jobs = rows.map((row, index) => row && row.JobId ? { ...row, JobId: String(row.JobId), key: `job-${row.JobId}-${index}` } : null).filter(Boolean)
					}
					if (this._conversationPageAlive && this.historyJobPickerVisible && requestId === this._historyJobListRequestId) {
						this.historyJobList = jobs
						if (!jobs.length) {
							this._historyJobPickerNoJobs = true
						}
					}
				} catch (error) {
					if (this._conversationPageAlive && this.historyJobPickerVisible && requestId === this._historyJobListRequestId) {
						this.historyJobListError = error && error.message ? error.message : '职位列表加载失败，请重试'
					}
				} finally {
					if (this._conversationPageAlive && requestId === this._historyJobListRequestId) this.historyJobListLoading = false
				}
			},
			selectHistoryJob(job) {
				if (!this._conversationPageAlive || !this.historyJobPickerVisible || this.historyJobListLoading || !job || !job.JobId) return
				const resolve = this._historyJobPickerResolve
				this._historyJobPickerResolve = null
				this.historyJobPickerVisible = false
				if (resolve) resolve(job)
			},
			switchMainTab(key) {
				if (key === this.activeMainTab) {
					if (key === 'history') this.requestHistoryConversations()
					return
				}
				this.closeConversationMenu()
				this.cancelOpeningConversation()
				this.cancelContinueHistory()
				this.activeMainTab = key
				if (key === 'history') this.requestHistoryConversations()
			},
			async selectConversation(conversation, options = {}) {
				this.closeConversationMenu()
				if (!conversation || !conversation.id) return
				const isHistory = this.activeMainTab === 'history'
				if (isHistory) this.cancelContinueHistory()
				const currentDetail = isHistory ? this.historyChatDetail : this.chatDetail
				if (this.openingConversationId === conversation.id) return
				if (currentDetail && currentDetail.conversationId === conversation.id) {
					this.cancelOpeningConversation()
					return
				}
				if (!isNimLoggedIn() || conversation.type !== 1) {
					if (conversation.type !== 1) uni.showToast({ title: '请选择人才单聊会话', icon: 'none' })
					return
				}

				// 企业 PC 端：当前登录账号为企业，P2P 会话的 targetId 为人才，不能沿用个人端方向。
				const enterpriseAccId = String(getNimInstance().V2NIMLoginService.getLoginUser() || '').trim()
				const personAccId = String(conversation.targetId || '').trim()
				if (!enterpriseAccId || !personAccId) {
					uni.showToast({ title: '未获取到会话账号信息', icon: 'none' })
					return
				}

				const requestId = ++this._openConversationRequestId
				const isCurrent = () => this._conversationPageAlive && this.pageVisible
					&& requestId === this._openConversationRequestId
				this.openingConversationId = conversation.id
				try {
					const useRouteAccess = Boolean(options && options.useRouteAccess)
					const useRouteIds = useRouteAccess || Boolean(options && options.useRouteIds)
					if (useRouteAccess && (!this.routeJobId || !this.routeResumeId)) {
						throw new Error('缺少 jobId 或 resumeId，无法判断会话状态')
					}
					// 列表没有该人才时，先请求 Limits；请求受当前
					// 会话序号保护，页面隐藏/切换后响应不会覆盖新的选择。
					const response = await requestApi(useRouteAccess ? {
						Name: 'Chat.MyChat.Limits',
						Content: { JobId: this.routeJobId, ResumeId: this.routeResumeId }
					} : {
						Name: 'Chat.Chat.GetSingleChat',
						Content: { PersonAccId: personAccId, EnterpriseAccId: enterpriseAccId }
					})
					if (!isCurrent()) return
					if (!response || typeof response !== 'object') throw new Error('获取会话信息失败')
					if (useRouteAccess && (response.Code === undefined || Number(response.Code) !== 0)) {
						const errorMessage = String(response.ErrorMessage || '').trim()
						// Limits 明确返回错误文案时，进入统一错误页展示，不再使用轻提示。
						if (errorMessage) {
							this.redirectToRouteError(errorMessage)
							return
						}
						throw new Error('获取沟通状态失败')
					}
					// 必须先确认 Limits 成功并解析出有效数据，不能把请求失败误判为无消息并删除。
					let data = {}
					try {
						const parsed = typeof response.Data === 'string' ? JSON.parse(response.Data) : response.Data
						if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed
						else if (useRouteAccess) throw new Error('沟通状态格式不正确')
					} catch (error) {
						if (useRouteAccess) throw new Error('沟通状态格式不正确')
					}
					if (!useRouteAccess && Number(response.Code) !== 0) throw new Error('获取会话信息失败')
					if (data.Code !== undefined && Number(data.Code) !== 0) {
						throw new Error('获取会话信息失败')
					}
					if (useRouteAccess) {
						// SuccessStep 优先级最高；Tips 作为纯文本传给错误页。
						const successStep = data.SuccessStep || response.SuccessStep
						if (successStep) {
							this.redirectToRouteError(successStep.Tips, successStep.StepName)
							return
						}
						if ((data.PersonAccId && String(data.PersonAccId).trim() !== personAccId)
							|| (data.EnterpriseAccId && String(data.EnterpriseAccId).trim() !== enterpriseAccId)) {
							throw new Error('沟通账号与当前会话不一致')
						}
						const message = data.Message !== undefined ? data.Message : response.Message
						const hasMessage = typeof message === 'string' ? Boolean(message.trim()) : Boolean(message)
						if (!hasMessage) {
							// 等待 Limits 期间会话可能已同步到列表，再确认一次才能执行删除。
							const latest = this.conversations.find(item => item.type === 1
								&& String(item.targetId || '').trim() === personAccId)
							if (latest) {
								this.openingConversationId = ''
								return this.selectConversation(latest, { useRouteIds: true })
							}
							const deleted = await this.deleteExpiredRouteBusinessConversation(personAccId)
							if (deleted) this._routeConversationOpened = true
							return
						}
					}
					const jobId = String(useRouteIds
						? this.routeJobId : (data.JobId === undefined || data.JobId === null ? '' : data.JobId)).trim()
					const resumeId = String(useRouteIds
						? this.routeResumeId : (data.ResumeId === undefined || data.ResumeId === null ? '' : data.ResumeId)).trim()
					if (!jobId || !resumeId) throw new Error('会话信息缺少职位或简历')
					// 账号若有返回则必须与所点击的会话一致，防止业务资料与云信消息串到另一位人才。
					const accountMismatch = (data.PersonAccId && String(data.PersonAccId).trim() !== personAccId)
						|| (data.EnterpriseAccId && String(data.EnterpriseAccId).trim() !== enterpriseAccId)
					if (!useRouteAccess && accountMismatch) {
						throw new Error('会话账号与所选人才不一致')
					}
					// 与手机端一致解析业务置顶状态，只有接口未返回 IsTop 时才回退到云信缓存。
					const isTop = data.IsTop !== undefined ? data.IsTop : response.IsTop
					const jobName = getConversationJobName(response, data, useRouteAccess)
					const detail = {
						conversationId: conversation.id, conversation, jobId, resumeId, personAccId, enterpriseAccId,
						jobName,
						jobLocation: data.Location === undefined || data.Location === null ? '' : String(data.Location),
						jobSalary: data.Salary === undefined || data.Salary === null ? '' : String(data.Salary),
						isPinned: isTop === undefined ? Boolean(conversation.stickTop)
							: isTop === true || Number(isTop) === 1 || String(isTop).toLowerCase() === 'true',
						chatByQRcode: data.ChatByQRcode || '',
						// 已有会话和列表切换已通过 GetSingleChat 取得上下文，面板无需再次请求 Limits。
						skipInitialAccess: !useRouteAccess,
						// 仅外链“新发起且列表缺失”场景复用首次 Limits 响应，
						// pc-chat-panel 会继续执行既有的权限、SuccessStep 和职位校验逻辑。
						initialAccess: useRouteAccess ? response : null
					}
					// 两个分类各自保存选择，避免同一会话 ID 让历史详情误用实时聊天状态。
					if (isHistory) this.historyChatDetail = detail
					else {
						this.chatDetail = detail
						this.selectedId = conversation.id
					}
				} catch (error) {
					if (!isCurrent()) return
					uni.showToast({ title: error && error.message ? error.message : '打开会话失败', icon: 'none' })
				} finally {
					if (isCurrent()) this.openingConversationId = ''
				}
			},
			confirmContinueJobSwitch() {
				return new Promise((resolve, reject) => {
					uni.showModal({
						title: '提示', content: '是否切换聊天职位', confirmText: '立即切换',
						cancelText: '取消', showCancel: true,
						success: result => resolve(Boolean(result && result.confirm)),
						fail: () => reject(new Error('打开职位切换提示失败'))
					})
				})
			},
			async checkContinueHistoryLimits(detail, enterprise, isCurrent) {
				const enterpriseJobId = enterprise && (enterprise.JobId !== undefined ? enterprise.JobId
					: enterprise.Id !== undefined ? enterprise.Id : enterprise.ID)
				const jobId = String(enterpriseJobId === undefined || enterpriseJobId === null ? '' : enterpriseJobId).trim()
					|| detail.jobId
				const limitsResponse = await requestApi({
					Name: 'Chat.MyChat.Limits',
					Content: { JobId: jobId, ResumeId: detail.resumeId, IsSendMsg: true }
				})
				if (isCurrent && !isCurrent()) return false
				const errorMessage = limitsResponse && Number(limitsResponse.Code) !== 0 ?
					String(limitsResponse.ErrorMessage || '').trim() : ''
				if (errorMessage) {
					uni.showModal({
						title: '提示',
						content: errorMessage,
						showCancel: false,
						confirmText: '确定'
					})
					return false
				}
				if (!limitsResponse || Number(limitsResponse.Code) !== 0) {
					const code = limitsResponse && limitsResponse.Code !== undefined ? limitsResponse.Code : 'unknown'
					throw new Error(`获取沟通状态失败，业务错误码：${code}`)
				}
				let limitsData = limitsResponse.Data
				if (typeof limitsData === 'string') {
					try { limitsData = JSON.parse(limitsData) } catch (error) {
						throw new Error('沟通限制接口返回的数据格式不正确')
					}
				}
				if (!limitsData || typeof limitsData !== 'object' || Array.isArray(limitsData)) limitsData = {}
				if (limitsData.Code !== undefined && Number(limitsData.Code) !== 0) {
					throw new Error(`获取沟通状态失败，数据错误码：${limitsData.Code}`)
				}
				const mobileHide = limitsData.MobileHide !== undefined ? limitsData.MobileHide : limitsResponse.MobileHide
				if (limitsData.SuccessStep || limitsResponse.SuccessStep) {
					// 让实时聊天面板用同一份 Limits 响应执行企业端 SuccessStep 逻辑。
					this.showContinueChatSuccessStep(this.updateContinueJobDetail(detail, enterprise), limitsResponse)
					return false
				}
				return { mobileHide: mobileHide === true }
			},
			async sendContinueHistoryMessage(detail, enterprise, isCurrent) {
				if (!isNimLoggedIn()) return false
				const limits = await this.checkContinueHistoryLimits(detail, enterprise, isCurrent)
				if (!limits) return false
				const nim = getNimInstance()
				const creator = nim && nim.V2NIMMessageCreator
				const service = nim && nim.V2NIMMessageService
				if (!detail.conversationId || !creator || !service || typeof service.sendMessage !== 'function') {
					throw new Error('当前聊天服务不支持发送消息')
				}
				let message
				if (enterprise) {
					if (typeof creator.createCustomMessage !== 'function') throw new Error('当前聊天服务不支持发送自定义消息')
					// 文档 2264 成功后发送 type=5，data 必须保留接口返回的 Enterprise 原对象。
					message = creator.createCustomMessage('', JSON.stringify({ type: 5, data: enterprise }))
					const switchResult = await service.sendMessage(message, detail.conversationId)
					if (!switchResult || !switchResult.message) throw new Error('职位切换自定义消息发送失败')
					if (isCurrent && !isCurrent()) return false
				}
				if (typeof creator.createTextMessage !== 'function') throw new Error('当前聊天服务不支持发送文本消息')
				message = creator.createTextMessage(maskPhoneNumbers(CONTINUE_CHAT_TEXT, limits.mobileHide === true))
				const result = await service.sendMessage(message, detail.conversationId)
				if (!result || !result.message) throw new Error('继续聊天消息发送失败')
				if (isCurrent && !isCurrent()) return false
				return true
			},
			showContinueChatSuccessStep(detail, response) {
				const stepDetail = { ...detail, skipInitialAccess: false, skipGreeting: true, initialAccess: response }
				this.historyChatDetail = stepDetail
				this.chatDetail = stepDetail
				this.selectedId = stepDetail.conversationId
				this.activeMessageTab = 'all'
				this.activeMainTab = 'recent'
			},
			updateContinueJobDetail(detail, enterprise) {
				const job = enterprise || {}
				const value = (fields, fallback = '') => {
					for (const field of fields) {
						if (job[field] !== undefined && job[field] !== null && String(job[field]).trim()) return String(job[field]).trim()
					}
					return fallback
				}
				return {
					...detail,
					jobId: value(['JobId', 'Id', 'ID'], String(detail.jobId || '').trim()),
					jobName: value(['JobName', 'Name', 'PositionName', 'Title'], detail.jobName || ''),
					jobLocation: value(['Location', 'JobLocation', 'WorkLocation', 'Address', 'Area'], detail.jobLocation || ''),
					jobSalary: value(['Salary', 'SalaryText', 'Pay'], detail.jobSalary || ''),
					enterprise: enterprise || detail.enterprise,
					skipGreeting: true
				}
			},
			async continueHistoryChat() {
				if (!this._conversationPageAlive || !this.pageVisible || this.activeMainTab !== 'history'
					|| this.openingConversationId || this.isContinuingHistoryChat || !this.historyChatDetail) return
				if (!isNimLoggedIn()) {
					return
				}
				const detail = this.historyChatDetail
				const requestId = (this._continueHistoryRequestId || 0) + 1
				this._continueHistoryRequestId = requestId
				const isCurrent = () => this._conversationPageAlive && this.pageVisible
					&& this.activeMainTab === 'history' && requestId === this._continueHistoryRequestId
				this.isContinuingHistoryChat = true
				try {
					// 历史记录可能来自职位已失效或已招满的会话，进入实时聊天前重新确认状态。
					const state = await getHistoryChatJobState(detail.jobId)
					if (!isCurrent()) return
					if (state !== 1) {
						// 职位失效/招满时沿用实时聊天的职位选择逻辑，选择新的发布中职位后再切换。
						const selectedJob = await this.chooseHistoryJob()
						if (!selectedJob || !isCurrent()) {
							// 职位列表为空时已在弹窗中给出发布入口，不再重复提示职位失效/招满。
							this._historyJobPickerNoJobs = false
							return
						}
						const selectedJobId = String(selectedJob.JobId || '').trim()
						if (!selectedJobId || selectedJobId === String(detail.jobId || '').trim()) {
							uni.showToast({ title: '请选择其他沟通职位', icon: 'none' })
							return
						}
						// 文档 2264：切换成功后返回 Enterprise，必须把同一个对象作为 type=5 消息 data。
						const enterprise = await changeHistoryChatJob(detail.personAccId, detail.enterpriseAccId,
							selectedJobId, detail.resumeId, isCurrent)
						if (!isCurrent() || !enterprise) return
						const sent = await this.sendContinueHistoryMessage(detail, enterprise, isCurrent)
						if (!sent || !isCurrent()) return
						this.cancelOpeningConversation()
						const switchedDetail = this.updateContinueJobDetail({ ...detail, jobId: selectedJobId }, enterprise)
						// 同步历史详情快照，用户返回历史分类后继续沟通不会再次使用失效职位。
						this.historyChatDetail = switchedDetail
						this.chatDetail = switchedDetail
						this.selectedId = this.chatDetail.conversationId
						this.activeMessageTab = 'all'
						this.activeMainTab = 'recent'
						return
					}
					// 文档 2259：状态正常后查询当前聊天职位，再决定切换职位或发送文本消息。
					const button = await getHistoryChatButton(detail.jobId, detail.resumeId)
					if (!isCurrent()) return
					const currentJobId = String(detail.jobId || '').trim()
					const returnedJobId = String(button.JobId || '').trim()
					let enterprise = null
					if (returnedJobId !== currentJobId) {
						const confirmed = await this.confirmContinueJobSwitch()
						if (!confirmed || !isCurrent()) return
						// 文档 2264：传入当前历史职位 ID，成功后使用返回 Enterprise 发送 type=5。
						enterprise = await changeHistoryChatJob(detail.personAccId, detail.enterpriseAccId,
							currentJobId, detail.resumeId, isCurrent)
						if (!isCurrent() || !enterprise) return
						const sent = await this.sendContinueHistoryMessage(detail, enterprise, isCurrent)
						if (!sent) return
					} else {
						// 职位 ID 一致时发送固定的继续沟通文本，随后进入实时聊天。
						const sent = await this.sendContinueHistoryMessage(detail, null, isCurrent)
						if (!sent) return
					}
					if (!isCurrent()) return
					// 发送成功后才创建实时聊天面板；skipGreeting 防止实时面板再次发送默认招呼语。
					this.cancelOpeningConversation()
					const continuedDetail = this.updateContinueJobDetail(detail, enterprise)
					this.historyChatDetail = continuedDetail
					this.chatDetail = continuedDetail
					this.selectedId = this.chatDetail.conversationId
					this.activeMessageTab = 'all'
					this.activeMainTab = 'recent'
				} catch (error) {
					if (isCurrent() && error && error.chatLimitsSuccessStep) {
						this.showContinueChatSuccessStep({ ...detail, jobId: error.chatLimitsJobId }, error.chatLimitsResponse)
						return
					}
					if (isCurrent()) uni.showToast({ title: error && error.message ? error.message : '获取职位状态失败，请重试', icon: 'none' })
				} finally {
					if (requestId === this._continueHistoryRequestId) this.isContinuingHistoryChat = false
				}
			},
			handleChatNavigateBack(conversationId) {
				const detail = this.chatDetail
				if (!this._conversationPageAlive || !this.pageVisible || this.activeMainTab !== 'recent' ||
					this.openingConversationId || !this.routePersonAccId || !conversationId || !detail ||
					this.selectedId !== conversationId || detail.conversationId !== conversationId ||
					String(detail.personAccId || '').trim() !== this.routePersonAccId) return
				if (typeof window !== 'undefined' && typeof window.close === 'function') window.close()
			},
			handleConversationRead(conversationId) {
				// 实际进入聊天区后才同步清除本地展示的未读数，接口失败不会提前消除红点。
				this.rawConversations = this.rawConversations.map(item => item.conversationId === conversationId
					? { ...item, unreadCount: 0, hasNewMessage: false } : item)
			},
			handleConversationPinChanged({ conversationId, isPinned }) {
				if (!this._conversationPageAlive || !conversationId) return
				// 业务保存成功即更新置顶角标与排序，只改 stickTop，保留消息时间、未读数和草稿。
				this.rawConversations = this.rawConversations.map(item => item.conversationId === conversationId
					? { ...item, stickTop: isPinned } : item)
				if (this.chatDetail && this.chatDetail.conversationId === conversationId) {
					// 同步备用会话快照，切换职位重建面板后仍能恢复最新置顶状态。
					this.chatDetail = { ...this.chatDetail, isPinned,
						conversation: { ...this.chatDetail.conversation, stickTop: isPinned } }
				}
			},
			handleChatAction(action) {
				if (action && action.key === 'publish-job') {
					// 实时聊天职位列表为空时，复用历史职位弹窗的发布入口处理。
					this.openHistoryJobPublish()
					return
				}
				if (action && action.key === 'job-switched' && action.job && action.job.jobId) {
					// 切换接口及云信通知完成后更新父页职位数据，保留当前聊天实例和已加载消息。
					this.chatDetail = {
						...this.chatDetail,
						jobId: String(action.job.jobId),
						jobName: action.job.name || '',
						jobLocation: action.job.location || '',
						jobSalary: action.job.salary || '',
						enterprise: action.enterprise || this.chatDetail.enterprise
					}
					return
				}
				if (action && ['resume', 'interview', 'unsuitable'].includes(action.key)) {
					const resumeId = String(action.resumeId || (this.chatDetail && this.chatDetail.resumeId) || '').trim()
					if (!resumeId) {
						uni.showToast({ title: '未获取到简历信息', icon: 'none' })
						return
					}
					const resumeUrl = `http://www.texhr.cn/resumes/?ids=${encodeURIComponent(resumeId)}`
					const openedWindow = typeof window !== 'undefined' && typeof window.open === 'function'
						? window.open(resumeUrl, '_blank') : null
					if (!openedWindow) uni.showToast({ title: '无法打开新窗口，请检查浏览器设置', icon: 'none' })
					return
				}
				if (action && action.key === 'report') {
					const fromAccid = String(action.enterpriseAccId || (this.chatDetail && this.chatDetail.enterpriseAccId) || '').trim()
					const toAccid = String(action.personAccId || (this.chatDetail && this.chatDetail.personAccId) || '').trim()
					if (!fromAccid || !toAccid) {
						uni.showToast({ title: '未获取到举报所需的聊天账号', icon: 'none' })
						return
					}
					const reportUrl = `http://www.texhr.cn/report/ChatReportView?FromAccid=${encodeURIComponent(fromAccid)}&ToAccid=${encodeURIComponent(toAccid)}&reportType=enterprise`
					this.reportModalUrl = reportUrl
					this.reportModalVisible = true
					return
				}
				if (action && action.key === 'phrase-settings') {
					const openedWindow = typeof window !== 'undefined' && typeof window.open === 'function'
						? window.open('http://www.texhr.cn/ehr/chat/template/?type=1', '_blank') : null
					if (!openedWindow) uni.showToast({ title: '无法打开新窗口，请检查浏览器设置', icon: 'none' })
					return
				}
				// 其它业务操作统一保留占位提示，避免误认为已经完成对应业务动作。
				uni.showToast({ title: `${action.label}功能暂未接入`, icon: 'none' })
			},
			searchTalent() {
				const openedWindow = typeof window !== 'undefined' && typeof window.open === 'function'
					? window.open('http://www.texhr.cn/ehr/resumesearch/', '_blank') : null
				if (!openedWindow) uni.showToast({ title: '无法打开新窗口，请检查浏览器设置', icon: 'none' })
			},
			openHistoryJobPublish() {
				// 职位列表为空时，在新窗口打开职位发布页，避免打断当前聊天页面。
				const openedWindow = typeof window !== 'undefined' && typeof window.open === 'function'
					? window.open('http://www.texhr.cn/ehr/jobpost/', '_blank') : null
				if (!openedWindow) uni.showToast({ title: '无法打开新窗口，请检查浏览器设置', icon: 'none' })
				// 完成发布入口操作后关闭空职位弹窗，并结束等待职位选择的流程。
				this.cancelHistoryJobPicker()
			},
			closeReportModal() {
				this.reportModalVisible = false
				this.reportModalUrl = ''
			}
		}
	}
</script>

<style lang="scss" scoped>
	.pc-chat-page {
		box-sizing: border-box;
		min-width: 1140px;
		min-height: 100vh;
		overflow: auto;
		color: #333333;
		background: #f5f6f7;
		font-family: "Microsoft YaHei", Arial, sans-serif;
	}

	.site-header {
		box-sizing: border-box;
		height: 68px;
		background: #ffffff;
		border-bottom: 1px solid #eeeeee;
	}

	.site-header-inner {
		display: flex;
		align-items: center;
		width: 1140px;
		height: 100%;
		margin: 0 auto;
	}

	.site-logo {
		display: flex;
		align-items: center;
		flex: 0 0 120px;
		margin-right: 48px;
	}

	.site-logo-image { width: 120px; height: 42px; }
	.site-nav, .site-nav-right { display: flex; align-items: stretch; height: 100%; }
	.site-nav-right { margin-left: auto; }
	.site-nav-group { position: relative; height: 100%; }
	.site-nav-link {
		display: flex;
		align-items: center;
		box-sizing: border-box;
		height: 100%;
		padding: 0 16px;
		color: #465365;
		font-size: 14px;
		text-decoration: none;
		white-space: nowrap;
	}
	.site-nav-link:hover, .site-nav-link:focus, .site-nav-link--active { color: #f37324; }
	.nav-arrow { width: 10px; height: 10px; margin-left: 7px; }
	.nav-icon { width: 15px; height: 15px; margin-right: 5px; }
	.site-nav-link:hover .nav-icon, .site-nav-link:focus .nav-icon, .site-nav-link--active .nav-icon {
		filter: brightness(0) saturate(100%) invert(55%) sepia(92%) saturate(1943%) hue-rotate(341deg) brightness(100%) contrast(91%);
	}
	.company-link { padding-right: 0; }
	.company-name { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.site-submenu {
		display: none;
		position: absolute;
		z-index: 20;
		top: 100%;
		left: 0;
		min-width: 100px;
		padding: 5px 0;
		background: #ffffff;
		box-shadow: 0 2px 5px rgba(0, 0, 0, 0.12);
	}
	.site-submenu--right { right: 0; left: auto; }
	.site-nav-group:hover .site-submenu, .site-nav-group:focus-within .site-submenu { display: block; }
	.site-submenu a, .site-submenu-action {
		display: block;
		box-sizing: border-box;
		padding: 9px 21px;
		color: #465365;
		font-size: 14px;
		text-decoration: none;
		white-space: nowrap;
	}
	.site-submenu a:hover, .site-submenu a:focus,
	.site-submenu-action:hover, .site-submenu-action:focus { color: #f37324; background: #f5f7fa; }
	.site-submenu-action { cursor: pointer; }

	.chat-shell {
		width: 1140px;
		margin: 20px auto 0;
	}

	.top-bar {
		display: flex;
		align-items: stretch;
		justify-content: space-between;
		height: 49px;
		padding: 0 15px;
	}

	.main-tabs {
		display: flex;
		height: 49px;
	}

	.main-tab {
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		width: 137px;
		height: 49px;
		font-size: 16px;
		color: #424242;
		cursor: pointer;

		&.main-tab--active {
			color: #f37324;
			background: #eef0f2;
			border-radius: 14px 14px 0 0;
		}
	}

	.service-phone {
		display: flex;
		align-items: center;
		height: 49px;
		font-family: Arial, sans-serif;
		font-size: 14px;
		color: #929ba4;
	}

	.phone-icon {
		display: inline-block;
		margin-right: 5px;
		width: 18px;
		height: 18px;
	}

	.chat-workspace {
		display: flex;
		box-sizing: border-box;
		height: calc(100vh - 157px);
		min-height: 560px;
		padding: 15px;
		background: #eef0f2;
	}

	.chat-sidebar,
	.chat-content {
		box-sizing: border-box;
		background: #ffffff;
	}

	.chat-sidebar {
		flex: 0 0 291px;
		width: 291px;
		height: 100%;
		border-right: 1px solid #e1e5e8;
	}

	.message-tabs {
		display: flex;
		height: 49px;
		border-bottom: 1px solid #f4f4f4;
	}

	.message-tab {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		width: 50%;
		height: 49px;
		font-size: 14px;
		color: #a4a9ae;
		cursor: pointer;

		&.message-tab--active {
			color: #f37324;

			&::after {
				position: absolute;
				bottom: 0;
				left: 50%;
				width: 14px;
				height: 2px;
				content: '';
				background: #f37324;
				transform: translateX(-50%);
			}
		}
	}

	.tab-badge {
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-width: 18px;
		height: 18px;
		margin: -19px 0 0 4px;
		padding: 0 5px;
		font-size: 12px;
		line-height: 18px;
		color: #ffffff;
		background: #f04438;
		border-radius: 10px;
	}

	.conversation-list {
		height: calc(100% - 50px);
		overflow-y: auto;
	}

	.conversation-list--full {
		height: 100%;
	}

	.conversation-item {
		position: relative;
		display: flex;
		align-items: center;
		box-sizing: border-box;
		height: 75px;
		padding: 0 14px;
		cursor: pointer;
		transition: background-color 0.15s ease;

		&:hover,
		&.conversation-item--selected {
			background: #fff1e8;
		}

		&.conversation-item--opening {
			background: #ffefe4;
			cursor: progress;
		}

		&.conversation-item--menu-open {
			z-index: 2;
		}
	}

	.avatar {
		position: relative;
		flex: 0 0 44px;
		box-sizing: border-box;
		width: 44px;
		height: 44px;
		margin-right: 15px;
		border-radius: 50%;
	}

	.conversation-copy {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.conversation-name {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.conversation-preview {
		display: flex;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
	}

	.conversation-read-state { flex: 0 0 auto; color: #1688ee; white-space: nowrap; }
	.conversation-message { display: block; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

	.conversation-name {
		font-size: 14px;
		line-height: 22px;
		color: #202020;
	}

	.conversation-preview {
		font-size: 14px;
		line-height: 20px;
		color: #9aa1a8;
	}

	.conversation-meta {
		position: relative;
		display: flex;
		flex: 0 0 80px;
		align-items: flex-end;
		align-self: stretch;
		flex-direction: column;
		padding-top: 16px;
	}

	.conversation-time {
		font-size: 12px;
		line-height: 18px;
		color: #929ba2;
	}

	.conversation-meta-top {
		position: relative;
		width: 100%;
		height: 18px;
		text-align: right;
	}

	.conversation-menu-trigger {
		position: absolute;
		top: 0;
		right: 0;
		display: none;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		width: 100%;
		height: 18px;
		cursor: pointer;

		text {
			width: 3px;
			height: 3px;
			background: #929ba2;
			border-radius: 50%;
		}
	}

	.conversation-item--menu-open {
		.conversation-time { visibility: hidden; }
		.conversation-menu-trigger { display: flex; }
	}

	.conversation-action-menu {
		position: absolute;
		z-index: 3;
		top: 34px;
		right: -14px;
		width: 100px;
		padding: 4px 0;
		background: #ffffff;
		box-shadow: 0 3px 12px rgba(0, 0, 0, .1);

		&.conversation-action-menu--above {
			top: auto;
			bottom: calc(100% - 16px);
		}
	}

	.conversation-action-item {
		height: 34px;
		font-size: 14px;
		line-height: 34px;
		text-align: center;
		color: #929ba2;
		cursor: pointer;

		&:hover { color: #f37324; background: #fff8f3; }
		&.is-disabled { color: #c4c8cc; cursor: not-allowed; }
	}

	.unread-badge {
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-width: 30px;
		height: 18px;
		margin-top: 5px;
		padding: 0 8px;
		font-size: 12px;
		line-height: 18px;
		color: #ffffff;
		background: #ff4d43;
		border-radius: 10px;

		&.unread-badge--dot {
			width: 8px;
			min-width: 8px;
			height: 8px;
			margin-top: 10px;
			padding: 0;
			border-radius: 50%;
		}
	}

	.conversation-empty {
		padding-top: 46px;
		font-size: 14px;
		text-align: center;
		color: #a4a9ae;

		&.conversation-empty--error {
			color: #f37324;
			cursor: pointer;
		}
	}

	.conversation-load-more,
	.conversation-list-end {
		box-sizing: border-box;
		width: 100%;
		height: 42px;
		padding: 0;
		font-size: 13px;
		line-height: 42px;
		text-align: center;
		color: #a4a9ae;
		background: transparent;
		border: 0;
	}

	.conversation-load-more {
		cursor: pointer;

		&:hover:not(:disabled) { color: #f37324; }
		&:disabled { cursor: wait; }
	}

	.pinned-corner {
		position: absolute;
		top: 0;
		right: 0;
		width: 0;
		height: 0;
		border-top: 15px solid #ffdd00;
		border-left: 15px solid transparent;
	}

	.chat-content {
		position: relative;
		flex: 1;
		min-width: 0;
		height: 100%;
		border-radius: 6px 6px 0 0;
	}

	.chat-loading-state {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		font-size: 14px;
		color: #929ba4;
	}

	.history-job-picker-mask {
		position: fixed;
		z-index: 25;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, .32);
	}

	.history-job-picker {
		box-sizing: border-box;
		width: min(520px, calc(100vw - 48px));
		max-height: min(560px, calc(100vh - 48px));
		padding: 0 20px 18px;
		background: #fff;
		box-shadow: 0 8px 28px rgba(0, 0, 0, .18);
	}

	.history-job-picker-header {
		display: flex;
		align-items: center;
		min-height: 58px;
		border-bottom: 1px solid #edf0f3;
	}

	.history-job-picker-title {
		flex: 1;
		font-size: 16px;
		color: #30353a;
	}

	.history-job-picker-close {
		width: 30px;
		height: 30px;
		padding: 0;
		border: 0;
		font-size: 24px;
		line-height: 30px;
		color: #9aa1a8;
		background: transparent;
		cursor: pointer;
	}

	.history-job-picker-close::after { border: 0; }
	.history-job-picker-state {
		display: block;
		width: 100%;
		padding: 38px 0;
		border: 0;
		font-size: 14px;
		line-height: 24px;
		text-align: center;
		color: #929ba4;
		background: transparent;
	}
	.history-job-picker-empty {
		display: flex;
		align-items: center;
		flex-direction: column;
		padding: 38px 0 28px;
	}
	.history-job-picker-empty-text {
		font-size: 14px;
		line-height: 24px;
		text-align: center;
		color: #929ba4;
	}
	.history-job-publish-button {
		box-sizing: border-box;
		min-width: 104px;
		height: 36px;
		margin-top: 20px;
		padding: 0 18px;
		border: 1px solid #f37324;
		border-radius: 3px;
		font-size: 14px;
		line-height: 34px;
		color: #fff;
		background: #f37324;
		cursor: pointer;
	}
	.history-job-publish-button::after { border: 0; }
	.history-job-publish-button:hover { background: #d95f0b; }
	.history-job-picker-error { color: #c65d5d; cursor: pointer; }
	.history-job-picker-list { max-height: 420px; }
	.history-job-picker-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		box-sizing: border-box;
		width: 100%;
		min-height: 64px;
		padding: 12px 8px;
		border: 0;
		border-bottom: 1px solid #f0f2f4;
		text-align: left;
		background: #fff;
		cursor: pointer;
	}
	.history-job-picker-item::after { border: 0; }
	.history-job-picker-item:hover { background: #fff6f0; }
	.history-job-picker-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; color: #333b42; }
	.history-job-picker-detail { flex: 0 0 auto; max-width: 58%; margin-left: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; color: #7d8790; }

	.empty-state {
		display: flex;
		align-items: center;
		flex-direction: column;
		padding-top: 70px;
	}

	.report-modal-mask {
		position: fixed;
		z-index: 30;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, .32);
	}

	.report-modal {
		position: relative;
		box-sizing: border-box;
		width: min(650px, calc(100vw - 80px));
		height: min(400px, calc(100vh - 80px));
		background: #fff;
		box-shadow: 0 8px 28px rgba(0, 0, 0, .22);
	}

	.report-modal-frame {
		display: block;
		width: 100%;
		height: 100%;
		border: 0;
		background: #fff;
	}

	.report-modal-close {
		position: absolute;
		top: -22px;
		right: -42px;
		z-index: 1;
		width: 32px;
		height: 32px;
		padding: 0;
		border: 0;
		font-size: 32px;
		font-weight: 300;
		line-height: 30px;
		color: #fff;
		background: transparent;
		cursor: pointer;
	}

	.report-modal-close::after {
		border: 0;
	}

	.report-modal-close:hover {
		color: #e8edf3;
	}

	.empty-image {
		display: block;
		width: 330px;
		height: 175px;
	}

	.empty-tip {
		margin-top: 5px;
		font-size: 14px;
		line-height: 20px;
		color: #59626b;
	}

	.search-button {
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		width: 100px;
		height: 36px;
		margin-top: 30px;
		font-size: 14px;
		font-weight: 600;
		color: #ffffff;
		background: #ff6e22;
		cursor: pointer;
		transition: background-color 0.15s ease;
		border-radius: 4px;

		&:hover {
			background: #ed5e15;
		}
	}
</style>
