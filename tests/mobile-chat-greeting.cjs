const assert = require('assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const maskPhoneNumbers = require('./mask-phone-helper.cjs')

const root = path.resolve(__dirname, '..')
const source = fs.readFileSync(path.join(root, 'pages/person/m/chat.vue'), 'utf8')
const avatarContext = vm.createContext({})
vm.runInContext(fs.readFileSync(path.join(root, 'services/talent-avatar.js'), 'utf8').replace(/^export /gm, ''), avatarContext)
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/import[\s\S]*?from\s+['"][^'"]+['"]/g, '')
  .replace('export default', 'module.exports =')

async function verify() {
  const calls = []
  const sent = []
  const eventOrder = []
  const browserLocation = { href: '' }
  const modals = []
  const toasts = []
  let limitsSuccessStep = null
  let mobileHide = true
  let limitsErrorMessage = ''
  let pageBackCount = 0
  const nim = {
    V2NIMMessageCreator: {
      createCustomMessage: (text, raw) => ({ kind: 'custom', messageType: 100, text, attachment: { raw }, body: raw }),
      createTextMessage: text => ({ kind: 'text', messageType: 0, text })
    },
    V2NIMMessageService: {
      sendMessage: async (message, conversationId) => {
        eventOrder.push('send')
        sent.push({ message, conversationId })
        return {
          message: {
            ...message,
            isSelf: true,
            conversationId,
            messageClientId: `sent-${sent.length}`,
            createTime: sent.length
          }
        }
      }
    }
  }
  const globals = {
    module: { exports: {} },
    formatConversationTime: require('./conversation-time-helper.cjs'),
    maskPhoneNumbers,
    DEFAULT_TALENT_AVATAR: avatarContext.getTalentAvatar(),
    getTalentAvatar: avatarContext.getTalentAvatar,
    NIM_EVENT: { LOGIN_STATUS: 'login-status', LOGIN_FAILED: 'login-failed' },
    NIM_EMOJIS: [],
    clearActiveConversationId() {},
    getNimLoginError: () => null,
    getNimInstance: () => nim,
    isNimLoggedIn: () => true,
    markNimConversationRead: async () => {},
    parseNimEmojiText: text => [{ type: 'text', content: text }],
    setActiveConversationId() {},
    getExternalReturnUrl: options => String(options && options.returnUrl || '').trim(),
    requestApi: async args => {
      eventOrder.push(args.Name)
      calls.push(args)
      if (args.Name === 'Chat.MyChat.Limits') {
        if (limitsErrorMessage) return { Code: 1, ErrorMessage: limitsErrorMessage }
        return {
          Code: 0,
          Data: {
            JobId: 'job-7',
            CodeNum: '128943',
            MobileHide: mobileHide,
            PersonAccId: 'person-1',
            EnterpriseAccId: 'enterprise-2',
            Message: { JobName: '面料采购' },
            ...(limitsSuccessStep ? { SuccessStep: limitsSuccessStep } : {})
          }
        }
      }
      if (args.Name === 'Chat.ChatButton.Get') {
        return { Code: 0, Data: { Greetings: '您好，方便聊聊这个职位吗？13812345678' } }
      }
      if (args.Name === 'Chat.Person.GetJobState') {
        return { Code: 0, Data: { State: args.Content.JobId === 'active-job' ? 1 : 2 } }
      }
      if (args.Name === 'Chat.Peson.Delivery') {
        return {
          Code: 0,
          Data: {
            Tips: '投递成功，请完善简历',
            ButtonName: '立即完善'
          }
        }
      }
      throw new Error(`unexpected API: ${args.Name}`)
    },
    window: { location: browserLocation, history: { back: () => { pageBackCount += 1 } } },
    location: { replace: url => { browserLocation.href = url } },
    uni: {
      getSystemInfoSync: () => ({}),
      $on() {},
      showModal: options => modals.push(options),
      showLoading() {},
      hideLoading() {},
      showToast: options => toasts.push(options),
      navigateBack: () => { pageBackCount += 1 },
      $emit() {}
    },
    getCurrentPages: () => [{}, {}],
    console
  }
  const context = vm.createContext(globals)
  vm.runInContext(script, context)
  const definition = context.module.exports
  const page = { _chatPageAlive: true, $nextTick: callback => callback() }
  Object.assign(page, definition.data.call(page))
  for (const [name, method] of Object.entries(definition.methods)) page[name] = method.bind(page)
  for (const [name, getter] of Object.entries(definition.computed)) {
    Object.defineProperty(page, name, { get: getter.bind(page) })
  }
  assert.equal(page.selfAvatar, '/static/preson_avatar.png')
  assert.equal(vm.runInContext('getGenderAvatar(1)', context), '/static/man_avatar.png')
  assert.equal(vm.runInContext('getGenderAvatar(2)', context), '/static/woman_avatar.png')
  page.selfUserInfo = { gender: 2 }
  page.handleAvatarError('self')
  assert.equal(page.selfAvatar, '/static/woman_avatar.png')
  page.jobId = 'job-7'
  page.resumeId = 'resume-3'
  page.shouldCheckChatLimits = true
  let conversationPrepareCount = 0
  page.prepareNimConversation = async () => {
    conversationPrepareCount += 1
    page.conversationId = 'p2p-enterprise-2'
  }
  page.scrollToBottom = () => {}
  page.checkOtherBlockedBeforeSend = async () => {
    eventOrder.push('block-check')
  }

  await page.loadChatAccess()

  assert.equal(calls.length, 4)
  assert.equal(calls[0].Name, 'Chat.MyChat.Limits')
  assert.equal(calls[1].Name, 'Chat.ChatButton.Get')
  assert.equal(calls[2].Name, 'Chat.MyChat.Limits')
  assert.equal(calls[3].Name, 'Chat.MyChat.Limits')
  assert.deepEqual(calls[0].Content, { JobId: 'job-7', ResumeId: 'resume-3' })
  assert.deepEqual(calls[2].Content, { JobId: 'job-7', ResumeId: 'resume-3', IsSendMsg: true })
  assert.deepEqual(calls[3].Content, { JobId: 'job-7', ResumeId: 'resume-3', IsSendMsg: true })
  assert.deepEqual(eventOrder.slice(2, 8), [
    'Chat.MyChat.Limits', 'block-check', 'send',
    'Chat.MyChat.Limits', 'block-check', 'send'
  ])
  assert.deepEqual(calls[1].Content, { JobId: 'job-7' })
  assert.equal(page.codeNum, '128943')
  page.handleAction({ key: 'company' })
  assert.equal(browserLocation.href, 'https://m.texhr.cn/zp128943/')
  assert.equal(sent.length, 2)
  assert.equal(sent[0].message.kind, 'custom')
  assert.deepEqual(JSON.parse(sent[0].message.body), {
    type: 4,
    data: { JobName: '面料采购' }
  })
  assert.equal(sent[1].message.kind, 'text')
  assert.equal(sent[1].message.text, '您好，方便聊聊这个职位吗？138****5678')
  assert.equal(sent[0].conversationId, 'p2p-enterprise-2')
  assert.equal(sent[1].conversationId, 'p2p-enterprise-2')
  assert.equal(page._pendingChatGreeting, null)
  assert.equal(page.displayMessages.find(message => message.id === 'sent-1').type, 'job-card')
  assert.equal(page.displayMessages.find(message => message.id === 'sent-1').direction, 'self')
  assert.equal(page.displayMessages.find(message => message.id === 'sent-2').type, 'text')

  page.checkOtherBlockedBeforeSend = async () => {}
  mobileHide = false
  page.draft = '13812345678'
  const beforeTextLimitCheck = calls.filter(call => call.Name === 'Chat.MyChat.Limits').length
  const beforeTextSend = sent.length
  await page.sendMessage()
  assert.equal(calls.filter(call => call.Name === 'Chat.MyChat.Limits').length, beforeTextLimitCheck + 1)
  assert.deepEqual(calls[calls.length - 1].Content, {
    JobId: 'job-7', ResumeId: 'resume-3', IsSendMsg: true
  })
  assert.equal(eventOrder[eventOrder.length - 2], 'Chat.MyChat.Limits')
  assert.equal(eventOrder[eventOrder.length - 1], 'send')
  assert.equal(sent[sent.length - 1].message.text, '13812345678')
  assert.equal(page.draft, '')
  mobileHide = true
  page.transcribedText = '13987654321'
  await page.sendTranscribedText()
  assert.equal(sent[sent.length - 1].message.text, '139****4321')

  limitsSuccessStep = { Tips: '请完善简历后再联系企业', StepName: '立即完善' }
  const sentBeforeLimited = sent.length
  const modalBeforeLimited = modals.length
  page.draft = '受限时不应发送'
  await page.sendMessage()
  assert.equal(sent.length, sentBeforeLimited)
  assert.equal(page.draft, '受限时不应发送')
  assert.equal(modals.length, modalBeforeLimited + 1)
  assert.equal(modals[modals.length - 1].confirmText, '立即完善')
  limitsSuccessStep = null

  page.messages = [{
    messageClientId: 'custom-4',
    messageType: 100,
    isSelf: false,
    createTime: 1,
    attachment: {
      raw: JSON.stringify({
        type: 4,
        data: JSON.stringify({ Enterprise: { JobId: '82465', JobName: '招聘顾问', Salary: '4K-6K', status: true, EnterpriseTime: '2026-10-12 10:00' } })
      })
    }
  }, {
    messageClientId: 'custom-5',
    messageType: 100,
    isSelf: true,
    createTime: 2,
    attachment: {
      raw: JSON.stringify({
        type: 5,
        data: { JobId: 'card-job-5', JobName: '招聘顾问', status: false, Logo: '/missing-logo.png', EnterpriseTime: '您已将沟通过的职位更换成招聘顾问' }
      })
    }
  }]
  assert.equal(page.displayMessages[0].type, 'time')
  assert.equal(page.displayMessages[1].type, 'job-card')
  assert.equal(page.displayMessages[1].customType, 4)
  assert.equal(page.displayMessages[1].job.JobName, '招聘顾问')
  assert.equal(page.displayMessages[2].type, 'job-card')
  assert.equal(page.displayMessages[2].customType, 5)
  assert.equal(page.displayMessages[2].job.EnterpriseTime, '您已将沟通过的职位更换成招聘顾问')
  assert.equal(page.displayMessages[1].job.EnterpriseTime, '2026-10-12 10:00')

  page.handleJobCardClick(page.displayMessages[1])
  assert.equal(browserLocation.href, 'https://m.texhr.cn/zp128943/82465/')
  page.handleJobCardClick(page.displayMessages[2])
  for (const status of [undefined, null, false, 0, '']) {
    page.handleJobCardClick({ type: 'job-card', job: { JobId: 'expired-job', status } })
  }
  assert.equal(browserLocation.href, 'https://m.texhr.cn/zp128943/82465/')
  page.handleJobCardClick({ type: 'job-card', job: { JobId: 'card-job-5', status: 1 } })
  assert.equal(browserLocation.href, 'https://m.texhr.cn/zp128943/card-job-5/')

  page.handleJobLogoError(page.displayMessages[2])
  page.handleJobLogoError(page.displayMessages[2])
  assert.equal(page.failedJobLogoIds.length, 1)
  assert.equal(page.failedJobLogoIds[0], 'custom-5')
  assert.equal(page.displayMessages[2].job.Logo, '/missing-logo.png')

  page.handleReceiveMessages([{
    conversationId: page.conversationId,
    messageClientId: 'received-card',
    messageType: 100,
    isSelf: false,
    createTime: 3,
    attachment: { raw: JSON.stringify({ type: 5, data: { JobName: '面料采购' } }) }
  }])
  assert.equal(page.displayMessages.find(message => message.id === 'received-card').type, 'job-card')
  assert.equal(page.displayMessages.find(message => message.id === 'received-card').direction, 'other')

  const activeCard = {
    conversationId: page.conversationId,
    messageClientId: 'active-card',
    messageType: 100,
    createTime: 4,
    attachment: { raw: JSON.stringify({ type: 4, data: JSON.stringify({ Enterprise: { JobId: 'active-job', JobName: '有效职位' } }) }) }
  }
  const expiredCard = {
    conversationId: page.conversationId,
    messageClientId: 'expired-card',
    messageType: 100,
    createTime: 5,
    attachment: { raw: JSON.stringify({ type: 5, data: { JobId: 'expired-job', JobName: '失效职位' } }) }
  }
  const mergingJobCards = page.mergeMessages([activeCard, expiredCard])
  assert.equal(page.messages.some(message => message.messageClientId === 'active-card'), false)
  await mergingJobCards
  assert.equal(page.displayMessages.find(message => message.id === 'active-card').job.status, true)
  assert.equal(page.displayMessages.find(message => message.id === 'expired-card').job.status, false)
  assert.deepEqual(calls.slice(-2).map(call => call.Content), [{ JobId: 'active-job' }, { JobId: 'expired-job' }])

  const normalize = vm.runInContext('normalizeNimMessage', context)
  assert.equal(normalize({ messageType: 100, attachment: { type: '5', data: { JobName: '采购' } } }).job.EnterpriseTime,
    undefined)
  for (const messageType of [4, 5]) {
    assert.equal(normalize({ messageType, attachment: { raw: JSON.stringify({ type: 5, data: { JobName: '采购' } }) } }).type, 'text')
  }
  for (const data of [null, [], '{invalid json', { Person: { PersonName: '张先生' } }, { Enterprise: null }]) {
    assert.equal(normalize({ messageType: 100, attachment: { raw: JSON.stringify({ type: 4, data }) } }).type, 'text')
  }
  assert.equal(normalize({ messageType: 100, attachment: { raw: '{invalid json' } }).type, 'text')
  assert.equal(normalize({ messageType: 100, attachment: { raw: JSON.stringify({ type: 6, data: { JobName: '采购' } }) } }).type, 'text')

  // 历史详情已发出求职消息时，URL 标记仅跳过默认招呼语，权限与历史初始化仍执行。
  page.loadCommonPhrases = () => {}
  page.loadSendResumeStatus = () => {}
  const apiCount = calls.length, sentCount = sent.length
  await definition.onLoad.call(page, { jobId: 'job-7', resumeId: 'resume-3', limit: 'true', skipGreeting: '1' })
  assert.equal(page._skipInitialChatGreeting, true)
  assert.equal(calls.length, apiCount + 1)
  assert.equal(calls[calls.length - 1].Name, 'Chat.MyChat.Limits')
  assert.equal(sent.length, sentCount)
  // limit 入口保持原有默认消息行为。
  await definition.onLoad.call(page, { jobId: 'job-7', resumeId: 'resume-3', limit: 'true' })
  assert.equal(page._skipInitialChatGreeting, false)
  assert.equal(sent.length, sentCount + 2)

  const originalLoadUserProfiles = page.loadUserProfiles
  const originalLoadCommonPhrases = page.loadCommonPhrases
  const originalLoadChatAccess = page.loadChatAccess
  const originalLoadSendResumeStatus = page.loadSendResumeStatus
  page.loadUserProfiles = () => {}
  page.loadCommonPhrases = () => {}
  page.loadChatAccess = async () => {}
  page.loadSendResumeStatus = () => {}
  const toastCountBeforeDeferredWarning = toasts.length
  await definition.onLoad.call(page, {
    personAccId: 'person-1', enterpriseAccId: 'enterprise-2', blockedWarning: '1'
  })
  assert.equal(toasts.length, toastCountBeforeDeferredWarning)
  definition.onReady.call(page)
  assert.deepEqual(toasts[toasts.length - 1], {
    title: '对方在您的黑名单中，无法回复您的消息', icon: 'none', duration: 2500
  })
  definition.onReady.call(page)
  assert.equal(toasts.length, toastCountBeforeDeferredWarning + 1)
  page.loadUserProfiles = originalLoadUserProfiles
  page.loadCommonPhrases = originalLoadCommonPhrases
  page.loadChatAccess = originalLoadChatAccess
  page.loadSendResumeStatus = originalLoadSendResumeStatus

  const forwardedStep = { Tips: '请在聊天前完善简历', StepName: '立即完善' }
  const limitsBeforeForwardedStep = calls.filter(call => call.Name === 'Chat.MyChat.Limits').length
  const modalsBeforeForwardedStep = modals.length
  await definition.onLoad.call(page, {
    jobId: 'job-7', resumeId: 'resume-3', limit: 'true', skipGreeting: '1',
    successStep: encodeURIComponent(JSON.stringify(forwardedStep))
  })
  assert.equal(calls.filter(call => call.Name === 'Chat.MyChat.Limits').length, limitsBeforeForwardedStep)
  assert.equal(modals.length, modalsBeforeForwardedStep + 1)
  assert.equal(modals[modals.length - 1].content, forwardedStep.Tips)
  assert.equal(sent.length, sentCount + 2)

  // Limits 返回 SuccessStep 时展示可取消弹窗；取消返回聊天上一页，确定按 StepName 跳转。
  limitsSuccessStep = { Tips: '请先完善简历', StepName: '立即完善' }
  const modalCount = modals.length
  await page.loadChatAccess()
  assert.equal(modals.length, modalCount + 1)
  const successStepModal = modals[modals.length - 1]
  assert.equal(successStepModal.showCancel, true)
  assert.equal(successStepModal.confirmText, '立即完善')
  successStepModal.success({ cancel: true })
  assert.equal(pageBackCount, 1)
  successStepModal.success({ confirm: true })
  assert.equal(browserLocation.href, 'https://m.texhr.cn/person/standardresume/myresume/')
  for (const stepName of ['立即创建', '立即完善', '立即修改']) {
    page.navigateByStep(stepName)
    assert.equal(browserLocation.href, 'https://m.texhr.cn/person/standardresume/myresume/')
  }
  page.navigateByStep('立即验证')
  assert.equal(browserLocation.href, 'https://m.texhr.cn/person/basicinformation/phoneview')
  page.navigateByStep('立即解除')
  assert.equal(browserLocation.href, 'https://m.texhr.cn/person/basicinformation/hidesetview/?url=/person/usercenter/')

  page.personAccId = 'person/report id'
  page.enterpriseAccId = 'enterprise/report id'
  page.handleReportAction()
  assert.equal(browserLocation.href,
    'https://m.texhr.cn/report/ChatReportView?FromAccid=person%2Freport%20id&ToAccid=enterprise%2Freport%20id&reportType=person')

  // 投递成功弹窗确认时复用 SuccessStep 的页面跳转方法，并传入 ButtonName。
  page.sendResumeJob = { jobId: '82465' }
  const deliveryModalCount = modals.length
  await page.confirmSendResume()
  assert.equal(modals.length, deliveryModalCount + 1)
  const deliveryModal = modals[modals.length - 1]
  assert.equal(deliveryModal.showCancel, false)
  assert.equal(deliveryModal.confirmText, '立即完善')
  deliveryModal.success({ confirm: true })
  assert.equal(browserLocation.href, 'https://m.texhr.cn/person/standardresume/myresume/')

  limitsErrorMessage = '该职位信息不存在或已招满'
  const sentBeforeLimitError = sent.length
  const preparedBeforeLimitError = conversationPrepareCount
  await page.loadChatAccess()
  assert.equal(page.chatLimitErrorMessage, limitsErrorMessage)
  assert.equal(page.historyLoadError, '')
  assert.equal(sent.length, sentBeforeLimitError)
  assert.equal(conversationPrepareCount, preparedBeforeLimitError)
  assert.match(source, /v-if="!chatLimitErrorMessage" class="action-menu"/)
  assert.match(source, /v-if="!chatLimitErrorMessage" class="composer"/)
  assert.match(source, /src="\.\.\/\.\.\/\.\.\/static\/empty_content\.jpg"/)
  assert.match(source, /class="chat-limit-error-message">\{\{ chatLimitErrorMessage \}\}/)
  console.log('PASS: matching jobs send the Limits message as type=4 before the ChatButton Greetings text')
  console.log('PASS: mobile text sends check Limits first and SuccessStep blocks delivery while preserving the draft')
  console.log('PASS: history continuation skips duplicate default greetings while normal chat entries still send them')
  console.log('PASS: custom type=4/5 job cards, malformed payload fallback, native message isolation, and logo fallback')
  console.log('PASS: custom job cards wait for GetJobState and map State=1 to status=true')
  console.log('PASS: active job cards open CodeNum/JobId URLs, and expired job cards do not navigate')
  console.log('PASS: Limits CodeNum is saved and used to open the mobile company homepage')
  console.log('PASS: SuccessStep cancel returns to the previous page and confirm routes by StepName')
  console.log('PASS: delivery success confirmation routes through navigateByStep(buttonName)')
  console.log('PASS: Limits errors with ErrorMessage hide chat controls and display the centered empty state')
}

verify().catch(error => {
  console.error(error)
  process.exitCode = 1
})
