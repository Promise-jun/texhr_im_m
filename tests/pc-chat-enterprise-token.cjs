// node tests/pc-chat-enterprise-token.cjs：验证企业登录态检查及 VIP 聊天权限拦截。
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')

const root = path.resolve(__dirname, '..')
const requestSource = fs.readFileSync(path.join(root, 'services/request.js'), 'utf8')
const requestContext = vm.createContext({
  process: { env: { NODE_ENV: 'test' } },
  document: { cookie: '' },
  window: { location: { pathname: '/ehr/pc/chat' } }
})
vm.runInContext(requestSource.replace(/^export /gm, ''), requestContext)

// 使用与页面 API 请求相同的鉴权来源，即使企业登录 Cookie 由外层站点托管。
assert.equal(requestContext.hasEnterpriseAuth(), true)
requestContext.window.location.pathname = '/person/m/chat'
assert.equal(requestContext.hasEnterpriseAuth(), false)
requestContext.window.location.pathname = '/ehr/pc/chat'
requestContext.document.cookie = `enterprisetokeninfotexhr=${encodeURIComponent(JSON.stringify({
  enterpriseId: 123,
  token: 'enterprise-token'
}))}`
assert.equal(requestContext.hasEnterpriseAuth(), true)

const pageSource = fs.readFileSync(path.join(root, 'pages/ehr/pc/chat.vue'), 'utf8')
const script = pageSource.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace(/import[\s\S]*?from\s+['"][^'"]+['"]/g, '')
  .replace('export default', 'module.exports =')

function createPage({ loggedIn, response = { Code: 0, Data: { IsSuccessed: true } } } = {}) {
  const calls = [], redirects = [], loaded = []
  const context = vm.createContext({
    module: { exports: {} },
    console,
    PcChatPanel: {},
    PcChatHistoryPanel: {},
    hasEnterpriseAuth: typeof loggedIn === 'boolean' ? () => loggedIn : requestContext.hasEnterpriseAuth,
    requestApi: args => { calls.push(args); return Promise.resolve(response) },
    uni: { redirectTo: args => redirects.push(args), showToast: () => {} }
  })
  vm.runInContext(script, context)
  const definition = context.module.exports
  const page = definition.data()
  Object.entries(definition.methods).forEach(([name, method]) => { page[name] = method.bind(page) })
  page.onShow = definition.onShow.bind(page)
  page._conversationPageAlive = true
  page.loadCompanyName = () => loaded.push('company')
  page.showExpiredRouteNotice = () => loaded.push('expired-notice')
  page.loadConversations = () => loaded.push('conversations')
  page.openRouteConversationAfterLoad = () => loaded.push('route-conversation')
  return { page, calls, redirects, loaded }
}

async function verify() {
  const loggedOut = createPage({ loggedIn: false })
  await loggedOut.page.onShow()
  assert.equal(loggedOut.calls.length, 0)
  assert.ok(loggedOut.loaded.includes('conversations'))

  const allowed = createPage()
  await allowed.page.onShow()
  assert.equal(allowed.calls.length, 1)
  assert.equal(allowed.calls[0].Name, 'Enterprise.Account.GetEnterpriseToken')
  assert.equal(allowed.redirects.length, 0)
  assert.ok(allowed.loaded.includes('conversations'))

  const denied = createPage({ response: { Code: 0, Data: JSON.stringify({ IsSuccessed: false }) } })
  await denied.page.onShow()
  assert.equal(denied.calls.length, 1)
  assert.equal(denied.redirects.length, 1)
  const errorUrl = denied.redirects[0].url
  assert.ok(errorUrl.startsWith('/pages/ehr/pc/error?'))
  assert.ok(decodeURIComponent(errorUrl).includes('发起聊天需升级成为VIP会员，热线:400-672-6607'))
  assert.ok(decodeURIComponent(errorUrl).includes('立即升级'))
  assert.equal(denied.loaded.length, 0)
  console.log('pc chat enterprise token tests passed')
}

verify().catch(error => { console.error(error); process.exitCode = 1 })
