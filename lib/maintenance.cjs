const headers={'Cache-Control':'no-store','Retry-After':'60','X-KEZ-Maintenance':'1'}
const body=JSON.stringify({error:'Maintenance in progress. Please retry later.'})
exports.guard=handler=>(req,res)=>{
  if(process.env.KEZ_MAINTENANCE!=='1')return handler(req,res)
  for(const [name,value] of Object.entries(headers))res.setHeader(name,value)
  res.setHeader('Content-Type','application/json')
  res.statusCode=503
  res.end(body)
}
exports.response=()=>process.env.KEZ_MAINTENANCE==='1'
  ?Response.json(JSON.parse(body),{status:503,headers}):null
