export const packs=[100,200,300,400,500,600,700,800,900,1000,1500,2000,5000]
export const game='Robux Via Username'
export const isRobux=a=>String(a?.id||'').startsWith('RBX-USER-')
export const pesos=n=>'₱'+(n/100).toFixed(2)
export function bulkOffers(text){
  const groups=new Map()
  if(text.length>60000)return {error:'Limit the paste to 60,000 characters.'}
  for(const [index,raw] of text.split(/\r?\n/).entries()){
    const line=raw.trim()
    if(!line)continue
    const columns=line.includes('\t')?line.split('\t'):line.split(/\s*[,;]\s*/)
    const cells=columns.length===1?line.replace(/\s+robux\b/i,'').replace(/(₱|PHP)\s+/i,'$1').split(/\s+/):columns.map(s=>s.trim())
    if(!groups.size && /^(package|robux),price,stock(,seller)?$/i.test(cells.join(',')))continue
    const [size,price='',count='',seller]=cells
    const units=Number(size.replace(/\s*robux$/i,''))
    const amount=price.replace(/^(₱|PHP)\s*/i,'')
    if(!/^\d+([ ]*robux)?$/i.test(size)||!packs.includes(units)||cells.length<3||cells.length>4||
       (columns.length===1&&cells.length!==3)||!/^\d{1,6}$/.test(count)||!/^\d{1,6}(\.\d{1,2})?$/.test(amount)||!Number(amount))
      return {error:'Line '+(index+1)+': use Robux, PHP price, stock and optional seller. Use plain numbers without thousands separators.'}
    const offer=quote(units,amount+' '+count)
    const old=groups.get(units)
    if(!old||offer.stock&&(!old.stock||offer.cost<old.cost||offer.cost===old.cost&&offer.stock>old.stock))
      groups.set(units,{...offer,units,seller:seller||'Line '+(index+1),offers:0})
    groups.get(units).offers=(old?.offers||0)+1
  }
  return {rows:Array.from(groups.values()).sort((a,b)=>a.units-b.units)}
}
export function quote(pack,input) {
  if(!packs.includes(pack))throw Error('Unsupported package')
  const sale=pack*55
  const offers=[]
  for(const row of input.trim().split(/\r?\n/)){
    const match=/^(\d{1,6})(?:\.(\d{1,2}))?\s+(\d{1,6})$/.exec(row.trim())
    if(!match)return null
    const cost=Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'))
    if(!cost)return null
    offers.push({cost,stock:Number(match[3])})
  }
  const selected=offers.filter(o=>o.stock).sort((a,b)=>a.cost-b.cost||b.stock-a.stock)[0]
  if(!selected)return {sale,stock:0}
  const fee=Math.floor((selected.cost*333+5000)/10000)
  return {...selected,sale,fee,profit:sale-selected.cost-fee}
}
