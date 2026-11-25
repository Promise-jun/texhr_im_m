<template>
	<view class="chat-panel" @click="closeComposerPanels">
		<view class="chat-panel-header">
			<view v-show="!limitsErrorMessage" class="job-context">
				<text>当前沟通职位：</text>
				<text class="job-name">{{ jobName || detail.jobName || '无' }}</text>
				<text class="action-link" @click="emitAction('switch-job', '切换职位')">切换</text>
			</view>
			<text class="chat-title">{{ otherUser.name || conversation.name }}</text>
			<text class="action-link resume-link" @click="emitAction('resume', '查看简历')">查看简历</text>
		</view>

		<scroll-view class="message-scroll" scroll-y :scroll-into-view="scrollTarget" :upper-threshold="60"
			@scroll="closeMessageContextMenu" @scrolltoupper="loadEarlierMessages(false)">
			<view class="message-content">
				<view v-if="messages.length" class="history-state" @click="loadEarlierMessages(false)">
					{{ isLoadingHistory ? '正在加载聊天记录...' : historyExhausted ? '' : '加载更多消息' }}
				</view>
				<view v-if="isCheckingAccess || isWaitingForNim || (isLoadingHistory && !messages.length)"
					class="message-state">
					{{ isWaitingForNim ? '正在连接聊天服务...' : '正在加载聊天记录...' }}
				</view>
				<view v-if="historyError" class="message-state message-state--error" @click="retryLoad">
					{{ historyError }}，点击重试
				</view>
				<view v-else-if="!isCheckingAccess && !isLoadingHistory && !messages.length && accessReady"
					class="message-state">暂无聊天记录，发送消息开始沟通吧</view>
				<template v-for="message in displayMessages">
					<view v-if="message.type === 'time' || message.type === 'system'" :key="message.id"
						class="time-divider">{{ message.content }}</view>
					<view v-else-if="message.type === 'revoked'" :id="message.anchor" :key="message.id"
						class="time-divider revoked-message">
						<text>{{ message.content }}</text>
						<text v-if="message.direction === 'self'" class="revoked-message-edit"
							@click.stop="reEditMessage(message)">重新编辑</text>
					</view>
					<view v-else :id="message.anchor" :key="message.id" class="message-row"
						:class="[message.direction, { 'message-row--person-card': message.type === 'person-card' }]"
						@contextmenu.prevent.stop="openMessageContextMenu($event, message)">
						<!-- type=4 的 Person 卡片为完整信息块，不展示聊天头像和气泡。 -->
						<view v-if="message.type === 'person-card'" class="person-message-card"
							@click.stop="emitAction('resume', '查看简历')">
							<text class="person-message-name">{{ message.person.name }}</text>
							<view v-if="message.person.meta.length" class="person-message-meta">
								<text v-for="(item, index) in message.person.meta" :key="index"
									class="person-message-meta-item">{{ item }}</text>
							</view>
							<view v-if="message.person.jobName || message.person.location"
								class="person-message-intention">
								<view v-if="message.person.jobName" class="person-message-intention-item">
									<!-- 复用项目已有的职位 icon：static/pc/icon_job.png。 -->
									<image src="/static/pc/icon_job.png" class="person-message-icon" mode="aspectFit">
									</image>
									<text>{{ message.person.jobName }}</text>
								</view>
								<view v-if="message.person.location" class="person-message-intention-item">
									<!-- 复用项目已有的地点 icon：static/pc/icon_location.png。 -->
									<image src="/static/pc/icon_location.png" class="person-message-icon"
										mode="aspectFit"></image>
									<text>{{ message.person.location }}</text>
								</view>
							</view>
						</view>
						<image v-else :src="message.direction === 'self' ? selfAvatar : otherAvatar"
							class="message-avatar" mode="aspectFill" @error="handleAvatarError(message.direction)">
						</image>
						<view v-if="message.type === 'image'" class="message-bubble message-bubble--image"
							@click="previewImage(message.url)">
							<image :src="message.url" class="message-image" mode="widthFix"
								@load="handleMessageImageLoad"></image>
						</view>
						<view v-else-if="message.type === 'audio'" class="message-audio">
							<view class="audio-controls">
								<button class="message-bubble message-bubble--audio"
									:class="{ 'audio-active': audioActiveId === message.id }"
									:style="{ width: message.audioWidth }" :aria-label="audioButtonLabel(message)"
									:title="audioButtonLabel(message)"
									:aria-pressed="audioActiveId === message.id ? 'true' : 'false'"
									@click="playAudioMessage(message)">
									<view class="audio-indicator" aria-hidden="true">
										<view v-if="audioActiveId === message.id && audioState === 'loading'"
											class="audio-spinner"></view>
										<text v-else
											class="audio-play-icon">{{ audioActiveId === message.id ? '❚❚' : '▶' }}</text>
									</view>
									<view class="audio-waveform"
										:class="{ 'audio-waveform--playing': audioActiveId === message.id && audioState === 'playing' }"
										aria-hidden="true">
										<view v-for="bar in 5" :key="bar" class="audio-wave-bar"></view>
									</view>
									<text
										class="audio-duration">{{ message.durationSeconds ? message.durationSeconds + '"' : '--"' }}</text>
								</button>
								<button class="audio-transcribe-button"
									:disabled="Boolean(message.transcription && message.transcription.status !== 'error')"
									:aria-busy="message.transcription && message.transcription.status === 'loading' ? 'true' : 'false'"
									@click.stop="transcribeAudioMessage(message)">
									{{ message.transcription && message.transcription.status === 'loading' ? '转换中...' : message.transcription && message.transcription.status === 'error' ? '重试' : '转文字' }}
								</button>
							</view>
							<view v-if="message.transcription && message.transcription.status !== 'loading'"
								class="message-bubble audio-transcription"
								:class="{ 'audio-transcription--error': message.transcription.status === 'error' }"
								role="status" aria-live="polite">
								{{ message.transcription.text || message.transcription.error }}</view>
						</view>
						<view v-else-if="message.type !== 'person-card'" class="message-bubble message-bubble--text">
							<view class="message-text">
								<block v-for="(segment, segmentIndex) in message.segments" :key="segmentIndex">
									<image v-if="segment.type === 'emoji'" :src="segment.url" :aria-label="segment.key"
										class="message-emoji" mode="aspectFit"></image>
									<text v-else class="message-text-copy">{{ segment.content }}</text>
								</block>
							</view>
						</view>
					</view>
				</template>
				<view id="pc-message-bottom" class="message-bottom"></view>
			</view>
		</scroll-view>

		<view class="composer">
			<view class="composer-toolbar">
				<text class="composer-tool" @click.stop="toggleEmojiPanel">
					<image src="/static/pc/icon_emoji.png" class="tool-icon"></image> 表情
				</text>
				<button class="composer-tool composer-tool--button" :class="{ 'composer-tool--active': phrasesVisible }"
					:aria-expanded="phrasesVisible ? 'true' : 'false'" @click.stop="togglePhrasePanel">
					<image src="/static/pc/icon_common.png" class="tool-icon"></image> 常用语
				</button>
				<text class="composer-tool" @click="emitAction('interview', '面试邀请')">
					<image src="/static/pc/icon_msyq.png" class="tool-icon"></image> 面试邀请
				</text>
				<!-- <text class="composer-tool" @click="emitAction('mobile', '手机聊天')"><text class="tool-icon">▦</text> 手机聊天</text> -->
				<view class="toolbar-right">
					<text class="composer-tool" @click="emitAction('unsuitable', '不合适')">
						<image src="/static/pc/icon_bhs.png" class="tool-icon"></image> 不合适
					</text>
					<!-- 权限校验完成后才可置顶；保存期间禁用入口，避免连续点击重复提交。 -->
					<button class="composer-tool composer-tool--button composer-pin"
						:class="{ 'composer-tool--active': isPinned }" :disabled="isPinning || !accessReady || opening"
						:aria-busy="isPinning ? 'true' : 'false'" :aria-pressed="isPinned ? 'true' : 'false'"
						:title="isPinned ? '取消置顶' : '置顶'" @click="togglePinned">
						<image src="/static/pc/icon_top.png" class="tool-icon"></image>
						{{ isPinning ? '保存中...' : isPinned ? '取消置顶' : '置顶' }}
					</button>
					<view class="more-menu-trigger" @mouseenter="openMoreMenu" @mouseleave="moreMenuVisible = false"
						@focusin="openMoreMenu" @focusout="handleMoreMenuBlur" @click.stop>
						<button class="composer-tool composer-tool--button tool-more" aria-label="更多操作"
							aria-haspopup="true" :aria-expanded="moreMenuVisible ? 'true' : 'false'"
							@click="openMoreMenu">
							<image src="/static/pc/icon_more.png" class="tool-icon" style="margin-right: 0;"></image>
						</button>
						<view v-if="moreMenuVisible" class="more-menu-popover">
							<view class="more-menu">
								<!-- 黑名单状态来自云信；查询和保存期间禁用，避免按旧状态执行反向操作。 -->
								<button class="more-menu-item" :title="blockStatusError || blockActionLabel"
									:disabled="isCheckingBlockStatus || isUpdatingBlockStatus || !accessReady || opening"
									:aria-busy="isCheckingBlockStatus || isUpdatingBlockStatus ? 'true' : 'false'"
									@click="selectMoreAction('block')">{{ blockActionLabel }}</button>
								<!-- <button class="more-menu-item" @click="selectMoreAction('report', '举报')">举报</button> -->
							</view>
						</view>
					</view>
				</view>
			</view>
			<view v-if="phrasesVisible" class="phrase-panel" @click.stop>
				<view class="phrase-panel-header">
					<text>常用语</text>
					<text class="phrase-settings" @click="emitAction('phrase-settings', '常用语设置')">设置</text>
				</view>
				<scroll-view scroll-y class="phrase-list" :aria-busy="isLoadingCommonPhrases ? 'true' : 'false'">
					<view v-if="isLoadingCommonPhrases" class="phrase-status">常用语加载中...</view>
					<button v-else-if="commonPhrasesError" class="phrase-status phrase-status--error"
						@click="loadCommonPhrases">{{ commonPhrasesError }}</button>
					<view v-else-if="!commonPhrases.length" class="phrase-status">暂无常用语</view>
					<block v-else>
						<!-- 只省略展示文字，发送时仍使用接口返回的完整常用语；与普通发送共用锁，防止重复发送。 -->
						<button v-for="phrase in commonPhrases" :key="phrase.key" class="phrase-item"
							:title="phrase.message" :aria-label="'发送常用语：' + phrase.message" :disabled="!canSendText"
							@click="sendCommonPhrase(phrase)">
							<text class="phrase-message">{{ phrase.displayMessage }}</text>
							<text v-if="sendingPhraseKey === phrase.key" class="phrase-sending">发送中...</text>
						</button>
					</block>
				</scroll-view>
			</view>
			<view v-if="emojiVisible" class="emoji-panel" @click.stop>
				<!-- 表情 key 与消息文本保持一致，图片地址复用手机端的网易云信表情资源。 -->
				<view v-for="emoji in emojis" :key="emoji.key" class="emoji-item" :title="emoji.key"
					@click="appendEmoji(emoji)">
					<image :src="emoji.url" :aria-label="emoji.key" class="emoji-image" mode="aspectFit"></image>
				</view>
			</view>
			<view class="composer-input-row">
				<!-- H5 从输入组件根节点监听原生键盘事件，避免 uni 事件包装丢失 key/ctrlKey。 -->
				<!-- #ifdef H5 -->
				<textarea ref="composerInput" v-model="draft" class="composer-input" maxlength="2000" placeholder="输入消息"
					:disabled="!accessReady || opening" @focus="closeComposerPanels"></textarea>
				<!-- #endif -->
				<!-- #ifndef H5 -->
				<textarea v-model="draft" class="composer-input" :maxlength="2000" placeholder="输入消息"
					:disabled="!accessReady || opening" :show-confirm-bar="false"
					@focus="closeComposerPanels"></textarea>
				<!-- #endif -->
				<view class="composer-footer">
					<text class="composer-hint">按Enter键发送，按Ctrl+Enter换行</text>
					<button class="send-button" :disabled="!canSend"
						@click="sendMessage">{{ isSending ? '发送中' : '发送' }}</button>
				</view>
			</view>
		</view>

		<!-- 切换职位弹窗：职位来源于 Chat.Chat.GetJobList，避免使用会话详情中的旧职位。 -->
		<view v-if="jobPickerVisible" class="job-picker-mask" @click="closeJobPicker">
			<view class="job-picker" @click.stop>
				<view class="job-picker-header">
					<text
						class="job-picker-title">{{ jobList.length || isLoadingJobs || jobListError ? '点击选择沟通职位' : '请选择沟通职位' }}</text>
					<button class="job-picker-close" aria-label="关闭职位列表" title="关闭" @click="closeJobPicker">×</button>
				</view>
				<view v-if="isLoadingJobs" class="job-picker-state">职位加载中...</view>
				<view v-else-if="isSwitchingJob" class="job-picker-state">切换中...</view>
				<view v-else-if="jobListError" class="job-picker-state job-picker-state--error">{{ jobListError }}
				</view>
				<view v-else-if="!jobList.length" class="job-picker-empty">
					<text>暂无职位数据，马上发布发起聊天吧</text>
					<button class="job-publish-button" @click="emitAction('publish-job', '马上发布')">马上发布</button>
				</view>
				<scroll-view v-else scroll-y class="job-picker-list">
					<button v-for="job in jobList" :key="job.key" class="job-picker-item" :disabled="isSwitchingJob"
						@click="selectJob(job)">
						<text class="job-picker-item-name">{{ job.name }}</text>
						<text class="job-picker-item-detail">{{ job.location }} - {{ job.salary }}</text>
					</button>
				</scroll-view>
			</view>
		</view>

		<!-- PC 端仅为自己发送、尚未撤回的消息显示右键菜单；坐标由事件位置计算并限制在视口内。 -->
		<view v-if="messageContextMenu.visible" class="message-context-menu" role="menu"
			:style="{ left: messageContextMenu.left + 'px', top: messageContextMenu.top + 'px' }" @click.stop
			@contextmenu.stop.prevent>
			<button class="message-context-menu-item" role="menuitem" :disabled="messageActionId !== ''"
				@click="confirmRevokeMessage">{{ messageActionId ? '撤回中...' : '撤回' }}</button>
		</view>
	</view>
</template>

<script>
	import {
		NIM_EVENT,
		getNimLoginError,
		getNimInstance,
		isNimLoggedIn,
		setActiveConversationId,
		getActiveConversationId,
		clearActiveConversationId
	} from '../../services/nim'
	import {
		markNimConversationRead,
		sendNimP2PReadReceipt,
		formatConversationTime
	} from '../../services/conversation'
	import {
		requestApi,
		ensureChatLimitsBeforeChangeJob
	} from '../../services/request'
	import {
		getTalentAvatar
	} from '../../services/talent-avatar'
	import {
		getAudioMimeType,
		audioDurationSeconds,
		audioBubbleWidth,
		createPcAudioPlayer
	} from '../../services/pc-chat-audio'
	import {
		NIM_EMOJIS,
		parseNimEmojiText
	} from '../../services/nim-emoji'
	import {
		maskPhoneNumbers
	} from '../../services/mask-phone'

	const DEFAULT_AVATAR = '/static/default_avatar.png'
	const HISTORY_PAGE_SIZE = 50
	const COMMON_LANGUAGE_GET_API = 'Chat.CommonLanguage.Get'
	const CHAT_BUTTON_API = 'Chat.ChatButton.Get'
	const UPGRADE_SERVICE_API = 'Enterprise.Service.UpGrade'
	const JOB_LIST_GET_API = 'Chat.Chat.GetJobList'
	const CHANGE_CHAT_JOB_API = 'Chat.Chat.ChangeJob'
	const BLOCKED_USER_SEND_WARNING = '对方在您的黑名单中，无法回复您的消息'
	const TALENT_BLOCKED_SEND_CODE = '102426'
	const TALENT_BLOCKED_SEND_MESSAGE = '该人才已屏蔽您的消息，暂不能发送消息'
	const MESSAGE_REVOKE_EXPIRED_CODE = '107314'
	const MESSAGE_REVOKE_EXPIRED_MESSAGE = '发送时间超过2分钟的消息，不能被撤回'
	const MESSAGE_REEDIT_LIMIT = 5 * 60 * 1000
	const MESSAGE_REEDIT_EXPIRED_MESSAGE = '发送时间超过5分钟的消息，不能重新编辑'
	const REVOKED_MESSAGE_TEXT = '你撤回了一条消息'
	const MESSAGE_LABELS = {
		2: '[语音]',
		3: '[视频]',
		4: '[位置]',
		6: '[文件]',
		100: '[自定义消息]'
	}

	function getErrorCode(error) {
		// 沿用手机端错误码取值方式，兼容 SDK 数字 code 和接口包装后的字符串 code。
		const codes = error && typeof error === 'object' ? [
			error.code, error.Code, error.errCode, error.errorCode,
			error.data && error.data.code, error.data && error.data.Code,
			error.detail && error.detail.code, error.detail && error.detail.Code
		] : []
		const code = codes.find(value => value !== undefined && value !== null && value !== '')
		return code === undefined ? '' : String(code)
	}

	function getSendFailureMessage(error) {
		if (getErrorCode(error) === TALENT_BLOCKED_SEND_CODE) return TALENT_BLOCKED_SEND_MESSAGE
		return error && error.message ? error.message : '消息发送失败，请重试'
	}

	function isMessageRevokeExpiredError(error) {
		if (getErrorCode(error) === MESSAGE_REVOKE_EXPIRED_CODE) return true
		const errorMessage = error && (error.message || error.errMsg || error.desc) ?
			String(error.message || error.errMsg || error.desc) : ''
		return errorMessage.includes(MESSAGE_REVOKE_EXPIRED_CODE)
	}

	function matchesRevokeRefer(message, refer) {
		if (!message || !refer || !refer.conversationId || message.conversationId !== refer.conversationId) return false
		return Boolean((refer.messageClientId && message.messageClientId && String(refer.messageClientId) === String(
				message.messageClientId)) ||
			(refer.messageServerId && message.messageServerId && String(refer.messageServerId) === String(message
				.messageServerId)))
	}

	function messageId(message) {
		return String(message.messageClientId || message.messageServerId || [message.senderId, message.createTime, message
			.messageType, message.text
		].join('-'))
	}

	function responseData(response) {
		if (!response || Number(response.Code) !== 0) throw new Error('获取沟通状态失败')
		const data = typeof response.Data === 'string' ? JSON.parse(response.Data) : response.Data
		if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('沟通状态格式不正确')
		if (data.Code !== undefined && Number(data.Code) !== 0) throw new Error('获取沟通状态失败')
		return data
	}

	function responseValue(item, fields) {
		if (!item || typeof item !== 'object') return ''
		for (const field of fields) {
			if (item[field] !== undefined && item[field] !== null && String(item[field]).trim()) {
				return String(item[field]).trim()
			}
		}
		return ''
	}

	function parseCustomMessagePayload(message) {
		const rawAttachment = message && message.attachment
		const attachment = rawAttachment && typeof rawAttachment === 'object' ? rawAttachment : {}
		const candidates = [attachment.raw, rawAttachment, message && message.text]

		for (const candidate of candidates) {
			if (!candidate) continue
			if (typeof candidate === 'object') {
				if (candidate.type !== undefined) return candidate
				continue
			}
			if (typeof candidate !== 'string') continue

			try {
				const parsed = JSON.parse(candidate)
				if (parsed && typeof parsed === 'object' && parsed.type !== undefined) return parsed
			} catch (error) {
				// 自定义消息的正文不一定是 JSON，解析失败时保留原有的文本兜底展示。
			}
		}

		return null
	}

	function parseObject(value) {
		if (typeof value === 'string') {
			try {
				value = JSON.parse(value)
			} catch (error) {
				return null
			}
		}
		return value && typeof value === 'object' && !Array.isArray(value) ? value : null
	}

	function parseJobMessageData(data) {
		const payload = parseObject(data)
		if (!payload) return null
		const job = parseObject(payload.Enterprise) || payload
		return job.JobId || job.JobName || job.Tips ? job : null
	}

	function formatPersonGender(value) {
		const normalized = String(value === undefined || value === null ? '' : value).trim().toLowerCase()
		if (normalized === '1' || normalized === '男' || normalized === 'male' || normalized === 'm') return '男'
		if (normalized === '2' || normalized === '女' || normalized === 'female' || normalized === 'f') return '女'
		return ''
	}

	function formatPersonAge(value) {
		const age = String(value === undefined || value === null ? '' : value).trim()
		if (!age) return ''
		return /^\d+$/.test(age) ? `${age}岁` : age
	}

	function parsePersonMessageData(data) {
		const payload = parseObject(data)
		const person = payload && parseObject(payload.Person)
		if (!person) return null

		const name = responseValue(person, ['PersonName', 'RealName', 'Name', 'NickName', 'UserName'])
		const meta = [
			formatPersonGender(responseValue(person, ['Gender', 'GenderName', 'Sex', 'SexName'])),
			formatPersonAge(responseValue(person, ['Age', 'PersonAge'])),
			responseValue(person, ['Education', 'EducationName', 'EducationalBackground', 'Degree', 'EduName']),
			responseValue(person, ['Experience', 'WorkExperience', 'WorkYears', 'WorkingYears', 'WorkYear',
				'WorkExperienceName'
			])
		].filter(Boolean)
		const jobName = responseValue(person, ['Post', 'JobName', 'Job', 'ExpectedJob', 'ExpectJob', 'Position',
			'PositionName', 'IntentionalPosition', 'IntendedPosition', 'JobIntention', 'IntentionJob'
		])
		const location = responseValue(person, ['Location', 'City', 'Address', 'AddressName', 'ExpectedLocation',
			'ExpectLocation', 'JobLocation', 'WorkLocation', 'WorkCity', 'Area', 'IntentionCity'
		])
		if (!name && !meta.length && !jobName && !location) return null

		return {
			name: name || '人才信息',
			meta,
			jobName,
			location
		}
	}

	function formatJobChangeMessage(job) {
		if (!job || typeof job !== 'object') return ''
		// type=5 的系统提示直接使用切换接口 Enterprise 返回的 Tips，不自行拼接职位文案。
		return responseValue(job, ['Tips'])
	}

	export default {
		name: 'PcChatPanel',
		props: {
			conversation: {
				type: Object,
				required: true
			},
			jobId: {
				type: String,
				required: true
			},
			resumeId: {
				type: String,
				required: true
			},
			personAccId: {
				type: String,
				required: true
			},
			enterpriseAccId: {
				type: String,
				required: true
			},
			detail: {
				type: Object,
				required: true
			},
			drafts: {
				type: Object,
				required: true
			},
			// 外链在会话列表缺失时由父页首次请求的 Limits 响应；消费后由父页清空，重试会重新请求。
			initialAccess: {
				type: Object,
				default: null
			},
			// 已有会话由父页 GetSingleChat 提供上下文，首次挂载不再重复请求 Limits。
			skipInitialAccess: {
				type: Boolean,
				default: false
			},
			visible: {
				type: Boolean,
				default: true
			},
			opening: {
				type: Boolean,
				default: false
			},
			// 历史会话继续沟通已在进入实时面板前发送指定消息，避免再次发送默认招呼语。
			skipGreeting: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				jobName: this.detail.jobName || '',
				jobPickerVisible: false,
				isLoadingJobs: false,
				isSwitchingJob: false,
				jobList: [],
				jobListError: '',
				messages: [],
				accessReady: false,
				mobileHide: false,
				isCheckingAccess: false,
				accessError: '',
				limitsErrorMessage: '',
				isLoadingHistory: false,
				isWaitingForNim: false,
				historyExhausted: false,
				historyError: '',
				scrollTarget: '',
				// 分页插入旧消息后，图片异步加载不能把阅读位置重新拉到底部。
				_historyScrollAnchor: '',
				isSending: false,
				isComposing: false,
				selfUser: {},
				otherUser: {},
				failedAvatars: {},
				audioActiveId: '',
				audioState: 'idle',
				audioDurations: {},
				audioTranscriptions: {},
				// 业务接口明确返回 false 时不能被云信旧缓存覆盖；未返回状态时才使用本地会话兜底。
				isPinning: false,
				isPinned: this.detail.isPinned !== undefined ?
					Boolean(this.detail.isPinned) : Boolean(this.conversation.stickTop),
				emojiVisible: false,
				moreMenuVisible: false,
				phrasesVisible: false,
				commonPhrases: [],
				commonPhrasesLoaded: false,
				// 查询成功前不把默认 false 当成真实状态；失败时只提供重试，不直接执行屏蔽。
				isOtherBlocked: false,
				blockStatusLoaded: false,
				blockStatusError: '',
				isCheckingBlockStatus: false,
				isUpdatingBlockStatus: false,
				isLoadingCommonPhrases: false,
				commonPhrasesError: '',
				sendingPhraseKey: '',
				messageActionId: '',
				messageContextMenu: {
					visible: false,
					left: 0,
					top: 0,
					messageId: ''
				},
				// 与手机端共用网易云信官方表情数据，发送时写入 [表情名] key。
				emojis: NIM_EMOJIS
			}
		},
		computed: {
			conversationId() {
				return this.detail.conversationId
			},
			draft: {
				get() {
					return this.drafts[this.conversationId] || ''
				},
				set(value) {
					this.$set(this.drafts, this.conversationId, value)
				}
			},
			canSendText() {
				return this.visible && this.accessReady && !this.opening && !this.isSending
			},
			canSend() {
				return this.canSendText && Boolean(this.draft.trim())
			},
			blockActionLabel() {
				if (this.isUpdatingBlockStatus) return '处理中...'
				if (this.isCheckingBlockStatus) return '查询中...'
				if (!this.blockStatusLoaded) return '重试查询'
				return this.isOtherBlocked ? '取消屏蔽' : '屏蔽TA'
			},
			selfAvatar() {
				return this.profileAvatar(this.selfUser.avatar, DEFAULT_AVATAR)
			},
			otherAvatar() {
				const conversationAvatar = this.conversation.avatar === DEFAULT_AVATAR ? '' : this.conversation.avatar
				return this.profileAvatar(this.otherUser.avatar || conversationAvatar, getTalentAvatar(this.otherUser))
			},
			displayMessages() {
				const rows = []
				let previousTime = 0
				this.messages.forEach(message => {
					const id = messageId(message)
					const timestamp = Number(message.createTime) || 0
					// 首条消息及间隔超过五分钟的消息显示时间，气泡保持正序。
					if (timestamp && (!previousTime || timestamp - previousTime >= 5 * 60 * 1000)) {
						rows.push({
							id: `time-${id}`,
							type: 'time',
							content: formatConversationTime(timestamp)
						})
					}
					previousTime = timestamp
					const type = Number(message.messageType)
					const attachment = message.attachment || {}
					const revoked = Boolean(message.isRevoked)
					const durationSeconds = this.audioDurations[id] || audioDurationSeconds(attachment.duration)
					const customPayload = type === 100 ? parseCustomMessagePayload(message) : null
					const customType = Number(customPayload && customPayload.type)
					const customData = !revoked && (customType === 4 || customType === 5) ?
						parseJobMessageData(customPayload.data) : null
					const person = customType === 4 ? parsePersonMessageData(customPayload.data) : null
					const jobChangeContent = customType === 5 ? formatJobChangeMessage(customData) : ''
					const content = jobChangeContent || (revoked ? (message.isSelf || message.senderId === this
							.enterpriseAccId ?
							REVOKED_MESSAGE_TEXT : '对方撤回了一条消息') : type === 0 || type === 10 ? message.text ||
						'[消息]' :
						type === 6 && attachment.name ? `[文件] ${attachment.name}` : MESSAGE_LABELS[type] ||
						'[暂不支持的消息]')
					rows.push({
						id,
						anchor: this.messageAnchor(id),
						direction: message.isSelf || message.senderId === this.enterpriseAccId ? 'self' :
							'other',
						// PC 端自定义 type=4 使用 Person 字段渲染人才信息卡片；type=5 使用居中系统提示。
						type: revoked ? 'revoked' : type === 10 || Boolean(jobChangeContent) ? 'system' :
							person ? 'person-card' : type === 2 ? 'audio' : type === 1 && attachment.url ?
							'image' : 'text',
						timestamp,
						originalText: revoked ? message.revokedText !== undefined ?
							String(message.revokedText) : String(message.text || '') : '',
						url: attachment.url || '',
						durationSeconds,
						audioWidth: audioBubbleWidth(durationSeconds),
						mimeType: getAudioMimeType(attachment),
						transcription: this.audioTranscriptions[id] && this.audioTranscriptions[id].url ===
							attachment.url ?
							this.audioTranscriptions[id] : null,
						content,
						person,
						// 文本和兼容性提示都走同一解析器，未知 [xxx] 会原样显示。
						segments: parseNimEmojiText(content)
					})
				})
				return rows
			}
		},
		watch: {
			'detail.isPinned'(value) {
				// 复用父页 pin-changed 的业务状态，同步列表菜单操作到右下角按钮；不监听云信旧缓存 stickTop。
				if (this._alive && value !== undefined) this.isPinned = Boolean(value)
			},
			visible(value) {
				if (!this._alive) return
				if (!value) this.releaseCurrentConversation()
				else if (this.accessReady) {
					this.activateConversation()
					this.loadEarlierMessages(true)
					this.sendPendingChatGreeting()
				}
			},
			opening(value) {
				if (!value) this.sendPendingChatGreeting()
			}
		},
		mounted() {
			this._alive = true
			this.bindInputEvents()
			// 浏览器切到后台时也停止语音，避免用户已离开页面却继续播放。
			// #ifdef H5
			this._audioVisibilityHandler = () => {
				if (document.hidden) {
					this.stopAudio();
					this.releaseCurrentConversation()
				} else if (this.visible && this.accessReady) this.activateConversation()
			}
			document.addEventListener('visibilitychange', this._audioVisibilityHandler)
			// 浮层和工具按钮阻止点击冒泡，点击页面其它区域或按 Escape 时关闭。
			this._composerDismissHandler = event => {
				if (event.type === 'click' || event.key === 'Escape') this.closeComposerPanels()
			}
			document.addEventListener('click', this._composerDismissHandler)
			document.addEventListener('keydown', this._composerDismissHandler)
			// #endif
			// 父组件按会话 ID 创建独立实例，旧实例卸载后异步结果不会写进新会话。
			uni.$on(NIM_EVENT.MESSAGE_RECEIVED, this.handleReceiveMessages)
			uni.$on(NIM_EVENT.MESSAGE_REVOKED, this.handleMessageRevoked)
			uni.$on(NIM_EVENT.LOGIN_STATUS, this.handleLoginStatus)
			uni.$on(NIM_EVENT.LOGIN_FAILED, this.handleNimLoginFailed)
			if (this.skipInitialAccess) this.initializeExistingConversation()
			else this.loadChatAccess()
		},
		beforeDestroy() {
			this._alive = false
			this.unbindInputEvents()
			// #ifdef H5
			document.removeEventListener('visibilitychange', this._audioVisibilityHandler)
			document.removeEventListener('click', this._composerDismissHandler)
			document.removeEventListener('keydown', this._composerDismissHandler)
			// #endif
			uni.$off(NIM_EVENT.MESSAGE_RECEIVED, this.handleReceiveMessages)
			uni.$off(NIM_EVENT.MESSAGE_REVOKED, this.handleMessageRevoked)
			uni.$off(NIM_EVENT.LOGIN_STATUS, this.handleLoginStatus)
			uni.$off(NIM_EVENT.LOGIN_FAILED, this.handleNimLoginFailed)
			this.releaseCurrentConversation()
		},
		methods: {
			initializeExistingConversation() {
				if (!this._alive) return
				this.accessReady = true
				this.accessError = ''
				this.limitsErrorMessage = ''
				// 已有会话直接加载面板依赖，不触发进入会话时的 Chat.MyChat.Limits。
				this.loadCommonPhrases()
				this.prepareConversation()
			},
			bindInputEvents() {
				// #ifdef H5
				const input = this.$refs.composerInput
				this._inputRoot = input && (input.$el || input)
				if (!this._inputRoot) return
				this._compositionStart = () => {
					this.isComposing = true
				}
				this._compositionEnd = () => {
					this.isComposing = false
				}
				this._inputRoot.addEventListener('keydown', this.handleInputKeydown, true)
				this._inputRoot.addEventListener('compositionstart', this._compositionStart, true)
				this._inputRoot.addEventListener('compositionend', this._compositionEnd, true)
				// #endif
			},
			unbindInputEvents() {
				// #ifdef H5
				if (!this._inputRoot) return
				this._inputRoot.removeEventListener('keydown', this.handleInputKeydown, true)
				this._inputRoot.removeEventListener('compositionstart', this._compositionStart, true)
				this._inputRoot.removeEventListener('compositionend', this._compositionEnd, true)
				this._inputRoot = null
				// #endif
			},
			async loadChatAccess() {
				if (this.isCheckingAccess || !this._alive) return
				this.isCheckingAccess = true
				this.accessError = ''
				try {
					let response
					// 外链场景的父页已经完成一次 Limits 请求，面板只消费这一份响应，避免首屏重复请求。
					// 初次消费后清空父页缓存；同一实例点击重试时会重新请求最新权限状态。
					const canUseInitialAccess = this._initialAccessPending === undefined ?
						Boolean(this.initialAccess) : this._initialAccessPending
					if (canUseInitialAccess && this.initialAccess) {
						response = this.initialAccess
						this._initialAccessPending = false
						if (typeof this.$emit === 'function') this.$emit('access-consumed', this.conversationId)
					} else {
						// 普通点击会话及权限失败后的重试，仍按当前职位/简历请求 Limits。
						response = await requestApi({
							Name: 'Chat.MyChat.Limits',
							Content: {
								JobId: this.jobId,
								ResumeId: this.resumeId
							}
						})
					}
					if (!this._alive) return
					const errorMessage = response && Number(response.Code) !== 0 ?
						String(response.ErrorMessage || '').trim() : ''
					if (errorMessage) {
						this.accessReady = false
						this.accessError = errorMessage
						this.limitsErrorMessage = errorMessage
						uni.showModal({
							title: '提示',
							content: errorMessage,
							showCancel: false,
							confirmText: '确定'
						})
						return
					}
					const data = responseData(response)
					this.limitsErrorMessage = ''
					// 与手机端一致，以 Limits 的 IsTop 为准，兼容 Data、根节点及布尔/数字/字符串返回值。
					// 不监听 stickTop 覆盖业务状态，避免云信同步失败或旧列表刷新时把已保存的状态改回去。
					const isTop = data.IsTop !== undefined ? data.IsTop : response.IsTop
					if (isTop !== undefined) {
						this.isPinned = isTop === true || Number(isTop) === 1 || String(isTop).toLowerCase() === 'true'
					}
					// Limits 返回的当前职位位于 Message 中；顶层 JobName 仅作旧数据兼容。
					const limitsMessage = parseObject(data.Message !== undefined ? data.Message : response.Message)
					const jobName = limitsMessage && limitsMessage.JobName !== undefined ? limitsMessage.JobName :
						data.JobName !== undefined ? data.JobName : response.JobName
					if (jobName !== undefined && jobName !== null) this.jobName = String(jobName).trim()
					// 与现有聊天页一致，兼容权限提示位于 Data 或响应根节点的返回结构。
					const successStep = data.SuccessStep || response.SuccessStep
					if (successStep) {
						this.handleSuccessStep(successStep, true)
						return
					}
					if ((data.PersonAccId && String(data.PersonAccId).trim() !== this.personAccId) ||
						(data.EnterpriseAccId && String(data.EnterpriseAccId).trim() !== this.enterpriseAccId)) {
						throw new Error('沟通账号与当前会话不一致')
					}
					this.accessReady = true
					// 进入会话且通过沟通权限校验后获取常用语，不阻塞历史消息和用户资料加载。
					this.loadCommonPhrases()
					this.prepareConversation()
					// SuccessStep 优先处理；Limits 的会话职位与页面职位不一致时，询问是否切换到页面职位。
					const returnedJobIdValue = data.JobId !== undefined ? data.JobId : response.JobId
					const returnedJobId = returnedJobIdValue === undefined || returnedJobIdValue === null ?
						'' : String(returnedJobIdValue).trim()
					const currentJobId = String(this.jobId || '').trim()
					if (returnedJobId && currentJobId && returnedJobId !== currentJobId) {
						uni.showModal({
							title: '提示',
							content: '是否切换聊天职位',
							confirmText: '立即切换',
							cancelText: '取消',
							showCancel: true,
							success: result => {
								if (!result || !result.confirm || !this._alive ||
									String(this.jobId || '').trim() !== currentJobId) return
								// 切换目标是当前页面职位；成功后只追加 type=5 自定义消息，不重新加载历史消息。
								return this.selectJob({
									jobId: currentJobId,
									name: this.detail.jobName || '',
									location: this.detail.jobLocation || '',
									salary: this.detail.jobSalary || ''
								}, {
									previousJobId: returnedJobId
								})
							}
						})
					} else if (returnedJobId && returnedJobId === currentJobId) {
						// 职位一致且 Limits.Message 有内容时，才获取当前简历对应的默认招呼语。
						const limitsMessage = data.Message !== undefined ? data.Message : response.Message
						const hasMessage = typeof limitsMessage === 'string' ? Boolean(limitsMessage.trim()) :
							limitsMessage !== undefined && limitsMessage !== null
						if (hasMessage && !this.skipGreeting) await this.loadChatGreeting(limitsMessage, currentJobId)
					}
				} catch (error) {
					if (this._alive) this.accessError = error.message || '聊天加载失败'
				} finally {
					if (this._alive) this.isCheckingAccess = false
				}
			},
			handleSuccessStep(successStep, isClose) {
				// 权限接口要求后续操作时，停用当前会话并复用统一的页面跳转逻辑。
				if (isClose) this.accessReady = false
				const stepName = String(successStep && successStep.StepName || '').trim()
				uni.showModal({
					content: String(successStep && successStep.Tips || ''),
					confirmText: stepName || '确定',
					success: result => {
						if (result && result.cancel && isClose) this.navigateBack()
						if (result && result.confirm) return this.navigateByStep(stepName, isClose)
					}
				})
			},
			async checkChatLimitsBeforeSend(jobId, resumeId, isCurrent = () => true) {
				const checkedJobId = String(jobId === undefined || jobId === null ? '' : jobId).trim()
				const checkedResumeId = String(resumeId === undefined || resumeId === null ? '' : resumeId).trim()
				if (!checkedJobId || !checkedResumeId) throw new Error('缺少沟通职位或简历信息')
				const conversationId = this.conversationId
				const personAccId = this.personAccId
				const enterpriseAccId = this.enterpriseAccId
				const response = await requestApi({
					Name: 'Chat.MyChat.Limits',
					Content: {
						JobId: checkedJobId,
						ResumeId: checkedResumeId,
						IsSendMsg: true
					}
				})
				if (!this._alive || !isCurrent() || this.conversationId !== conversationId ||
					this.personAccId !== personAccId || this.enterpriseAccId !== enterpriseAccId) return false
				const errorMessage = response && Number(response.Code) !== 0 ?
					String(response.ErrorMessage || '').trim() : ''
				if (errorMessage) {
					uni.showModal({
						title: '提示',
						content: errorMessage,
						showCancel: false,
						confirmText: '确定'
					})
					return false
				}
				const data = responseData(response)
				const mobileHide = data.MobileHide !== undefined ? data.MobileHide : response.MobileHide
				this.mobileHide = mobileHide === true
				const successStep = data.SuccessStep || response.SuccessStep
				if (successStep) {
					this.handleSuccessStep(successStep, false)
					return false
				}
				return true
			},
			navigateByStep(stepName, isClose) {
				if (!this._alive || !this.visible || this.opening) return
				const name = String(stepName || '').trim()
				if (['升级', '立即升级', '立即开通', '申请开通'].includes(name)) return this.requestChatUpgrade()
				if (name === '立即上传') {
					// 资质上传直接在用户点击确认时打开新窗口，保留当前聊天页面。
					const openedWindow = typeof window !== 'undefined' && typeof window.open === 'function' ?
						window.open('http://www.texhr.cn/ehr/qualification/', '_blank') : null
					if (!openedWindow) uni.showToast({
						title: '无法打开新窗口，请检查浏览器设置',
						icon: 'none'
					})
				} else if (name === '发布') {
					const openedWindow = typeof window !== 'undefined' && typeof window.open === 'function' ?
						window.open('http://www.texhr.cn/ehr/jobpost/', '_blank') : null
					if (!openedWindow) uni.showToast({
						title: '无法打开新窗口，请检查浏览器设置',
						icon: 'none'
					})
				} else if (name === '知道了' && isClose) {
					this.navigateBack()
				}
			},
			async requestChatUpgrade() {
				if (this._chatUpgradePromise) return this._chatUpgradePromise
				const conversationId = this.conversationId,
					enterpriseAccId = this.enterpriseAccId
				const isCurrent = () => this._alive && this.visible && !this.opening &&
					this.conversationId === conversationId && this.enterpriseAccId === enterpriseAccId
				if (!isCurrent()) return
				this._chatUpgradePromise = (async () => {
					try {
						// 文档 1504：三个升级入口共用订购服务接口，Type=9 表示直聊数量。
						const response = await requestApi({
							Name: UPGRADE_SERVICE_API,
							Content: {
								Type: 9
							}
						})
						if (!isCurrent()) return
						if (!response || Number(response.Code) !== 0) throw new Error('提交升级申请失败，请重试')
						const data = response.Data === undefined || response.Data === null || response
							.Data === '' ? {} : parseObject(response.Data)
						if (!data || (data.Code !== undefined && Number(data.Code) !== 0)) {
							throw new Error('升级申请返回的数据格式不正确')
						}
						const tips = data.Tips !== undefined ? data.Tips : response.Tips
						uni.showModal({
							title: '提示',
							content: "已成功接收您的需求,工作人员会在1个工作日内与您联系.",
							confirmText: '确定',
							showCancel: false,
							success: result => {
								// 升级申请成功后仅在用户确认 Tips 时返回上一页，旧会话回调不再触发跳转。
								if (result && result.confirm && isCurrent()) this
									.navigateBack()
							}
						})
					} catch (error) {
						if (isCurrent()) uni.showToast({
							title: error.message || '提交升级申请失败，请重试',
							icon: 'none'
						})
					}
				})().finally(() => {
					this._chatUpgradePromise = null
				})
				return this._chatUpgradePromise
			},
			navigateBack() {
				this.$emit('navigate-back', this.conversationId)
			},
			isCurrentChatGreeting(greeting) {
				return Boolean(greeting && this._alive && this.accessReady &&
					this.conversationId === greeting.conversationId &&
					this.personAccId === greeting.personAccId && this.enterpriseAccId === greeting.enterpriseAccId &&
					String(this.jobId || '').trim() === greeting.jobId &&
					String(this.resumeId || '').trim() === greeting.resumeId)
			},
			async loadChatGreeting(limitsMessage, jobId) {
				const greeting = {
					limitsMessage,
					jobId,
					resumeId: String(this.resumeId || '').trim(),
					conversationId: this.conversationId,
					personAccId: this.personAccId,
					enterpriseAccId: this.enterpriseAccId,
					customSent: false,
					textSent: false
				}
				if (!greeting.resumeId || !this.isCurrentChatGreeting(greeting)) return
				// 同一聊天实例保留两条消息的发送进度，重连或重试不能重复发送已经成功的消息。
				if (this.isCurrentChatGreeting(this._chatGreeting)) return this.sendPendingChatGreeting()
				try {
					// PC 企业端传入当前职位和简历，读取 Chat.ChatButton.Get 的 Greetings。
					const response = await requestApi({
						Name: CHAT_BUTTON_API,
						Content: {
							JobId: greeting.jobId,
							ResumeId: greeting.resumeId
						}
					})
					if (!this.isCurrentChatGreeting(greeting)) return
					if (!response || Number(response.Code) !== 0) throw new Error('获取默认招呼语失败')
					const data = typeof response.Data === 'string' ? JSON.parse(response.Data) : response.Data
					if (!data || typeof data !== 'object' || Array.isArray(data) ||
						(data.Code !== undefined && Number(data.Code) !== 0)) throw new Error('默认招呼语数据格式不正确')
					const greetings = data.Greetings !== undefined ? data.Greetings : response.Greetings
					const greetingText = greetings === undefined || greetings === null ? '' : String(greetings)
					if (!greetingText.trim()) throw new Error('未获取到默认招呼语 Greetings')
					this._chatGreeting = {
						...greeting,
						greetingText
					}
					// 云信尚未登录或正在发送其它消息时暂存，服务恢复后继续，不额外读取历史消息。
					await this.sendPendingChatGreeting()
				} catch (error) {
					// 招呼语请求失败不阻断聊天记录与常用语加载，也不向已关闭或已切换的会话发送消息。
					if (this.isCurrentChatGreeting(greeting) && this.visible && !this.opening) {
						uni.showToast({
							title: error.message || '获取默认招呼语失败',
							icon: 'none'
						})
					}
				}
			},
			async sendPendingChatGreeting() {
				if (this._chatGreetingSendPromise) return this._chatGreetingSendPromise
				const greeting = this._chatGreeting
				if (!this.isCurrentChatGreeting(greeting) || greeting.textSent || !this.canSendText || !
					isNimLoggedIn()) return
				this._chatGreetingSendPromise = (async () => {
					// 必须先成功发送 { type: 4, data: Limits.Message }；保留 Message 原对象/字符串，不重新解析。
					if (!greeting.customSent) {
						const sent = await this.sendNimMessage(nim => nim.V2NIMMessageCreator
							.createCustomMessage('',
								JSON.stringify({
									type: 4,
									data: greeting.limitsMessage
								})), undefined,
							() => this.isCurrentChatGreeting(greeting))
						if (!sent) return
						greeting.customSent = true
					}
					// 自定义消息回执成功后再发送 Greetings 文本，发送期间切换会话时不再继续。
					if (!this.isCurrentChatGreeting(greeting) || !this.canSendText || !isNimLoggedIn())
						return
					const sent = await this.sendNimMessage(nim => nim.V2NIMMessageCreator
						.createTextMessage(maskPhoneNumbers(greeting.greetingText, this.mobileHide === true)),
						undefined, () => this.isCurrentChatGreeting(greeting))
					if (sent) greeting.textSent = true
				})().finally(() => {
					this._chatGreetingSendPromise = null
				})
				return this._chatGreetingSendPromise
			},
			prepareConversation() {
				if (!isNimLoggedIn()) {
					const loginError = getNimLoginError()
					if (loginError) return this.handleNimLoginFailed(loginError)
					this.isWaitingForNim = true
					this.historyError = ''
					return
				}
				this.isWaitingForNim = false
				this.historyError = ''
				this.activateConversation()
				this.loadUserProfiles()
				this.loadEarlierMessages(true)
			},
			handleLoginStatus(status) {
				if (status === 1 && this.accessReady) {
					this.prepareConversation()
					this.sendPendingChatGreeting()
				} else if (status !== 1) {
					this.isWaitingForNim = true
					this.historyError = ''
					// 断线后旧黑名单缓存不可用于写入，重新登录并展开菜单时再查询。
					this.blockStatusLoaded = false
					this.releaseCurrentConversation()
				}
			},
			handleNimLoginFailed(error) {
				if (!this._alive) return
				this.isWaitingForNim = false
				this.historyError = error && (error.message || error.desc) || '聊天服务连接失败'
			},
			activateConversation() {
				if (!this.visible || !this.accessReady || !isNimLoggedIn()) return
				// #ifdef H5
				if (document.hidden) return
				// #endif
				setActiveConversationId(this.conversationId)
				getNimInstance().V2NIMLocalConversationService.setCurrentConversation(this.conversationId)
				this.markRead()
			},
			releaseCurrentConversation() {
				this.stopAudio()
				this.clearPendingAudioTranscriptions()
				this.closeComposerPanels()
				// 仅释放本实例拥有的前台会话，避免旧组件销毁时取消新组件的已读状态。
				if (getActiveConversationId() !== this.conversationId) return
				getNimInstance().V2NIMLocalConversationService.setCurrentConversation()
				clearActiveConversationId(this.conversationId)
			},
			async markRead() {
				if (!this.visible || !this.accessReady || !this._alive || !isNimLoggedIn()) return
				// #ifdef H5
				if (document.hidden) return
				// #endif
				const conversationId = this.conversationId
				sendNimP2PReadReceipt(conversationId, this.messages, () => this._alive && this.visible && this
					.accessReady &&
					this.conversationId === conversationId && (typeof document === 'undefined' || !document.hidden)
				).catch(error => {
					console.warn('[PC Chat] 发送已读回执失败', error)
				})
				try {
					await markNimConversationRead(this.conversationId)
					if (this._alive && this.visible) this.$emit('read', this.conversationId)
				} catch (error) {
					console.warn('[PC Chat] 清除未读数失败', error)
				}
			},
			async loadUserProfiles() {
				try {
					// 与历史消息独立获取双方云端资料，头像失败不会阻塞聊天。
					const users = await getNimInstance().V2NIMUserService.getUserListFromCloud([
						this.enterpriseAccId, this.personAccId
					])
					if (!this._alive) return
					this.selfUser = users.find(user => user.accountId === this.enterpriseAccId) || {}
					this.otherUser = users.find(user => user.accountId === this.personAccId) || {}
				} catch (error) {
					console.warn('[PC Chat] 获取云信用户资料失败', error)
				}
			},
			profileAvatar(url, fallback) {
				return !url || this.failedAvatars[url] ? fallback : url
			},
			handleAvatarError(direction) {
				const url = direction === 'self' ? this.selfAvatar : this.otherAvatar
				const fallback = direction === 'self' ? DEFAULT_AVATAR : getTalentAvatar(this.otherUser)
				if (url !== fallback) this.$set(this.failedAvatars, url, true)
			},
			mergeMessages(list) {
				const map = new Map(this.messages.map(message => [messageId(message), message]))
				list.forEach(message => {
					if (!message || message.conversationId !== this.conversationId) return
					if (message.isDelete) map.delete(messageId(message))
					else {
						const id = messageId(message)
						const previous = map.get(id)
						const revoked = (previous && previous.isRevoked) || (this._messageRevokeRefs || []).some(
							refer => matchesRevokeRefer(message, refer))
						map.set(id, revoked ? {
							...message,
							isRevoked: true,
							revokedText: previous && previous.revokedText !== undefined ? previous
								.revokedText : message.revokedText
						} : message)
					}
				})
				// 历史、实时和发送回执可能包含相同消息，按 SDK 消息 ID 去重后再排序。
				this.messages = Array.from(map.values()).sort((a, b) =>
					(Number(a.createTime) || 0) - (Number(b.createTime) || 0) || messageId(a).localeCompare(messageId(
						b)))
				// 正在播放的语音被撤回、删除或替换后立即停止。
				if (this.audioActiveId) {
					const active = this.messages.find(message => messageId(message) === this.audioActiveId)
					if (!active || active.isRevoked || Number(active.messageType) !== 2 ||
						(active.attachment || {}).url !== this._audioSource) this.stopAudio()
				}
			},
			async loadEarlierMessages(initial = false) {
				if (!this._alive || !this.accessReady || !isNimLoggedIn() || this.isLoadingHistory ||
					(!initial && this.historyExhausted)) return
				this.isLoadingHistory = true
				this.historyError = ''
				// 分页锚点独立于消息数组：实时/发送消息不会改变下一页历史的起点。
				const anchor = initial ? undefined : this._oldestHistoryMessage
				const hadHistory = Boolean(this._oldestHistoryMessage)
				try {
					const list = await getNimInstance().V2NIMMessageService.getMessageList({
						conversationId: this.conversationId,
						limit: HISTORY_PAGE_SIZE,
						anchorMessage: anchor,
						direction: 0
					})
					if (!this._alive) return
					if (!Array.isArray(list)) throw new Error('聊天记录格式不正确')
					this.mergeMessages(list)
					if (initial) this.markRead()
					if (!initial || !hadHistory) {
						const sorted = list.slice().sort((a, b) => Number(a.createTime) - Number(b.createTime))
						this._oldestHistoryMessage = sorted[0] || anchor
						this.historyExhausted = list.length < HISTORY_PAGE_SIZE
					}
					if (initial) this.scrollToBottom()
					else if (anchor) {
						this._historyScrollAnchor = this.messageAnchor(messageId(anchor))
						this.scrollToAnchor(this._historyScrollAnchor)
					}
				} catch (error) {
					if (this._alive) this.historyError = error.message || '聊天记录加载失败'
				} finally {
					if (this._alive) this.isLoadingHistory = false
				}
			},
			retryLoad() {
				if (!this.accessReady) this.loadChatAccess()
				else this.prepareConversation()
			},
			handleMessageRevoked(notifications) {
				if (!this._alive) return
				const refs = (Array.isArray(notifications) ? notifications : [])
					.map(item => item && item.messageRefer)
					.filter(refer => refer && refer.conversationId === this.conversationId && (refer.messageClientId ||
						refer.messageServerId))
				if (!refs.length) return
				this._messageRevokeRefs = (this._messageRevokeRefs || []).concat(refs)
				this.mergeMessages(this.messages.filter(message => refs.some(refer => matchesRevokeRefer(message, refer))))
			},
			handleReceiveMessages(list) {
				if (!this._alive || !this.accessReady || !Array.isArray(list)) return
				const current = list.filter(message => message && message.conversationId === this.conversationId)
				if (!current.length) return
				this.mergeMessages(current)
				// 隐藏期间可以缓存消息，但不能标已读；返回页面后再统一清除未读。
				if (this.visible) {
					this.markRead();
					this.scrollToBottom()
				}
			},
			handleMessageImageLoad() {
				// 历史分页期间，图片尺寸变化只需回到旧消息锚点；正常聊天仍滚到底部。
				if (this._historyScrollAnchor) this.scrollToAnchor(this._historyScrollAnchor)
				else this.scrollToBottom()
			},
			messageAnchor(id) {
				return `pc-msg-${encodeURIComponent(id).replace(/%/g, '_')}`
			},
			scrollToAnchor(id) {
				if (id === 'pc-message-bottom') this._historyScrollAnchor = ''
				this.scrollTarget = ''
				this.$nextTick(() => {
					if (this._alive) this.scrollTarget = id
				})
			},
			scrollToBottom() {
				this.scrollToAnchor('pc-message-bottom')
			},
			handleInputKeydown(event) {
				if (event.key !== 'Enter' || this.isComposing || event.isComposing || event.keyCode === 229) return
				if (event.ctrlKey || event.shiftKey) {
					// Ctrl+Enter 在浏览器 textarea 中没有默认换行行为，需要在光标位置插入换行。
					if (event.ctrlKey) {
						event.preventDefault()
						const input = event.target
						const start = input.selectionStart
						this.draft = `${this.draft.slice(0, start)}\n${this.draft.slice(input.selectionEnd)}`.slice(0,
							2000)
						this.$nextTick(() => input.setSelectionRange(start + 1, start + 1))
					}
					return
				}
				event.preventDefault()
				this.sendMessage()
			},
			appendEmoji(emoji) {
				if (!emoji || !emoji.key) return
				// 按完整 key 插入，不能在字数上限处把 [表情名] 截断，否则两端都无法解析。
				if (this.draft.length + emoji.key.length > 2000) {
					uni.showToast({
						title: '输入内容不能超过2000字',
						icon: 'none'
					})
					return
				}
				this.draft += emoji.key
				this.emojiVisible = false
			},
			closeComposerPanels() {
				this.emojiVisible = false
				this.phrasesVisible = false
				this.moreMenuVisible = false
				this.closeMessageContextMenu()
			},
			findRawMessage(message) {
				const id = message && typeof message === 'object' ? message.id : message
				if (id === undefined || id === null) return null
				const targetId = String(id)
				return this.messages.find(item => messageId(item) === targetId) || null
			},
			isTextMessage(message) {
				const rawMessage = this.findRawMessage(message) || message
				return Boolean(rawMessage && Number(rawMessage.messageType) === 0)
			},
			openMessageContextMenu(event, message) {
				// 与手机端一致，只为自己的有效文本消息提供撤回入口。
				const rawMessage = this.findRawMessage(message)
				const isSelf = Boolean(rawMessage && (rawMessage.isSelf || rawMessage.senderId === this.enterpriseAccId))
				if (!this._alive || !this.visible || this.opening || !this.accessReady || this.messageActionId ||
					!isSelf || rawMessage.isRevoked || !this.isTextMessage(rawMessage)) return
				if (event && typeof event.preventDefault === 'function') event.preventDefault()
				if (event && typeof event.stopPropagation === 'function') event.stopPropagation()
				this.emojiVisible = false
				this.phrasesVisible = false
				this.moreMenuVisible = false

				// 固定定位避免被消息滚动区裁剪，同时为视口边缘预留 8px 间距。
				const detail = event && event.detail ? event.detail : {}
				const x = Number(event && event.clientX !== undefined ? event.clientX : detail.x) || 0
				const y = Number(event && event.clientY !== undefined ? event.clientY : detail.y) || 0
				const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : x + 104
				const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : y + 48
				this.messageContextMenu = {
					visible: true,
					left: Math.max(8, Math.min(x, viewportWidth - 104)),
					top: Math.max(8, Math.min(y, viewportHeight - 48)),
					messageId: messageId(rawMessage)
				}
			},
			closeMessageContextMenu() {
				if (!this.messageContextMenu.visible) return
				this.messageContextMenu = {
					visible: false,
					left: 0,
					top: 0,
					messageId: ''
				}
			},
			reEditMessage(message) {
				const rawMessage = this.findRawMessage(message)
				const messageTime = Number(message && message.timestamp) || Number(rawMessage && rawMessage.createTime) ||
					0
				if (!messageTime || Date.now() - messageTime > MESSAGE_REEDIT_LIMIT) {
					uni.showToast({
						title: MESSAGE_REEDIT_EXPIRED_MESSAGE,
						icon: 'none'
					})
					return
				}

				const originalText = message && message.originalText !== undefined ?
					String(message.originalText) : rawMessage && rawMessage.revokedText !== undefined ?
					String(rawMessage.revokedText) : String(rawMessage && rawMessage.text || '')
				if (!originalText) {
					uni.showToast({
						title: '未获取到原消息内容',
						icon: 'none'
					})
					return
				}

				this.draft = originalText
				this.closeComposerPanels()
				this.$nextTick(() => {
					const input = this._inputRoot
					if (input && typeof input.focus === 'function') input.focus()
					else if (input && typeof input.querySelector === 'function') {
						const textarea = input.querySelector('textarea')
						if (textarea) textarea.focus()
					}
				})
			},
			confirmRevokeMessage() {
				const rawMessage = this.findRawMessage(this.messageContextMenu.messageId)
				this.closeMessageContextMenu()
				if (!rawMessage || this.messageActionId) return
				// 与手机端保持一致，真正调用云信撤回前要求用户再次确认。
				uni.showModal({
					title: '撤回消息',
					content: '确定要撤回这条消息吗？',
					confirmText: '撤回',
					confirmColor: '#e64340',
					success: result => {
						if (result && result.confirm) this.revokeMessage(rawMessage)
					}
				})
			},
			markMessageAsRevoked(rawMessage) {
				const targetId = messageId(rawMessage)
				const originalText = rawMessage.text !== undefined ? String(rawMessage.text) : ''
				this.messages = this.messages.map(item => messageId(item) === targetId ? {
					...item,
					isRevoked: true,
					revokedText: originalText
				} : item)
			},
			async revokeMessage(rawMessage) {
				if (!rawMessage || this.messageActionId || !this._alive || !this.visible || this.opening ||
					rawMessage.conversationId !== this.conversationId) return
				const id = messageId(rawMessage)
				const conversationId = this.conversationId
				const isSelf = rawMessage.isSelf || rawMessage.senderId === this.enterpriseAccId
				if (!isSelf || rawMessage.isRevoked || !this.isTextMessage(rawMessage)) return
				const messageService = getNimInstance().V2NIMMessageService
				if (!messageService || typeof messageService.revokeMessage !== 'function') {
					uni.showToast({
						title: '当前聊天服务不支持撤回消息',
						icon: 'none'
					})
					return
				}

				this.messageActionId = id
				try {
					// 必须传 SDK 原始消息对象；展示层消息缺少撤回接口需要的 messageRefer 等字段。
					await messageService.revokeMessage(rawMessage)
					if (!this._alive || this.conversationId !== conversationId) return
					this.markMessageAsRevoked(rawMessage)
					this.$emit('changed')
					if (this.visible && !this.opening) uni.showToast({
						title: '消息已撤回',
						icon: 'none'
					})
				} catch (error) {
					if (this._alive && this.conversationId === conversationId && this.visible && !this.opening) {
						uni.showToast({
							title: isMessageRevokeExpiredError(error) ? MESSAGE_REVOKE_EXPIRED_MESSAGE :
								error && error.message ? error.message : '撤回消息失败',
							icon: 'none'
						})
					}
					console.error('[PC Chat] 撤回消息失败', error)
				} finally {
					if (this._alive && this.messageActionId === id) this.messageActionId = ''
				}
			},
			openMoreMenu() {
				if (!this._alive || !this.visible || this.opening) return
				const wasVisible = this.moreMenuVisible
				this.emojiVisible = false
				this.phrasesVisible = false
				this.moreMenuVisible = true
				// 每次重新展开都查询云信，兼容其它客户端修改黑名单；同一次悬停/点击不重复请求。
				if (!wasVisible && !this.isUpdatingBlockStatus) this.loadBlockStatus()
			},
			handleMoreMenuBlur(event) {
				if (!event.currentTarget.contains(event.relatedTarget)) this.moreMenuVisible = false
			},
			selectMoreAction(key, label) {
				// 屏蔽由面板直接调用 SDK，不能再交给父页的业务占位提示。
				if (key === 'block') return this.handleMessagePermissionAction()
				this.closeComposerPanels()
				this.emitAction(key, label)
			},
			async loadBlockStatus() {
				if (!this._alive || !this.visible || this.opening || this.isCheckingBlockStatus || this
					.isUpdatingBlockStatus) return false
				const personAccId = this.personAccId
				this.isCheckingBlockStatus = true
				this.blockStatusLoaded = false
				this.blockStatusError = ''
				try {
					if (!personAccId) throw new Error('未获取到聊天对象账号')
					if (!isNimLoggedIn()) return false
					const userService = getNimInstance().V2NIMUserService
					if (!userService || typeof userService.checkBlock !== 'function') {
						throw new Error('当前聊天服务不支持黑名单状态查询')
					}
					// 沿用手机端 checkBlock；PC 企业端的屏蔽对象是人才，不能传当前企业账号。
					const blockStatus = await userService.checkBlock([personAccId])
					if (!this._alive || this.personAccId !== personAccId || !isNimLoggedIn()) return false
					if (!blockStatus || typeof blockStatus[personAccId] !== 'boolean') {
						throw new Error('黑名单状态查询结果格式不正确')
					}
					this.isOtherBlocked = blockStatus[personAccId]
					this.blockStatusLoaded = true
					// 查询结束只更新菜单文案，不重新展开已被鼠标移出或 Escape 关闭的菜单。
					return true
				} catch (error) {
					if (this._alive && this.personAccId === personAccId) {
						this.blockStatusError = !isNimLoggedIn() ? '' :
							error && error.message ? error.message : '查询黑名单状态失败'
						console.warn('[PC Chat] 查询用户云信黑名单状态失败', error)
					}
					return false
				} finally {
					if (this._alive && this.personAccId === personAccId) this.isCheckingBlockStatus = false
				}
			},
			async handleMessagePermissionAction() {
				// 查询与写入共用入口锁；切换会话期间不能操作仍显示着的旧人才面板。
				if (!this._alive || !this.visible || this.opening || this.isCheckingBlockStatus || this
					.isUpdatingBlockStatus) return
				if (!this.accessReady) {
					uni.showToast({
						title: this.isCheckingAccess ? '沟通信息加载中，请稍候' : '沟通权限尚未就绪',
						icon: 'none'
					})
					return
				}
				if (!this.personAccId) {
					uni.showToast({
						title: '未获取到聊天对象账号',
						icon: 'none'
					})
					return
				}
				if (!isNimLoggedIn()) return
				// 首次查询或查询失败后的点击只重试查询，用户确认新文案后再点击执行操作。
				if (!this.blockStatusLoaded) return this.loadBlockStatus()
				const personAccId = this.personAccId
				const shouldRemoveFromBlockList = this.isOtherBlocked
				const methodName = shouldRemoveFromBlockList ? 'removeUserFromBlockList' : 'addUserToBlockList'
				this.isUpdatingBlockStatus = true
				try {
					const userService = getNimInstance().V2NIMUserService
					if (!userService || typeof userService[methodName] !== 'function') {
						throw new Error('当前聊天服务不支持黑名单操作')
					}
					// 与手机端使用相同 SDK 写入云端黑名单；成功后才更新本地状态，失败保留原状态便于重试。
					await userService[methodName](personAccId)
					if (!this._alive || this.personAccId !== personAccId || !isNimLoggedIn()) return
					this.isOtherBlocked = !shouldRemoveFromBlockList
					this.closeComposerPanels()
					if (this.visible && !this.opening) {
						uni.showToast({
							title: shouldRemoveFromBlockList ? '取消屏蔽成功' : '屏蔽成功',
							icon: 'success'
						})
					}
				} catch (error) {
					console.warn('[PC Chat] 更新用户云信黑名单状态失败', error)
					// 父页为每个会话创建独立面板；旧请求完成后不能更新新会话，也不能弹出过期提示。
					if (this._alive && this.personAccId === personAccId && this.visible && !this.opening) {
						uni.showToast({
							title: error && error.message ? error.message : shouldRemoveFromBlockList ?
								'取消屏蔽失败' : '屏蔽失败',
							icon: 'none'
						})
					}
				} finally {
					if (this._alive && this.personAccId === personAccId) this.isUpdatingBlockStatus = false
				}
			},
			toggleEmojiPanel() {
				this.emojiVisible = !this.emojiVisible
				this.phrasesVisible = false
				this.moreMenuVisible = false
			},
			togglePhrasePanel() {
				this.phrasesVisible = !this.phrasesVisible
				this.emojiVisible = false
				this.moreMenuVisible = false
				// 成功返回空列表也视为已加载，避免每次打开都重复请求；失败则允许重新获取。
				if (this.phrasesVisible && !this.commonPhrasesLoaded) this.loadCommonPhrases()
			},
			switchJob() {
				this.closeComposerPanels()
				this.loadJobList()
			},
			closeJobPicker() {
				this.jobPickerVisible = false
			},
			async loadJobList() {
				if (!this._alive || this.isLoadingJobs) return
				this.jobPickerVisible = true
				this.isLoadingJobs = true
				this.jobListError = ''
				try {
					// 职位切换固定读取首批 50 条，接口字段 pageSize 按服务端约定保留小写 S。
					const response = await requestApi({
						Name: JOB_LIST_GET_API,
						Content: {
							Start: 0,
							pageSize: 50
						}
					})
					if (!this._alive) return
					if (!response || Number(response.Code) !== 0) throw new Error('获取职位列表失败')
					let data = response.Data
					if (typeof data === 'string') data = JSON.parse(data)
					if (Array.isArray(data)) data = {
						Rows: data
					}
					if (!data || typeof data !== 'object') data = response
					if (data.Code !== undefined && Number(data.Code) !== 0) throw new Error('获取职位列表失败')
					const rows = Array.isArray(data.Rows) ? data.Rows : Array.isArray(data.List) ? data.List :
						(Array.isArray(response.Rows) ? response.Rows : [])
					this.jobList = rows.map((item, index) => {
						const name = responseValue(item, ['JobName', 'Name', 'PositionName', 'Title']) ||
							'未命名职位'
						const location = responseValue(item, ['Location', 'JobLocation', 'WorkLocation',
							'Address', 'Area'
						]) || '-'
						const salary = responseValue(item, ['Salary', 'SalaryText', 'Pay']) || '-'
						return {
							key: responseValue(item, ['JobId', 'Id', 'ID']) || `job-${index}`,
							jobId: responseValue(item, ['JobId', 'Id', 'ID']),
							name,
							location,
							salary
						}
					})
				} catch (error) {
					if (!this._alive) return
					this.jobList = []
					this.jobListError = error.message || '获取职位列表失败，请重试'
				} finally {
					if (this._alive) this.isLoadingJobs = false
				}
			},
			async selectJob(job, options = {}) {
				if (!job || !this._alive || !this.visible || this.opening || this.isSwitchingJob) return
				const targetJobId = responseValue(job, ['jobId', 'JobId', 'id', 'Id'])
				if (!targetJobId) return
				// Limits 提示切换时，旧职位使用接口返回值，不能把页面职位误判为已经切换成功。
				const previousJobId = options.previousJobId === undefined || options.previousJobId === null ?
					String(this.jobId || '').trim() : String(options.previousJobId).trim()
				if (targetJobId === previousJobId) {
					this.closeJobPicker()
					uni.showToast({
						title: '该职位是当前沟通职位，无需切换',
						icon: 'none'
					})
					return
				}
				if (!this.accessReady || !this.personAccId || !this.enterpriseAccId || !this.conversationId) {
					uni.showToast({
						title: '沟通信息尚未就绪',
						icon: 'none'
					})
					return
				}

				const conversationId = this.conversationId
				this.isSwitchingJob = true
				const jobId = this.jobId
				const resumeId = this.resumeId
				const personAccId = this.personAccId
				const enterpriseAccId = this.enterpriseAccId
				const isCurrent = () => this._alive && this.visible && !this.opening &&
					this.conversationId === conversationId && this.jobId === jobId && this.resumeId === resumeId &&
					this.personAccId === personAccId && this.enterpriseAccId === enterpriseAccId
				let hasStartedChange = false
				let switchedJob = null
				let enterprise = null
				try {
					await ensureChatLimitsBeforeChangeJob(targetJobId, resumeId)
					if (!isCurrent()) return
					hasStartedChange = true
					// 职位切换接口由移动端共用：成功返回 Enterprise 后，再通知云信双方更新职位上下文。
					const response = await requestApi({
						Name: CHANGE_CHAT_JOB_API,
						Content: {
							PersonAccId: this.personAccId,
							EnterpriseAccId: this.enterpriseAccId,
							JobId: targetJobId,
							IsMessage: true
						}
					})
					if (!this._alive) return
					if (!response || Number(response.Code) !== 0) throw new Error('切换聊天职位失败')
					let data = response.Data
					if (typeof data === 'string') data = JSON.parse(data)
					data = data && typeof data === 'object' && !Array.isArray(data) ? data : {}
					if (data.Code !== undefined && Number(data.Code) !== 0) throw new Error('切换聊天职位失败')
					enterprise = parseObject(data.Enterprise !== undefined ? data.Enterprise : response.Enterprise)
					if (!enterprise) throw new Error('切换聊天职位失败：未返回 Enterprise')
					switchedJob = {
						...job,
						jobId: responseValue(enterprise, ['JobId', 'Id', 'ID']) || targetJobId,
						name: responseValue(enterprise, ['JobName', 'Name', 'PositionName', 'Title']) || job.name,
						location: responseValue(enterprise, ['Location', 'JobLocation', 'WorkLocation', 'Address',
							'Area'
						]) || job.location,
						salary: responseValue(enterprise, ['Salary', 'SalaryText', 'Pay']) || job.salary
					}

					if (!isNimLoggedIn()) return
					const nim = getNimInstance()
					const messageService = nim && nim.V2NIMMessageService
					const messageCreator = nim && nim.V2NIMMessageCreator
					if (!this.conversationId || !messageService || typeof messageService.sendMessage !== 'function' ||
						!messageCreator || typeof messageCreator.createCustomMessage !== 'function') {
						throw new Error('当前聊天服务不支持发送自定义消息')
					}
					// 切换成功后发送固定业务消息体，data 必须是接口返回的 Enterprise 原对象。
					const customMessage = messageCreator.createCustomMessage('', JSON.stringify({
						type: 5,
						data: enterprise
					}))
					const canSend = await this.checkChatLimitsBeforeSend(targetJobId, this.resumeId,
						() => this._alive && this.visible && !this.opening && this.conversationId ===
						conversationId)
					if (!canSend) return
					const result = await messageService.sendMessage(customMessage, this.conversationId)
					if (!result || !result.message) throw new Error('职位切换自定义消息发送失败')
					if (!this._alive) return
					// 仅合并新消息回执，保留已有消息与历史分页锚点，不重新初始化或读取历史消息。
					this.mergeMessages([result.message])
					this.scrollToBottom()
					this.$emit('changed')
				} catch (error) {
					if (!hasStartedChange && !isCurrent()) return
					if (error && error.chatLimitsSuccessStep) {
						if (isCurrent()) this.handleSuccessStep(error.chatLimitsSuccessStep, false)
						return
					}
					if (this._alive) uni.showToast({
						title: switchedJob ?
							'职位已切换，但消息发送失败' : error.message || '切换聊天职位失败',
						icon: 'none'
					})
				} finally {
					if (this._alive) {
						this.isSwitchingJob = false
						if (switchedJob) {
							// 业务切换已成功，即便云信发送失败也要同步当前职位，避免显示旧状态。
							this.jobName = switchedJob.name || this.jobName
							this.closeJobPicker()
							this.$emit('action', {
								key: 'job-switched',
								label: '选择职位',
								job: switchedJob,
								enterprise,
								jobId: targetJobId,
								previousJobId,
								conversationId: this.conversationId
							})
						}
					}
				}
			},
			async loadCommonPhrases() {
				if (!this._alive || this.isLoadingCommonPhrases) return
				this.isLoadingCommonPhrases = true
				this.commonPhrasesError = ''
				try {
					const response = await requestApi({
						Name: COMMON_LANGUAGE_GET_API,
						Content: ''
					})
					if (!this._alive) return
					if (!response || Number(response.Code) !== 0) throw new Error('获取常用语失败')
					const data = typeof response.Data === 'string' ? JSON.parse(response.Data) : response.Data
					if (data && data.Code !== undefined && Number(data.Code) !== 0) throw new Error('获取常用语失败')
					if (!data || !Array.isArray(data.Rows)) throw new Error('常用语列表格式不正确')
					// 沿用手机端的 Msg / Id / IsTop 结构：过滤空文本，置顶优先，其余保持接口顺序。
					this.commonPhrases = data.Rows.map((item, index) => {
						const message = item && typeof item.Msg === 'string' ? item.Msg.trim() : ''
						if (!message) return null
						return {
							id: item.Id ? String(item.Id) : null,
							key: item.Id ? String(item.Id) : `phrase-${index}`,
							message,
							displayMessage: message.replace(/\s*(?:\\+[rn]|[\r\n\u2028\u2029])+\s*/g, ' '),
							isTop: Boolean(item.IsTop),
							originalIndex: index
						}
					}).filter(Boolean).sort((left, right) =>
						left.isTop !== right.isTop ? (left.isTop ? -1 : 1) : left.originalIndex - right
						.originalIndex)
					this.commonPhrasesLoaded = true
				} catch (error) {
					if (!this._alive) return
					this.commonPhrases = []
					this.commonPhrasesLoaded = false
					this.commonPhrasesError = '常用语加载失败，点击重试'
					console.warn('[PC Chat] 获取常用语失败', error)
				} finally {
					if (this._alive) this.isLoadingCommonPhrases = false
				}
			},
			async sendCommonPhrase(phrase) {
				if (!this._alive || !this.canSendText || !phrase || !phrase.message) return
				this.sendingPhraseKey = phrase.key
				// 直接发送常用语，不借用或覆盖输入框草稿；失败保留浮层，便于用户重试。
				const sent = await this.sendTextMessage(phrase.message)
				if (!this._alive) return
				this.sendingPhraseKey = ''
				if (sent) this.phrasesVisible = false
			},
			async sendMessage() {
				if (!this.canSend) return
				const draft = this.draft
				return this.sendTextMessage(draft, draft)
			},
			async sendTextMessage(text, draftSnapshot) {
				if (typeof text !== 'string' || !text.trim()) return false
				// 文本、表情和常用语都交给统一发送入口，不单独绕过黑名单查询。
				return this.sendNimMessage(nim => nim.V2NIMMessageCreator.createTextMessage(maskPhoneNumbers(text
					.trim(), this.mobileHide === true)), draftSnapshot)
			},
			async checkOtherBlockedBeforeSend(nim, personAccId) {
				const conversationId = this.conversationId
				try {
					const userService = nim.V2NIMUserService
					if (!personAccId || !userService || typeof userService.checkBlock !== 'function') {
						throw new Error('当前聊天服务无法查询人才黑名单状态')
					}
					// 每条消息发送前重新查云信，不依赖更多菜单缓存；仅查询，不与菜单的屏蔽写入争用状态。
					const blockStatus = await userService.checkBlock([personAccId])
					if (!blockStatus || typeof blockStatus[personAccId] !== 'boolean') {
						throw new Error('黑名单状态查询结果格式不正确')
					}
					const isBlocked = blockStatus[personAccId]
					if (isBlocked && this._alive && this.visible && !this.opening && this.accessReady &&
						isNimLoggedIn() &&
						this.personAccId === personAccId && this.conversationId === conversationId) {
						uni.showToast({
							title: BLOCKED_USER_SEND_WARNING,
							icon: 'none',
							duration: 2500
						})
					}
					return isBlocked
				} catch (error) {
					// 自己屏蔽对方只提示、不拦截；查询异常也继续发送，由发送接口判断是否被人才屏蔽。
					console.warn('[PC Chat] 发送前查询黑名单状态失败，继续发送消息', error)
					return false
				}
			},
			async sendNimMessage(createMessage, draftSnapshot, isCurrent = () => true) {
				// 与消息类型无关的发送入口：统一查询、发送锁、错误码提示和成功回执处理。
				if (!this._alive || !this.canSendText || typeof createMessage !== 'function') return false
				if (!this.conversationId || !isNimLoggedIn()) {
					return false
				}
				const conversationId = this.conversationId
				const personAccId = this.personAccId
				this.isSending = true
				try {
					const nim = getNimInstance()
					const jobId = this.jobId
					const resumeId = this.resumeId
					const canSend = await this.checkChatLimitsBeforeSend(jobId, resumeId, () => isCurrent() &&
						String(this.jobId || '') === String(jobId || '') && String(this.resumeId || '') === String(
							resumeId || ''))
					if (!canSend) return false
					await this.checkOtherBlockedBeforeSend(nim, personAccId)
					// 查询期间可能切换会话或关闭页面，不能在旧面板查询完成后继续发消息。
					if (!isCurrent() || !this._alive || !this.visible || this.opening || !this.accessReady ||
						this.conversationId !== conversationId || this.personAccId !== personAccId) return false
					if (!isNimLoggedIn()) return false
					const result = await nim.V2NIMMessageService.sendMessage(createMessage(nim), conversationId)
					// 保留失败回执上的 code，让 102426 也能走人才屏蔽提示。
					if (!result || !result.message) throw result || new Error('消息发送失败')
					// 即使用户切走了，发送成功也只清除对应会话的原草稿；保留发送期间追加的输入。
					if (draftSnapshot !== undefined && this.drafts[conversationId] === draftSnapshot) {
						this.$set(this.drafts, conversationId, '')
					}
					if (!this._alive || this.conversationId !== conversationId || this.personAccId !== personAccId)
						return true
					this.mergeMessages([result.message])
					this.scrollToBottom()
					this.$emit('changed')
					return true
				} catch (error) {
					if (this._alive && this.visible && !this.opening && this.conversationId === conversationId &&
						this.personAccId === personAccId) {
						if (getSendFailureMessage(error) == TALENT_BLOCKED_SEND_MESSAGE) {
							uni.showModal({
								title: '提示',
								content: getSendFailureMessage(error),
								confirmText: '知道了',
								success: result => {}
							})
						} else {
							uni.showToast({
								title: getSendFailureMessage(error),
								icon: 'none'
							})
						}
					}
					return false
				} finally {
					if (this._alive) {
						this.isSending = false
						// 普通消息占用发送锁时，等待其完成后继续暂存的招呼语；招呼语内部不递归触发。
						if (!this._chatGreetingSendPromise) this.sendPendingChatGreeting()
					}
				}
			},
			async togglePinned() {
				if (!this._alive || !this.visible || this.isPinning || this.opening) return
				if (!this.accessReady) {
					uni.showToast({
						title: this.isCheckingAccess ? '沟通信息加载中，请稍候' : '沟通权限尚未就绪',
						icon: 'none'
					})
					return
				}
				if (!this.personAccId || !this.enterpriseAccId) {
					uni.showToast({
						title: '未获取到会话账号信息',
						icon: 'none'
					})
					return
				}
				if (!this.conversationId || !isNimLoggedIn()) {
					return
				}
				const conversationId = this.conversationId
				const value = !this.isPinned
				let saved = false
				let toastTitle = ''
				this.isPinning = true
				try {
					// PC 企业端仍按双方身份传参；先保存业务状态，失败时不调用云信或提前更改界面。
					const response = await requestApi({
						Name: 'Chat.Chat.Save',
						Content: {
							PersonAccId: this.personAccId,
							EnterpriseAccId: this.enterpriseAccId,
							IsTop: value
						}
					})
					const responseCode = response && response.Code !== undefined ? Number(response.Code) : NaN
					if (responseCode !== 0) {
						if (responseCode === 4400002) throw new Error('置顶数量已达上限')
						throw new Error(
							`更新置顶状态失败，业务错误码：${response && response.Code !== undefined ? response.Code : 'unknown'}`
						)
					}
					// Save 可不返回 Data，空字符串同样视为空对象；非空 JSON 必须是合法对象。
					let data = response.Data
					if (typeof data === 'string') {
						try {
							data = data.trim() ? JSON.parse(data) : {}
						} catch (error) {
							throw new Error('保存会话接口返回的数据格式不正确')
						}
					}
					data = data === undefined || data === null ? {} : data
					if (typeof data !== 'object' || Array.isArray(data)) throw new Error('保存会话接口返回的数据格式不正确')
					const dataCode = data.Code !== undefined ? Number(data.Code) : 0
					if (dataCode !== 0) {
						if (dataCode === 4400002) throw new Error('置顶数量已达上限')
						throw new Error(`更新置顶状态失败，数据错误码：${data.Code}`)
					}
					// 与手机端一致，业务保存后立即刷新按钮和列表；云信同步失败也不回滚已保存的状态。
					saved = true
					if (this._alive) {
						this.isPinned = value
						this.$emit('pin-changed', {
							conversationId,
							isPinned: value
						})
					}
					const conversationService = getNimInstance().V2NIMLocalConversationService
					if (!conversationService || typeof conversationService.stickTopConversation !== 'function') {
						throw new Error('当前网易云信 SDK 不支持会话置顶')
					}
					// 组件已切换或卸载时仍完成原会话的 SDK 同步，但不再更新其他聊天区或弹出提示。
					await conversationService.stickTopConversation(conversationId, value)
					if (this._alive) this.$emit('changed')
					toastTitle = value ? '会话已置顶' : '已取消置顶'
				} catch (error) {
					toastTitle = saved ? '状态已保存，会话列表同步失败' : error && error.message ? error.message : '更新置顶状态失败'
					console.error('[PC Chat] 更新会话置顶状态失败', error)
				} finally {
					if (this._alive) this.isPinning = false
				}
				if (this._alive && this.visible && toastTitle) uni.showToast({
					title: toastTitle,
					icon: 'none'
				})
			},
			previewImage(url) {
				uni.previewImage({
					current: url,
					urls: this.displayMessages.filter(row => row.type === 'image').map(row => row.url)
				})
			},
			clearPendingAudioTranscriptions() {
				Object.keys(this.audioTranscriptions).forEach(id => {
					if (this.audioTranscriptions[id].status === 'loading') this.$delete(this.audioTranscriptions,
						id)
				})
			},
			async transcribeAudioMessage(message) {
				if (!this._alive || !this.visible || this.opening || !this.accessReady) return
				const rawMessage = this.findRawMessage(message)
				if (!rawMessage || rawMessage.isRevoked || Number(rawMessage.messageType) !== 2 ||
					rawMessage.conversationId !== this.conversationId) return
				if (!isNimLoggedIn()) {
					uni.showToast({
						title: '聊天连接已断开，请稍后重试',
						icon: 'none'
					})
					return
				}
				const id = messageId(rawMessage)
				const attachment = rawMessage.attachment || {}
				const previous = this.audioTranscriptions[id]
				if (previous && previous.url === attachment.url && previous.status !== 'error') return
				const conversationId = this.conversationId
				const state = {
					url: attachment.url,
					status: 'loading',
					text: '',
					error: ''
				}
				this.$set(this.audioTranscriptions, id, state)
				// 消息被撤回、删除、替换或面板离开后，旧请求不能覆盖新状态。
				const isCurrent = () => {
					const current = this.findRawMessage(id)
					return this._alive && this.visible && this.conversationId === conversationId &&
						this.audioTranscriptions[id] === state && current && !current.isRevoked &&
						Number(current.messageType) === 2 && (current.attachment || {}).url === state.url
				}
				let errorText = '语音转文字失败，请重试'
				try {
					if (!attachment.url) {
						errorText = '语音地址无效，无法转文字'
						throw new Error(errorText)
					}
					const service = getNimInstance().V2NIMMessageService
					if (!service || typeof service.voiceToText !== 'function') {
						errorText = '当前聊天服务不支持语音转文字'
						throw new Error(errorText)
					}
					// V2 接口的 duration 使用毫秒，不能使用气泡展示时向上取整的秒数。
					const duration = Number(attachment.duration)
					const measured = Number(this.audioDurations[id]) * 1000
					const result = await service.voiceToText({
						voiceUrl: attachment.url,
						duration: Number.isFinite(duration) && duration > 0 ? duration : Number.isFinite(
							measured) && measured > 0 ? measured : 0
					})
					if (!isCurrent()) return
					const text = typeof result === 'string' ? result.trim() : ''
					if (!text) {
						errorText = '未识别到文字，请重试'
						throw new Error(errorText)
					}
					this.$set(this.audioTranscriptions, id, {
						...state,
						status: 'success',
						text
					})
				} catch (error) {
					if (isCurrent()) {
						this.$set(this.audioTranscriptions, id, {
							...state,
							status: 'error',
							error: errorText
						})
						console.warn('[PC Chat] 语音转文字失败', error)
					}
				} finally {
					if (this._alive && this.audioTranscriptions[id] === state) this.$delete(this.audioTranscriptions,
						id)
				}
			},
			audioButtonLabel(message) {
				const duration = message.durationSeconds ? `，${message.durationSeconds}秒` : ''
				if (this.audioActiveId === message.id) return this.audioState === 'loading' ? '正在加载，点击取消' : '停止播放语音'
				return `播放语音${duration}`
			},
			playAudioMessage(message) {
				if (!this._alive || !this.visible || this.opening) return
				if (!this._audioController) {
					this._audioController = createPcAudioPlayer({
						onState: (id, state) => {
							this.audioActiveId = id;
							this.audioState = state
						},
						onDuration: (id, seconds) => {
							if (this._alive) this.$set(this.audioDurations, id, seconds)
						},
						onError: title => {
							if (this._alive && this.visible) uni.showToast({
								title,
								icon: 'none'
							})
						}
					})
				}
				this._audioSource = message.url
				this._audioController.play(message)
			},
			stopAudio() {
				if (this._audioController) this._audioController.destroy()
				this._audioController = null
				this._audioSource = ''
			},
			emitAction(key, label) {
				if (key === 'switch-job') return this.switchJob()
				if (key === 'publish-job') this.closeJobPicker()
				// 所有业务操作统一携带当前职位与简历，后续接入页面时无需重新猜测对应关系。
				this.$emit('action', {
					key,
					label,
					jobId: this.jobId,
					resumeId: this.resumeId,
					personAccId: this.personAccId,
					enterpriseAccId: this.enterpriseAccId,
					chatByQRcode: this.detail.chatByQRcode
				})
			}
		}
	}
</script>

<style lang="scss" scoped>
	.chat-panel {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		min-height: 0;
		overflow: hidden;
	}

	.job-picker-mask {
		position: fixed;
		z-index: 20;
		top: 0;
		right: 0;
		bottom: 0;
		left: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, .28);
	}

	.job-picker {
		box-sizing: border-box;
		width: min(520px, calc(100vw - 48px));
		max-height: min(520px, calc(100vh - 48px));
		padding: 0 20px 20px;
		overflow: hidden;
		background: #fff;
		border-radius: 4px;
		box-shadow: 0 8px 28px rgba(0, 0, 0, .18);
	}

	.job-picker-header {
		display: flex;
		align-items: center;
		min-height: 58px;
		border-bottom: 1px solid #edf0f3;
	}

	.job-picker-title {
		flex: 1;
		min-width: 0;
		font-size: 16px;
		color: #30353a;
	}

	.job-picker-close {
		flex: 0 0 28px;
		width: 28px;
		height: 28px;
		padding: 0;
		margin-left: 12px;
		border: 0;
		font-size: 24px;
		line-height: 26px;
		color: #9ca4ab;
		background: transparent;
		cursor: pointer;
	}

	.job-picker-close:hover {
		color: #4c555d;
	}

	.job-picker-state {
		padding: 36px 0;
		text-align: center;
		font-size: 14px;
		color: #929ba4;
	}

	.job-picker-state--error {
		color: #c65d5d;
	}

	.job-picker-empty {
		display: flex;
		align-items: center;
		flex-direction: column;
		padding: 42px 0 28px;
		font-size: 14px;
		color: #7d8790;
	}

	.job-publish-button {
		min-width: 96px;
		height: 34px;
		padding: 0 18px;
		margin-top: 22px;
		border: 0;
		border-radius: 3px;
		font-size: 14px;
		color: #fff;
		background: #f37324;
		cursor: pointer;
	}

	.job-picker-list {
		max-height: 400px;
	}

	.job-picker-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		box-sizing: border-box;
		width: 100%;
		min-height: 64px;
		padding: 10px 4px;
		border: 0;
		border-bottom: 1px solid #f0f2f4;
		text-align: left;
		background: #fff;
		cursor: pointer;

		&::after {
			border: 0;
		}
	}

	.job-picker-item:hover {
		background: #fff6f0;
	}

	.job-picker-item-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 14px;
		color: #333b42;
	}

	.job-picker-item-detail {
		flex: 0 0 auto;
		max-width: 58%;
		margin-left: 16px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 13px;
		color: #7d8790;
	}

	.chat-panel-header {
		position: relative;
		display: flex;
		align-items: center;
		flex: 0 0 49px;
		box-sizing: border-box;
		padding: 0 18px;
		border-bottom: 1px solid #eceff1;
	}

	.job-context {
		display: flex;
		align-items: center;
		max-width: 46%;
		font-size: 12px;
		color: #929ba4;
	}

	.job-name {
		max-width: 155px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.action-link {
		flex-shrink: 0;
		margin-left: 8px;
		font-size: 12px;
		color: #f37324;
		cursor: pointer;
	}

	.chat-title {
		position: absolute;
		left: 56%;
		max-width: 25%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 16px;
		color: #666;
		transform: translateX(-50%);
	}

	.resume-link {
		margin-left: auto;
	}

	.message-scroll {
		flex: 1;
		height: 0;
		min-height: 0;
	}

	.message-content {
		box-sizing: border-box;
		padding: 20px 24px 0;
	}

	.history-state,
	.message-state,
	.time-divider {
		text-align: center;
		font-size: 12px;
		line-height: 20px;
		color: #a1a6aa;
	}

	.history-state {
		padding-bottom: 4px;
		cursor: pointer;
	}

	.message-state {
		padding: 22px 0;
	}

	.message-state--error {
		color: #f37324;
		cursor: pointer;
	}

	.time-divider {
		margin: 20px 0;
	}

	.revoked-message {
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.revoked-message-edit {
		margin-left: 8px;
		color: #f37324;
		cursor: pointer;

		&:hover {
			text-decoration: underline;
		}
	}

	.message-row {
		display: flex;
		align-items: flex-start;
		margin-bottom: 16px;

		&.self {
			flex-direction: row-reverse;

			.message-avatar {
				margin: 0 0 0 14px;
			}

			.message-bubble {
				background: #fff1e8;
			}

			.message-bubble::before {
				left: auto;
				right: -6px;
				border-left: 6px solid #fff1e8;
				border-right: 0;
			}
		}
	}

	.message-row--person-card {
		display: block;
	}

	.person-message-card {
		box-sizing: border-box;
		width: 100%;
		min-height: 102px;
		padding: 16px 14px;
		border: 1px solid #f1f2f3;
		background: #fff;
		box-shadow: 0 1px 2px rgba(0, 0, 0, .05);
		cursor: pointer;
	}

	.person-message-name {
		display: block;
		overflow: hidden;
		font-size: 16px;
		line-height: 24px;
		color: #f37324;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.person-message-meta,
	.person-message-intention {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		min-width: 0;
		font-size: 14px;
		line-height: 22px;
		color: #65717b;
	}

	.person-message-meta {
		margin-top: 4px;
	}

	.person-message-meta-item {
		display: inline-flex;
		align-items: center;
		white-space: nowrap;

		&+.person-message-meta-item {
			margin-left: 10px;
			padding-left: 10px;
			border-left: 1px solid #e5e8eb;
		}
	}

	.person-message-intention {
		gap: 18px;
		margin-top: 4px;
	}

	.person-message-intention-item {
		display: inline-flex;
		align-items: center;
		min-width: 0;
		white-space: nowrap;
	}

	.person-message-icon {
		flex: 0 0 15px;
		width: 15px;
		height: 15px;
		margin-right: 5px;
		opacity: .7;
	}

	.message-avatar {
		flex: 0 0 44px;
		width: 44px;
		height: 44px;
		margin-right: 14px;
		border-radius: 50%;
	}

	.message-bubble {
		position: relative;
		box-sizing: border-box;
		max-width: 66%;
		min-height: 42px;
		margin-top: 4px;
		padding: 11px 16px;
		border-radius: 4px;
		font-size: 14px;
		line-height: 21px;
		color: #65717b;
		background: #edf0f2;
		white-space: pre-wrap;
		overflow-wrap: anywhere;

		&::before {
			position: absolute;
			top: 12px;
			left: -6px;
			width: 0;
			height: 0;
			content: '';
			border-top: 6px solid transparent;
			border-bottom: 6px solid transparent;
			border-right: 6px solid #edf0f2;
		}
	}

	.message-bubble--image {
		padding: 5px;
		cursor: pointer;
	}

	.message-bubble--text {
		padding-top: 8px;
		padding-bottom: 8px;
	}

	// 使用行内文本流，避免 flex 把表情之间的换行限制在某个文本片段内。
	.message-text {
		max-width: 100%;
	}

	.message-text-copy {
		max-width: 100%;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.message-emoji {
		display: inline-block;
		width: 28px;
		height: 28px;
		margin: 0 2px;
		vertical-align: middle;
	}

	.message-audio {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-width: 0;
		max-width: 66%;
	}

	.audio-controls {
		display: flex;
		align-items: center;
		max-width: 100%;

		.message-bubble--audio {
			max-width: 100%;
		}
	}

	.message-row.self {
		.message-audio {
			align-items: flex-end;
		}

		.audio-controls {
			flex-direction: row-reverse;
		}
	}

	.audio-transcribe-button {
		flex-shrink: 0;
		margin: 4px 10px 0;
		padding: 0;
		border: 0;
		font-size: 13px;
		line-height: 24px;
		color: #f37324;
		background: transparent;
		cursor: pointer;

		&::after {
			border: 0;
		}

		&:hover:not(:disabled) {
			text-decoration: underline;
		}

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: 3px;
		}

		&:disabled {
			color: #9199a0;
			cursor: default;
		}
	}

	.audio-transcription {
		max-width: 100%;
		margin-top: 8px;
		user-select: text;

		&::before {
			display: none;
		}

		&--error {
			color: #c85022;
		}
	}

	.message-bubble--audio {
		display: flex;
		align-items: center;
		flex: 0 1 auto;
		height: 44px;
		min-width: 120px;
		margin-right: 0;
		margin-left: 0;
		border: 0;
		text-align: left;
		cursor: pointer;

		&::after {
			border: 0;
		}

		&:hover {
			filter: brightness(.97);
		}

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: 3px;
		}

		&.audio-active {
			color: #f37324;
		}
	}

	.audio-indicator {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: 0 0 20px;
		width: 20px;
		height: 20px;
	}

	.audio-play-icon {
		font-family: Arial, sans-serif;
		font-size: 14px;
		line-height: 20px;
	}

	.audio-spinner {
		box-sizing: border-box;
		width: 14px;
		height: 14px;
		border: 2px solid #f0c7ad;
		border-top-color: #f37324;
		border-radius: 50%;
		animation: audio-spin .8s linear infinite;
	}

	.audio-waveform {
		display: flex;
		align-items: center;
		flex: 0 0 25px;
		height: 20px;
		margin-left: 8px;

		.audio-wave-bar {
			width: 3px;
			height: 8px;
			margin-right: 2px;
			border-radius: 1px;
			background: currentColor;
		}

		.audio-wave-bar:nth-child(2),
		.audio-wave-bar:nth-child(4) {
			height: 14px;
		}

		.audio-wave-bar:nth-child(3) {
			height: 20px;
		}

		&--playing .audio-wave-bar {
			animation: audio-wave .9s ease-in-out infinite;
		}

		&--playing .audio-wave-bar:nth-child(2n) {
			animation-delay: .2s;
		}

		&--playing .audio-wave-bar:nth-child(3) {
			animation-delay: .4s;
		}
	}

	.audio-duration {
		flex-shrink: 0;
		margin-left: auto;
		padding-left: 8px;
		font-size: 13px;
		line-height: 20px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	@keyframes audio-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes audio-wave {

		0%,
		100% {
			transform: scaleY(.45);
		}

		50% {
			transform: scaleY(1);
		}
	}

	@media (prefers-reduced-motion: reduce) {

		.audio-spinner,
		.audio-waveform--playing .audio-wave-bar {
			animation: none;
		}
	}

	.message-image {
		display: block;
		width: 230px;
		max-width: 100%;
		border-radius: 3px;
	}

	.message-bottom {
		height: 12px;
	}

	.message-context-menu {
		position: fixed;
		z-index: 30;
		box-sizing: border-box;
		width: 96px;
		padding: 4px 0;
		border: 1px solid #e5e8eb;
		border-radius: 4px;
		background: #fff;
		box-shadow: 0 3px 12px rgba(0, 0, 0, .12);
	}

	.message-context-menu-item {
		display: block;
		box-sizing: border-box;
		width: 100%;
		height: 38px;
		margin: 0;
		padding: 0 16px;
		border: 0;
		border-radius: 0;
		font-size: 13px;
		line-height: 38px;
		text-align: left;
		color: #65717b;
		background: transparent;
		cursor: pointer;

		&::after {
			border: 0;
		}

		&:hover {
			color: #f37324;
			background: #fff6f0;
		}

		&[disabled] {
			color: #a4abb4;
			background: transparent;
			cursor: default;
		}

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: -2px;
		}
	}

	.composer {
		position: relative;
		flex: 0 0 158px;
		box-sizing: border-box;
		border-top: 1px solid #eceff1;
	}

	.composer-toolbar {
		display: flex;
		align-items: center;
		height: 42px;
		padding: 0 20px;
		gap: 20px;
	}

	.composer-tool {
		display: inline-flex;
		align-items: center;
		flex-shrink: 0;
		color: #999ea6;
		font-size: 14px;
		cursor: pointer;

		&:hover {
			color: #f37324;
		}
	}

	.composer-tool--button {
		width: auto;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		line-height: normal;
		background: transparent;

		&::after {
			border: 0;
		}
	}

	.composer-tool--active {
		color: #f37324;
	}

	.composer-pin {
		justify-content: flex-start;
		width: auto;
		min-width: 60px;
		height: 28px;

		&[disabled] {
			color: #a4abb4;
			cursor: default;
		}

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: 2px;
		}
	}

	.tool-icon {
		margin-right: 5px;
		width: 18px;
		height: 18px;
		float: left;
	}

	.toolbar-right {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-left: auto;
	}

	.more-menu-trigger {
		position: relative;
		display: flex;
		flex-shrink: 0;
		margin-left: -8px;
	}

	.tool-more {
		justify-content: center;
		width: 28px;
		height: 28px;
		font-size: 20px;

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: 2px;
		}
	}

	// 将菜单与按钮之间的间距包含在悬停区域内，鼠标移入菜单时不会意外收起。
	.more-menu-popover {
		position: absolute;
		right: 0;
		bottom: 100%;
		z-index: 4;
		width: 116px;
		padding-bottom: 8px;
	}

	.more-menu {
		position: relative;
		padding: 4px 0;
		border: 1px solid #e5e8eb;
		border-radius: 4px;
		background: #fff;
		box-shadow: 0 3px 12px rgba(0, 0, 0, .08);

		&::after {
			position: absolute;
			right: 9px;
			bottom: -5px;
			width: 8px;
			height: 8px;
			content: '';
			border-right: 1px solid #e5e8eb;
			border-bottom: 1px solid #e5e8eb;
			background: #fff;
			transform: rotate(45deg);
		}
	}

	.more-menu-item {
		display: block;
		box-sizing: border-box;
		width: 100%;
		height: 36px;
		margin: 0;
		padding: 0 16px;
		border: 0;
		border-radius: 0;
		font-size: 13px;
		line-height: 36px;
		text-align: left;
		color: #65717b;
		background: transparent;
		cursor: pointer;

		&::after {
			border: 0;
		}

		&:hover {
			color: #f37324;
			background: #fff6f0;
		}

		&[disabled] {
			color: #a4abb4;
			background: transparent;
			cursor: default;
		}

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: -2px;
		}
	}

	.composer-input-row {
		padding: 0 15px 12px 24px;
	}

	.composer-input {
		display: block;
		box-sizing: border-box;
		width: 100%;
		height: 60px;
		min-height: 60px;
		padding: 0;
		border: 0;
		outline: 0;
		resize: none;
		font-family: inherit;
		font-size: 14px;
		line-height: 22px;
		color: #333;
		background: #fff;

		&:disabled {
			background: #fff;
		}
	}

	.composer-footer {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 24px;
		margin-top: 8px;
	}

	.composer-hint {
		font-size: 12px;
		color: #c0c5ca;
	}

	.send-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 70px;
		height: 34px;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 3px;
		font-size: 13px;
		line-height: 34px;
		color: #fff;
		background: #f37324;
		cursor: pointer;

		&::after {
			border: 0;
		}

		&[disabled] {
			color: #fff;
			background: #f6c09f;
			cursor: default;
		}
	}

	.emoji-panel {
		position: absolute;
		bottom: 158px;
		left: 18px;
		z-index: 3;
		display: grid;
		grid-template-columns: repeat(9, minmax(0, 1fr));
		box-sizing: border-box;
		width: 374px;
		max-height: 244px;
		overflow-x: hidden;
		overflow-y: auto;
		padding: 8px;
		border: 1px solid #e5e8eb;
		border-radius: 4px;
		background: #fff;
		box-shadow: 0 3px 12px rgba(0, 0, 0, .08);
	}

	.emoji-item {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 0;
		height: 38px;
		cursor: pointer;

		&:hover {
			border-radius: 3px;
			background: #fff6f0;
		}
	}

	.emoji-image {
		width: 28px;
		height: 28px;
	}

	.phrase-panel {
		position: absolute;
		bottom: 158px;
		left: 18px;
		z-index: 3;
		box-sizing: border-box;
		width: 380px;
		max-width: calc(100% - 36px);
		border: 1px solid #e5e8eb;
		background: #fff;
		box-shadow: 0 2px 14px rgba(0, 0, 0, .09);

		// 箭头对准常用语工具按钮，浮层不占用聊天区或输入区布局。
		&::after {
			position: absolute;
			bottom: -6px;
			left: 94px;
			width: 10px;
			height: 10px;
			content: '';
			border-right: 1px solid #e5e8eb;
			border-bottom: 1px solid #e5e8eb;
			background: #fff;
			transform: rotate(45deg);
		}
	}

	.phrase-panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		box-sizing: border-box;
		height: 46px;
		padding: 0 20px;
		border-bottom: 1px solid #f0f2f5;
		font-size: 14px;
		color: #9aa3ab;
	}

	.phrase-settings {
		font-size: 12px;
		color: #f37324;
		cursor: pointer;
	}

	.phrase-list {
		height: 180px;
		overflow-x: hidden;
		overflow-y: auto;
	}

	.phrase-item {
		display: flex;
		align-items: center;
		box-sizing: border-box;
		width: 100%;
		height: 45px;
		margin: 0;
		padding: 0 20px;
		border: 0;
		border-bottom: 1px solid #f0f2f5;
		border-radius: 0;
		font-size: 13px;
		line-height: 44px;
		text-align: left;
		color: #65717b;
		background: #fff;
		cursor: pointer;

		&::after {
			border: 0;
		}

		&:hover {
			background: #fff6f0;
		}

		&[disabled] {
			color: #a4abb4;
			background: #fff;
			cursor: default;
		}

		&:focus-visible {
			outline: 2px solid #f37324;
			outline-offset: -2px;
		}
	}

	.phrase-message {
		display: block;
		flex: 1;
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.phrase-sending {
		flex-shrink: 0;
		margin-left: 12px;
		font-size: 12px;
		color: #f37324;
	}

	.phrase-status {
		box-sizing: border-box;
		width: 100%;
		margin: 0;
		padding: 28px 16px;
		border: 0;
		border-radius: 0;
		font-size: 13px;
		line-height: 22px;
		text-align: center;
		color: #9aa3ab;
		background: #fff;

		&::after {
			border: 0;
		}
	}

	.phrase-status--error {
		color: #f37324;
		cursor: pointer;
	}
</style>
