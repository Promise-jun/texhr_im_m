const fs = require('fs')
const path = require('path')
const vm = require('vm')

const source = fs.readFileSync(path.join(__dirname, '../services/conversation.js'), 'utf8')
const context = vm.createContext({})
vm.runInContext(source.replace(/import[^\n]+\n/g, '').replace(/^export /gm, ''), context)
module.exports = context.formatConversationTime
module.exports.formatConversationListTime = context.formatConversationListTime
