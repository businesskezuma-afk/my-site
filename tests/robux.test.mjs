import test from 'node:test'
import assert from 'node:assert/strict'
import {packs,quote} from '../app/services/robux.mjs'

test('per-package prices, seller selection and fee rounding',()=>{
  assert.equal(packs.length,13)
  for(const n of packs)assert.equal(quote(n,'1 1').sale,n*55)
  assert.deepEqual(quote(100,'39 0\n48 60\n47.73 2'),{cost:4773,fee:159,sale:5500,stock:2,profit:568})
  assert.equal(quote(100,'53.22 1').profit,1)
  assert.equal(quote(100,'53.23 1').profit,0)
  assert.ok(quote(100,'55 1').profit<0)
  assert.equal(quote(100,'47 0').stock,0)
  for(const input of ['','0 2','10 -1','10 0.1','47.731 4','47 3\nbad'])assert.equal(quote(100,input),null)
})
