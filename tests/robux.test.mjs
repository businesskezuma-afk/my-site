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

import {bulkOffers} from '../app/services/robux.mjs'
test('bulk import compares sellers per pack without pooling stock',()=>{
 const {rows}=bulkOffers('Robux,Price,Stock,Seller\n200,99,0,A\n100 Robux\t₱47.73\t3\tShop A\n100,47.73,5,B\n100,47.73,5,B\n100,39,0,C\n100,48,20,D\n300 PHP 165 2')
 assert.deepEqual(rows.map(r=>[r.units,r.stock,r.profit]),[[100,5,568],[200,0,undefined],[300,2,-549]])
 assert.equal(rows[0].seller,'B')
 assert.equal(rows[0].offers,5)
 assert.equal(bulkOffers(packs.map(n=>n+' 1 2').join('\n')).rows.length,13)
 for(const bad of ['99 1 1','100,-2,1','100,48,1.5','100,48','100,47,3,shop,x','100,49,5\ninvalid','100,USD 3,3'])
   assert.ok(bulkOffers(bad).error)
})
