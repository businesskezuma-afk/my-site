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
  const supabaseClient = marketplaceClient(createClient, supabaseUrl, supabaseKey);
  const reviewClient = config.labSupport ? labSupportClient() : supabaseClient

  return {
    reviewClient,reviewSupport:Support,labSupport:config.labSupport
  }
}
