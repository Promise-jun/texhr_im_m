const assert = require('assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const maskPhoneNumbers = require('./mask-phone-helper.cjs')

const source = fs.readFileSync(path.join(__dirname, '../components/pc-chat-panel/pc-chat-panel.vue'), 'utf8')
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/import[\s\S]*?from\s+['"][^'"]+['"]/g, '').replace('export default', 'module.exports =')

async function verify() {
  let mobileHide
  const sent = [], calls = []
  const nim = {
    V2NIMUserService: { checkBlock: async () => ({ talent: false }) },
    V2NIMMessageCreator: { createTextMessage: text => ({ text, messageType: 0 }) },
    V2NIMMessageService: { sendMessage: async message => {
      sent.push(message)
      return { message: { ...message, conversationId: 'conversation', messageClientId: `sent-${sent.length}` } }
    } }
  }
  const context = vm.createContext({ module: { exports: {} }, NIM_EMOJIS: [], maskPhoneNumbers,
    requestApi: async args => {
      calls.push(args)
      return { Code: 0, Data: mobileHide === undefined ? {} : { MobileHide: mobileHide } }
    },
    getNimInstance: () => nim, isNimLoggedIn: () => true,
    console: { warn() {} }, uni: { showToast() {}, showModal() {} } })
  vm.runInContext(script, context)
  const definition = context.module.exports
  const panel = { conversation: { name: '人才' }, detail: { conversationId: 'conversation' },
    jobId: 'job', resumeId: 'resume', personAccId: 'talent', enterpriseAccId: 'enterprise',
    drafts: { conversation: '' }, visible: true, opening: false, _alive: true,
    $set: (object, key, value) => { object[key] = value }, $emit() {}, $nextTick: callback => callback() }
  Object.assign(panel, definition.data.call(panel))
  for (const [name, method] of Object.entries(definition.methods)) panel[name] = method.bind(panel)
  for (const [name, getter] of Object.entries(definition.computed)) {
    Object.defineProperty(panel, name, typeof getter === 'function' ? { get: getter.bind(panel) } : {
      get: getter.get.bind(panel), set: getter.set && getter.set.bind(panel)
    })
  }
  panel.accessReady = true
  panel.mergeMessages = () => {}
  panel.scrollToBottom = () => {}

  for (const [flag, expected] of [[true, '138****5678'], [false, '13812345678'], [undefined, '13812345678'],
    ['true', '13812345678']]) {
    mobileHide = flag
    assert.equal(await panel.sendTextMessage('13812345678'), true)
    assert.equal(sent[sent.length - 1].text, expected)
  }
  assert.equal(calls.length, 4)
  assert.ok(calls.every(call => call.Name === 'Chat.MyChat.Limits'))
  console.log('PASS: enterprise chat masks phone numbers only when Chat.MyChat.Limits returns boolean MobileHide=true')
}

verify().catch(error => { console.error(error); process.exitCode = 1 })
