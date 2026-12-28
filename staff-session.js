const { createClient } = supabase;
const supabaseUrl = 'https://ytrtivbepvpjbgdtuqrt.supabase.co';
const supabaseKey = 'sb_publishable_qWOJctjWQouOqSzjek73pw_FYz7MbyS';
const supabaseClient = window.labSupport ? labSupportClient(true) : marketplaceClient(createClient, supabaseUrl, supabaseKey, true);


window.staffChat = {
  authorized:()=>window.labSupport
    ? supabaseClient.rpc('kez_lab_staff',{op:'list'}).then(({data,error})=>!error&&Array.isArray(data),()=>false)
    : verifiedAdmin(supabaseClient,'support_admin'),
  call:payload=>Support.call(payload),
  watch(refresh,onStatus){
    const channel=supabaseClient.channel('support:staff')
      .on('broadcast',{event:'refresh'},refresh).subscribe(onStatus)
    return ()=>supabaseClient.removeChannel(channel)
  }
}
