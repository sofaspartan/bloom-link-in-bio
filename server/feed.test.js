import assert from 'node:assert/strict'
import { test } from 'node:test'
import { postsFromXml, readFeed } from './feed.js'

const rss = `<?xml version="1.0"?>
<rss><channel>
  <item>
    <title>Hello &amp; welcome</title>
    <link>https://example.com/hello</link>
    <pubDate>Tue, 16 Dec 2026 12:00:00 GMT</pubDate>
    <description><![CDATA[<p>A short note about the post.</p>]]></description>
  </item>
</channel></rss>`

const atom = `<?xml version="1.0"?>
<feed>
  <entry>
    <title>Atom post</title>
    <link rel="self" href="https://example.com/self" />
    <link rel="alternate" href="https://example.com/atom" />
    <published>2026-12-01T00:00:00Z</published>
    <summary>A short summary of the entry.</summary>
  </entry>
</feed>`

test('feed parser reads rss and atom posts', () => {
  const [post] = postsFromXml(rss)
  assert.equal(post.title, 'Hello & welcome')
  assert.equal(post.url, 'https://example.com/hello')
  assert.equal(post.excerpt, 'A short note about the post.')
  assert.equal(post.date, 'Dec 16')
  const [entry] = postsFromXml(atom)
  assert.equal(entry.url, 'https://example.com/atom')
  assert.equal(entry.excerpt, 'A short summary of the entry.')
})

test('feed parser drops descriptions that are only links and counts', () => {
  const xml = `<rss><channel><item>
    <title>Story</title>
    <link>https://example.com/story</link>
    <description>Article URL: https://example.com/story
Comments URL: https://news.ycombinator.com/item?id=1
Points: 10
# Comments: 2</description>
  </item></channel></rss>`
  assert.equal(postsFromXml(xml)[0].excerpt, '')
})

test('feed reader rejects addresses it should not fetch', async () => {
  await assert.rejects(readFeed(''), /Add a feed URL/)
  await assert.rejects(readFeed('http://example.com/feed.xml'), /https/)
  await assert.rejects(readFeed('https://127.0.0.1/feed.xml'), /not allowed/)
  await assert.rejects(readFeed('https://localhost/feed.xml'), /not allowed/)
})
