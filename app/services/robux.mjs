export const packs=[100,200,300,400,500,600,700,800,900,1000,1500,2000,5000]
export const game='Robux Via Username'
export const isRobux=a=>String(a?.id||'').startsWith('RBX-USER-')
export const pesos=n=>'₱'+(n/100).toFixed(2)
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
