import {createClient} from '@supabase/supabase-js'
import {createBackend} from './backend'
import {createSupport} from './support-client'

export default function start(config){
  const backend=createBackend(config,createClient)
  const {marketplaceClient,labSupportClient,verifiedAdmin,liveStore,storeConfigured}=backend
  const dependencies={config,...backend,
    get supabaseClient(){return supabaseClient}
  }
  const Support=dependencies.Support=createSupport(dependencies)
  const supabaseUrl = 'https://ytrtivbepvpjbgdtuqrt.supabase.co';
  const supabaseKey = 'sb_publishable_qWOJctjWQouOqSzjek73pw_FYz7MbyS';
  // Only interrupt the opt-in lab chat. Auth and membership checks stay online.
  const staffRetry=config.labSupport===true && !liveStore && location.search==='?chatTest=retry'
  const staffOutage=staffRetry || (config.labSupport===true && !liveStore && location.search==='?chatTest=reconnect')
  let lostRequest,replyAttempts=0,replyStatus='Drop first reply confirmation'
  let staffLink='Online',staffSocket,staffAttempts=0
  const staffTransport=staffOutage ? class extends WebSocket {
    constructor(...args){
      super(...args)
      staffSocket=this
      staffAttempts++
      if(staffLink!=='Online')this.close()
    }
  } : undefined
  const supabaseClient = config.labSupport ? labSupportClient(true,staffTransport) : marketplaceClient(createClient, supabaseUrl, supabaseKey, true);


  const staffChat = {
    network:staffOutage ? {
      get retry(){return staffRetry ? 'Replies sent '+replyAttempts+' · '+replyStatus : null},
      get mode(){return staffLink},
      get attempts(){return staffAttempts},
      change(mode){
        staffLink=mode
        if(mode!=='Online')staffSocket?.close()
      }
    } : null,
    authorized:()=>config.labSupport
      ? supabaseClient.rpc('kez_lab_staff',{op:'list'}).then(({data,error})=>!error&&Array.isArray(data),()=>false)
      : verifiedAdmin(supabaseClient,'support_admin'),
    async call(payload){
      if(staffOutage && staffLink==='Offline')throw Error('Simulated staff chat outage')
      if(!staffRetry || payload.op!=='reply')return Support.call(payload)
      replyAttempts++
      const result=await Support.call(payload)
      // Discard the first successful response before the inbox can clear its pending reply.
      if(!lostRequest){
        lostRequest=payload.request
        replyStatus='Confirmation lost'
        staffLink='Offline'
        staffSocket?.close()
        throw Error('Connection interrupted. Please retry.')
      }
      replyStatus=payload.request===lostRequest?'Same request ID · confirmed':'Different request ID'
      return result
    },
    watch(refresh,onStatus){
      const channel=supabaseClient.channel('support:staff')
        .on('broadcast',{event:'refresh'},refresh).subscribe(onStatus)
      return ()=>supabaseClient.removeChannel(channel)
    }
  }

  return {
    staffChat,labSupport:config.labSupport
  }
}
