const test=require('node:test')
const assert=require('node:assert/strict')

test('stock retries failed starts, ignores stale events and releases timers',async t=>{
 const {watchStock}=await import('../app/services/stock-stream.mjs')
 t.mock.timers.enable({apis:['setTimeout']})
 const channels=[],status=[],events=new EventTarget()
 let refreshes=0
 const api={
   channel(topic){
     assert.equal(topic,'kez-stock')
     const channel={on(type,opts,cb){this.send=cb;return this},subscribe(cb){this.signal=cb}}
     channels.push(channel)
     return channel
   },
   async removeChannel(ch){ch.signal('CLOSED')}
 }
 const stop=watchStock(api,()=>refreshes++,s=>status.push(s),events)
 const tick=async n=>{await new Promise(resolve=>setImmediate(resolve));t.mock.timers.tick(n)}
 channels[0].signal('CHANNEL_ERROR')
 channels[0].signal('TIMED_OUT')
 await tick(1000)
 assert.equal(channels.length,2)
 await tick(12000)
 await tick(2000)
 assert.equal(channels.length,3)
 channels[2].signal('SUBSCRIBED')
 channels[2].signal('SUBSCRIBED')
 channels[0].send()
 channels[2].send()
 assert.equal(refreshes,2)
 events.dispatchEvent(new Event('offline'))
 await tick(100)
 events.dispatchEvent(new Event('online'))
 channels[3].signal('SUBSCRIBED')
 assert.deepEqual(status,[false,false,true,false,true])
 await stop()
 channels[3].send()
 events.dispatchEvent(new Event('online'))
 await tick(60000)
 assert.equal(refreshes,3)
 assert.equal(channels.length,4)
})
