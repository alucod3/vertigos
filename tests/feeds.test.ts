import { test } from 'node:test'
import assert from 'node:assert/strict'
import { feedUrl, isYouTubeHandle } from '../src/widgets/feeds/logic.ts'

test('feed addresses from pasted links', () => {
  assert.equal(feedUrl('hn'), 'https://hnrss.org/frontpage')
  assert.equal(feedUrl('https://www.youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw'), 'https://www.youtube.com/feeds/videos.xml?channel_id=UC_x5XG1OV2P6uZZ5FSM9Ttw')
  assert.equal(feedUrl('reddit.com/r/rust'), 'https://www.reddit.com/r/rust/.rss')
  assert.equal(feedUrl('https://github.com/tauri-apps/tauri'), 'https://github.com/tauri-apps/tauri/releases.atom')
  assert.equal(feedUrl('https://blog.example.com/feed.xml'), 'https://blog.example.com/feed.xml')
  assert.equal(feedUrl('javascript:alert(1)'), null)
  assert.equal(feedUrl('nada'), null)
  assert.ok(isYouTubeHandle('https://www.youtube.com/@canal'))
})
