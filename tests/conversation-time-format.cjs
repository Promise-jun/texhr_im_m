const assert = require('assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const formatConversationTime = require('./conversation-time-helper.cjs')
const formatConversationListTime = formatConversationTime.formatConversationListTime

const now = new Date(2026, 10, 23, 18, 18).getTime()
const at = (year, month, day, hour = 9, minute = 8) => new Date(year, month - 1, day, hour, minute).getTime()

assert.equal(formatConversationListTime(at(2026, 11, 23, 17, 30), now), '17:30')
assert.equal(formatConversationListTime(at(2026, 11, 22, 20, 0), now), '昨天 20:00', 'yesterday is based on calendar day even within 24 hours')
assert.equal(formatConversationListTime(at(2026, 11, 22, 10, 0), now), '昨天 10:00')
assert.equal(formatConversationListTime(at(2026, 11, 21, 9, 8), now), '前天 09:08')
assert.equal(formatConversationListTime(at(2026, 11, 15, 9, 8), now), '11月15日')
assert.equal(formatConversationListTime(at(2025, 12, 15, 9, 8), now), '2025年12月15日')
assert.equal(formatConversationTime(at(2026, 11, 22, 20, 0), now), '昨天 20:00', 'chat time divider labels yesterday within 24 hours')
assert.equal(formatConversationTime(at(2025, 12, 15, 9, 8), now), '2025年12月15日 09:08', 'message detail keeps the time')
assert.equal(formatConversationListTime('invalid', now), '')

const root = path.resolve(__dirname, '..')
const source = fs.readFileSync(path.join(root, 'services/conversation.js'), 'utf8')
const context = vm.createContext({
  getNimInstance: () => ({ V2NIMConversationIdUtil: {
    p2pConversationId: id => 'p2p-' + id,
    parseConversationTargetId: id => id.slice(4)
  } })
})
vm.runInContext(source.replace(/import[^\n]+\n/g, '').replace(/^export /gm, ''), context)
const live = context.normalizeConversation({
  conversationId: 'p2p-peer', type: 1, createTime: at(2026, 11, 15, 9, 8)
}, now)
assert.equal(live.time, '11月15日')
const history = context.normalizeHistoryConversation({
  Accid: 'peer', ShowTime: '2025-12-15T09:08:00'
}, now)
assert.equal(history.time, '2025年12月15日')
assert.equal(context.normalizeHistoryConversation({ Accid: 'peer', ShowTime: '09:30' }, now).time, '09:30')

console.log('conversation time format tests passed')
