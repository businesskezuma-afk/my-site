import {read,patch,set,resetFormFields} from './fields.js'
import {publishView} from './views'
import {createClient} from '@supabase/supabase-js'
import {createBackend} from './backend'
import {createActivity} from './activity'
import {createInventory} from './stock-admin'
import {createOperations} from './operations'
import {createSandboxStore} from './sandbox-store'
import {createStoreControls} from './store-controls'
import {createSupport} from './support-client'

export default function start(config){
  const backend=createBackend(config,createClient)
  const {marketplaceClient,labSupportClient,verifiedAdmin,liveStore,storeConfigured}=backend
  const dependencies={config,...backend,
    get supabaseClient(){return supabaseClient},
    logout,
    loadOrdersAdmin,
    filterOrdersAdmin,
    loadInventoryAdmin,
    loadVouchesAdmin,
    editItem
  }
  const Activity=dependencies.Activity=createActivity(dependencies)
  const Inventory=dependencies.Inventory=createInventory(dependencies)
  const Operations=dependencies.Operations=createOperations(dependencies)
  const SandboxStore=dependencies.SandboxStore=createSandboxStore(dependencies)
  const StoreControls=dependencies.StoreControls=createStoreControls(dependencies)
  const Support=dependencies.Support=createSupport(dependencies)
  const supabaseUrl = 'https://ytrtivbepvpjbgdtuqrt.supabase.co';
    const supabaseKey = 'sb_publishable_qWOJctjWQouOqSzjek73pw_FYz7MbyS';
    const lab=SandboxStore.enabled
    const supabaseClient = lab ? SandboxStore.admin(createClient) : marketplaceClient(createClient, supabaseUrl, supabaseKey, true);

    let initialized=false,allOrdersData = [];
    async function refreshMail(retry_id=null){
      const note='mailNote'
      set('delivery','rows',[]);set(note,'text','Checking deliveries…')
      if(!await verifiedAdmin(supabaseClient)){set(note,'text','Staff access required.');return;}
      const {data,error}=await supabaseClient.rpc('kez_mail_admin',{retry_id});
      if(error){set(note,'text','Unable to load or retry this delivery.');return;}
      const failed=read('failedOnly').checked;
      set('delivery','rows',data.filter(item=>!failed||['failed','delayed','bounced','complained','review','suppressed'].includes(item.state)))
      set(note,'text','Latest 100 transactional events. Preview delivery is redirected to the test inbox.');
    }

    let choices=[],pendingFactor=null, checkingLogin=false;
    function resetFactor(){
      pendingFactor=null; choices=[]; set('staffFactor','value',''); set('staffChoices','custom',[]);
      set('staffCode','value','');
      set('staffQR','src',undefined);
      set('staffQR','hidden',true);
      set('staffMfa','hidden',true);
      set('staffPassword','hidden',false);
      set('staffNotice','text','');
    }
    async function startFactor(user){
      if(!user?.email_confirmed_at || (!lab &&
        (user.app_metadata?.store_admin!==true && user.app_metadata?.support_admin!==true)))throw Error();
      if(lab && (await supabaseClient.rpc('kez_lab_member')).data!==true)throw Error();
      const mfa=supabaseClient.auth.mfa;
      const factors=await mfa.listFactors();
      if(factors.error)throw Error();
      choices=factors.data.totp.filter(f=>f.status==='verified');
      const existing=choices[0];
      if(existing){
        pendingFactor=existing.id;
        set('staffFactor','value',existing.id);
        patch('staffChoices',{custom:choices.map((f,i)=>({
          id:f.id,label:(i+1)+' · '+(f.friendly_name||'Authenticator')+(f.created_at?' · '+f.created_at.slice(0,10):'')
        }))});
        set('staffHint','text','Enter the current code from your authenticator app.');
      }else{
        if(factors.data.all.some(f=>f.status==='verified'))throw Error();
        const setup=await mfa.enroll({factorType:'totp',issuer:'KEZRBLX',friendlyName:'KEZRBLX '+crypto.randomUUID().slice(0,8)});
        if(setup.error)throw Error();
        pendingFactor=setup.data.id;
        set('staffQR','src',setup.data.totp.qr_code);
        set('staffQR','hidden',false);
        set('staffHint','text','Scan this private QR code with your authenticator app. Keep it private and enter the code below.');
      }
      set('adminPassword','value','');
      set('staffPassword','hidden',true);
      set('staffMfa','hidden',false);
      set('staffCode','focusRequest',{});
    }
    async function cancelFactor(){
      const incomplete=read('staffQR').hidden ? null : pendingFactor;
      resetFactor();
      if(incomplete){
        try{await supabaseClient.auth.mfa.unenroll({factorId:incomplete})}
        catch{set('staffNotice','text','Setup interrupted. Sign in again.')}
      }
      await supabaseClient.auth.signOut({scope:'local'});
    }
    set('cancelStaff','onClick',cancelFactor);
    set('staffMfa','onSubmit',async event=>{
      event.preventDefault();
      const code=read('staffCode').value;
      if(checkingLogin || !pendingFactor || !/^\d{6}$/.test(code))return;
      checkingLogin=true;
      set('verifyStaff','disabled',set('cancelStaff','disabled',true));
      set('staffNotice','text','Verifying…');
      set('staffCode','value','');
      try{
        const factorId=choices.length ? choices.find(f=>f.id===read('staffFactor').value)?.id : pendingFactor;
        if(!factorId)throw Error();
        const result=await supabaseClient.auth.mfa.challengeAndVerify({factorId,code});
        if(result.error)throw Error();
        resetFactor();
        if(!await checkSession()){
          await cancelFactor();
          set('staffNotice','text','Staff access unavailable. Contact the store owner.');
        }
      }catch{
        set('staffNotice','text','Verification failed. Check your code and try again.');
        set('staffCode','focusRequest',{});
      }finally{
        checkingLogin=false;
        set('verifyStaff','disabled',set('cancelStaff','disabled',false));
      }
    });
    async function checkSession() {
      const allowed = lab ? await SandboxStore.manage('list').then(Array.isArray,()=>false) : await verifiedAdmin(supabaseClient);
      set('loginOverlay','display',allowed ? 'none' : 'flex');
      set('adminContent','display',allowed ? 'block' : 'none');
      if (allowed && !initialized) {
        initialized='yes';
        if(lab){SandboxStore.showStock();await loadInventoryAdmin()}else {Operations.init();loadAdminData();}
        const {data}=await supabaseClient.auth.getUser();
        set('staffEmail','text',data.user?.email||'');
      } else if(!allowed && initialized) location.reload();
      if(!allowed && !lab && await verifiedAdmin(supabaseClient,'support_admin')){location.replace('admin-chat.html');return true;}
      return allowed;
    }

    async function handleLogin(e) {
      e.preventDefault();
      if(checkingLogin || pendingFactor)return;
      checkingLogin=true;
      resetFactor();
      const email = read('adminEmail').value.trim();
      const password = read('adminPassword').value;
      const btn = 'loginBtn';

      set(btn,'text',"LOGGING IN...");
      set(btn,'disabled',true);

      try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
          email: email,
          password: password,
        });

        if(error)throw Error();
        await startFactor(data.user);
      } catch {
        await cancelFactor();
        set('staffNotice','text','Staff login unavailable or access denied.');
      } finally {
        set('adminPassword','value','');
        set(btn,'text',"LOG IN");
        set(btn,'disabled',false);
        checkingLogin=false;
      }
    }

    async function logout() {
      await supabaseClient.auth.signOut();
      location.reload();
    }


    checkSession();

    async function updateShopStatus(value){
      const {error}=await supabaseClient.from('settings').upsert({key:'shop_status',value},{onConflict:'key'});
      if(error){alert('Could not save shop status.');await loadShopStatus()}
    }
    async function loadShopStatus(){
      const {data,error}=await supabaseClient.from('settings').select('value').eq('key','shop_status').maybeSingle();
      const select='shopStatusSelect';
      set(select,'disabled',!!error);
      set(select,'value',data?.value||'online');
    }
    async function loadBannerAdmin() {
      try {
        const { data } = await supabaseClient
          .from('settings')
          .select('value')
          .eq('key', 'site_announcement')
          .single();

        if (data) {
          set('bannerInput','value',data.value || '');
        }
      } catch(err) {
        console.error(err);
      }
    }

    async function saveBanner() {
      const text = read('bannerInput').value.trim();
      const { error } = await supabaseClient
        .from('settings')
        .upsert({ key: 'site_announcement', value: text },{onConflict:'key'});

      if (error) {
        alert('Error saving banner: ' + error.message);
      } else {
        alert('Promo banner updated successfully across all devices!');
      }
    }


    function toggleGameFields() {
      const game = read('itemGame').value;
      set('bloxFruitsFields','display',(game === 'Blox Fruits') ? 'block' : 'none');
      set('brainrotFields','display',(game === 'Steal A Brainrot') ? 'block' : 'none');
      set('eggFields','display',(game === 'Steal An Egg') ? 'block' : 'none');
      set('minecraftFields','display',(game === 'Minecraft') ? 'block' : 'none');
      set('digitalGoodsFields','display',(game === 'Digital Goods') ? 'block' : 'none');
    }

    function calculateDiscountPreview() {
      const basePrice = parseFloat(read('itemPrice').value) || 0;
      const discountPct = parseFloat(read('itemDiscountPercent').value) || 0;

      let finalPrice = basePrice;
      if (discountPct > 0 && discountPct <= 100) {
        finalPrice = Math.round(basePrice - (basePrice * (discountPct / 100)));
      }

      set('previewDiscountedPrice','text',"₱" + finalPrice.toLocaleString("en-PH"));
    }

    async function loadAdminData() {
      loadShopStatus();loadBannerAdmin();StoreControls.load();
      loadOrdersAdmin();
      loadInventoryAdmin();
      loadVouchesAdmin();
      toggleGameFields();
      calculateDiscountPreview();
    }

    function loadOverviewStats(){return Operations.metrics()}

    async function loadOrdersAdmin() {
      try {
        const { data, error } = await supabaseClient.from('orders').select('*').order('date_added', { ascending: false });
        if(error) throw error;

        const rows=data||[];
        const {data:states,error:stateError}=rows.length?await supabaseClient.rpc('kez_payment_states',{codes:rows.map(o=>o.order_id)}):{};
        allOrdersData=rows.map(o=>({...o,report:stateError?'unknown':states?.[o.order_id]||'unknown'}));
        filterOrdersAdmin();
        loadOverviewStats();
      } catch(err) {
        console.error(err);
        renderOrdersTable([],true)
      }
    }

    function renderOrdersTable(rows,error=false) {
      publishView('staff-orders',{rows,error})
    }

    async function verifyOrderPayment(code) {
      const {error}=await supabaseClient.rpc('kez_payment',{code,action:'verified'})
      if(error)throw error
      await Promise.all([loadOrdersAdmin(),loadInventoryAdmin()])
    }

    function filterOrdersAdmin() {
      const query = read('orderSearchInput').value.trim().toLowerCase();
      const state=read('orderFilter').value;
      const report=read('paymentFilter').value;
      renderOrdersTable(allOrdersData.filter(o=>(!report||report===o.report)&&(!state||state===o.status)&&[o.order_id,o.customer_name,o.item_id,o.payment_method].join(' ').toLowerCase().includes(query)));
    }

    async function updateOrderStatus(orderId, newStatus, itemId) {
      try {
        const { error } = await supabaseClient.from('orders').update({ status: newStatus }).eq('order_id', orderId).select('order_id').single();
        if(error) throw error;

        if (newStatus === 'Completed') {
          if (itemId && itemId !== 'N/A') {
            const { data: updatedData, error: accountError } = await supabaseClient
              .from('accounts')
              .update({ status: 'Sold' })
              .eq('id', itemId)
              .select();

            if(accountError||updatedData?.length!==1)throw new Error('Order updated, but inventory needs manual review.');
          }
        }

        loadOrdersAdmin();
        loadInventoryAdmin();
        loadVouchesAdmin();
      } catch(err) {
        alert('Error updating order: ' + err.message);
      }
    }

    async function loadInventoryAdmin() {
      try {
        const {data,error} = lab ? {data:await SandboxStore.manage('list')} :
          await supabaseClient.from('accounts').select('*').order('id',{ascending:false})
        if(error)throw error
        const editable=(data||[]).filter(row=>!String(row.id).startsWith('RBX-USER-'))
        if(data && !lab)await Inventory.load(editable)
        publishInventory({rows:editable,lab})
      } catch {
        publishInventory({rows:[],error:true})
      }
    }

    function publishInventory(detail) {
      publishView('inventory',detail)
    }

    let reviewRows=[];
    async function loadVouchesAdmin(){
      const {data,error}=await supabaseClient.from('vouches').select('id,customer_name,game,rating,feedback,status,date_added,image_url,staff_response,archived_at,proof_hidden').order('date_added',{ascending:false});
      reviewRows=data||[];
      Operations.reviews(reviewRows);
      if(error)set('moderation','error',true)
    }
    let originalDescription=''
    const descriptionField = 'dgDescription';
    async function submitProduct(e){
      e.preventDefault();
      const publishBtn = 'publishBtn';
      const editOriginalId = read('editOriginalId').value;

      set(publishBtn,'text',editOriginalId ? "UPDATING..." : "UPLOADING...");
      set(publishBtn,'disabled',true);

      try {
        const game = read('itemGame').value;
        const fileInput = 'itemImageFile';
        let imageUrl = read('existingImageUrl').value;

        if(read(fileInput).files[0])imageUrl=await StoreControls.upload(read(fileInput).files[0]);
        else if(read('detachImage').checked)imageUrl='';

        const basePrice = parseFloat(read('itemPrice').value.trim()) || 0;
        const discountPct = parseFloat(read('itemDiscountPercent').value.trim()) || 0;

        let finalSellingPrice = basePrice;
        let originalPriceToSave = null;

        if (discountPct > 0) {
          originalPriceToSave = basePrice;
          finalSellingPrice = Math.round(basePrice - (basePrice * (discountPct / 100)));
        }

        const newItem = {
          id: read('itemId').value.trim(),
          game: game,
          listing_type: read('itemType').value,
          price: finalSellingPrice,
          old_price: originalPriceToSave,
          account: read('itemAccount').value.trim(),
          image_url: imageUrl,
          featured: read('itemFeatured').value === 'true',
          status: 'Available'
        };

        if (game === 'Blox Fruits') {
          newItem.level = read('bfLevel').value.trim();
          newItem.bounty = read('bfBounty').value.trim();
          newItem.fruit = read('bfFruit').value.trim();
          newItem.fightingStyle = read('bfFightingStyle').value.trim();
          newItem.race = read('bfRace').value.trim();
          newItem.permanentFruit = read('bfPermFruit').value.trim();
          newItem.gamepass = read('bfGamepass').value.trim();
        } else if (game === 'Steal A Brainrot') {
          newItem.money = read('brMoney').value.trim();
          newItem.steals = read('brSteals').value.trim();
          newItem.rebirth = read('brRebirth').value.trim();
          newItem.adminpanel = read('brAdminPanel').value;
        } else if (game === 'Steal An Egg') {
          newItem.money = read('eggMoney').value.trim();
          newItem.moneyPerSecond = read('eggMoneySec').value.trim();
          newItem.speed = read('eggSpeed').value.trim();
        } else if (game === 'Minecraft') {
          newItem.mcAccess = read('mcAccess').value.trim();
          newItem.mcPlatform = read('mcPlatform').value.trim();
          newItem.mcRank = read('mcRank').value.trim();
          newItem.mcCapes = read('mcCapes').value.trim();
        } else if (game === 'Digital Goods') {
          newItem.dgPlatform = read('dgPlatform').value.trim();
          newItem.dgInclusions = read('dgInclusions').value.trim();
        }

        // Omit empty values for legacy listings, but explicitly clear a saved description.
        const description = game === 'Digital Goods' ? read(descriptionField).value : '';
        if (description.trim()) newItem.product_description = description;
        else if (editOriginalId && originalDescription) newItem.product_description = null;

        if(lab){
          await SandboxStore.manage(editOriginalId?'edit':'add',newItem,editOriginalId||null)
        }else if(Inventory.isItem()){
          await Inventory.save(newItem,editOriginalId)
          alert('Item and inventory saved.')
        } else if(editOriginalId) {
          const { error } = await supabaseClient
            .from('accounts')
            .update(newItem)
            .eq('id', editOriginalId);

          if(error) throw error;
          alert('Listing and discount updated successfully!');
        } else {
          const { error } = await supabaseClient.from('accounts').insert([newItem]);
          if(error) throw error;
          alert('Listing added successfully!');
        }

        resetForm();
        loadInventoryAdmin();
      } catch(err) {
        alert('Error: ' + err.message);
      } finally {
        set(publishBtn,'text',"PUBLISH LISTING");
        set(publishBtn,'disabled',false);
      }
    }

    function editItem(item) {
      set('editOriginalId','value',item.id);
      set('itemId','value',item.id);
      set('itemGame','value',item.game);
      set('itemType','value',item.listing_type || 'Account');
      patch('itemImageFile',{files:[],revision:(read('itemImageFile').revision||0)+1})
      set('detachImage','checked',false);
      Inventory.form(item);
      set('itemFeatured','value',item.featured ? 'true' : 'false');

      let currentP = parseFloat(item.price) || 0;
      let oldP = parseFloat(item.old_price) || 0;
      let computedDiscount = "";

      if (oldP > currentP) {
        set('itemPrice','value',oldP);
        computedDiscount = Math.round(((oldP - currentP) / oldP) * 100);
      } else {
        set('itemPrice','value',currentP);
      }

      set('itemDiscountPercent','value',computedDiscount);
      set('itemAccount','value',item.account || '');
      set('existingImageUrl','value',item.image_url || '');

      set('bfLevel','value',item.level || '');
      set('bfBounty','value',item.bounty || '');
      set('bfFruit','value',item.fruit || '');
      set('bfFightingStyle','value',item.fightingStyle || '');
      set('bfRace','value',item.race || '');
      set('bfPermFruit','value',item.permanentFruit || '');
      set('bfGamepass','value',item.gamepass || '');

      set('brMoney','value',item.money || '');
      set('brSteals','value',item.steals || '');
      set('brRebirth','value',item.rebirth || '');
      set('brAdminPanel','value',item.adminpanel || 'false');

      set('eggMoney','value',item.money || '');
      set('eggMoneySec','value',item.moneyPerSecond || '');
      set('eggSpeed','value',item.speed || '');

      set('mcAccess','value',item.mcAccess || '');
      set('mcPlatform','value',item.mcPlatform || '');
      set('mcRank','value',item.mcRank || '');
      set('mcCapes','value',item.mcCapes || '');

      set('dgPlatform','value',item.dgPlatform || '');
      set('dgInclusions','value',item.dgInclusions || '');
      set(descriptionField,'value',originalDescription=item.game==='Digital Goods'?item.product_description??'':'')

      calculateDiscountPreview();

      set('formTitle','text',`Edit Listing / Control Discount (${item.id})`);
      set('publishBtn','text','UPDATE LISTING');
      set('cancelEditBtn','display','inline-block');

      toggleGameFields();
      set('addForm','scrollRequest',{block:'start',behavior:'smooth'})
    }

    function resetForm() {

      originalDescription='';resetFormFields('addForm');
      Inventory.form();
      set('editOriginalId','value','');
      set('existingImageUrl','value','');
      set('formTitle','text','Add New Listing');
      set('publishBtn','text','PUBLISH LISTING');
      set('cancelEditBtn','display','none');
      calculateDiscountPreview();
      toggleGameFields();
    }

    async function toggleStatus(id, currentStatus) {
      const newStatus = currentStatus === 'Available' ? 'Sold' : 'Available';
      try {
        const { error } = lab ? await SandboxStore.manage('status',{status:newStatus},id) : await supabaseClient.from('accounts').update({ status: newStatus }).eq('id', id);
        if(error) throw error;
        loadInventoryAdmin();
      } catch(err) {
        alert('Error updating status: ' + err.message);
      }
    }

    async function toggleHideItem(id, currentStatus) {
      const newStatus = currentStatus === 'Hidden' ? 'Available' : 'Hidden';
      try {
        const { error } = lab ? await SandboxStore.manage('status',{status:newStatus},id) : await supabaseClient.from('accounts').update({ status: newStatus }).eq('id', id);
        if(error) throw error;
        loadInventoryAdmin();
      } catch(err) {
        alert('Error updating hide status: ' + err.message);
      }
    }

    async function deleteItem(id) {
      if(confirm('Are you sure you want to delete this listing?')) {
        try {
          const { error } = lab ? await SandboxStore.manage('remove',{},id) : await supabaseClient.from('accounts').delete().eq('id', id);
          if(error) throw error;
          loadInventoryAdmin();
        } catch(err) {
          alert('Error deleting listing: ' + err.message);
        }
      }
    }

  function connect(){
    const {data:{subscription}}=supabaseClient.auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT'){
        resetFactor()
        if(read('adminContent').display==='block')location.reload()
      }
    })
    const timer=setInterval(()=>{if(!checkingLogin&&!pendingFactor)checkSession()},30000)
    return ()=>{
      clearInterval(timer)
      subscription.unsubscribe()
      Activity.stop()
    }
  }
  const staffControls = {SandboxStore,Inventory,Activity,StoreControls,Operations,filterReviews:()=>Operations.reviews(reviewRows)}

  return {
    connect,staffControls,submitProduct,lab,recoveryClient:supabaseClient,
    editItem,
    toggleStatus,
    toggleHideItem,
    deleteItem,
    refreshMail,
    loadOrdersAdmin,
    filterOrdersAdmin,
    updateOrderStatus,
    verifyOrderPayment,
    logout,
    toggleGameFields,
    calculateDiscountPreview,
    resetForm,
    updateShopStatus,
    saveBanner,
    handleLogin
  }
}
