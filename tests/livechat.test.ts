import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatUrl, parseChat } from '../src/widgets/livechat/logic.ts'

test('live chat from links or names', () => {
  assert.deepEqual(parseChat('https://www.twitch.tv/Gaules', 'kick'), { platform: 'twitch', channel: 'gaules' })
  assert.deepEqual(parseChat('kick.com/xqc/videos', 'twitch'), { platform: 'kick', channel: 'xqc' })
  assert.deepEqual(parseChat('casimiro', 'kick'), { platform: 'kick', channel: 'casimiro' })
  assert.equal(parseChat('a b<script>', 'twitch'), null)
  assert.equal(chatUrl({ platform: 'twitch', channel: 'gaules' }, 'tauri.localhost'), 'https://www.twitch.tv/embed/gaules/chat?parent=tauri.localhost&darkpopout')
  assert.equal(chatUrl({ platform: 'kick', channel: 'xqc' }, 'x'), 'https://kick.com/popout/xqc/chat')
})
