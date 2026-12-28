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

    let allOrdersData = [];
    async function refreshMail(retry_id=null){
      const body=document.getElementById('mailRows'), note=document.getElementById('mailNote');
      body.replaceChildren();note.textContent='Checking deliveries…';
      if(!await verifiedAdmin(supabaseClient)){note.textContent='Staff access required.';return;}
      const {data,error}=await supabaseClient.rpc('kez_mail_admin',{retry_id});
      if(error){note.textContent='Unable to load or retry this delivery.';return;}
      const failed=document.getElementById('failedOnly').checked;
      for(const item of data){
        if(failed&&!['failed','delayed','bounced','complained','review','suppressed'].includes(item.state))continue;
        const row=body.insertRow();
        for(const value of [new Date(item.created_at).toLocaleString(),item.kind,item.recipient,item.state,item.attempts])
          row.insertCell().textContent=value;
        const cell=row.insertCell();
        if(item.retryable){
          const retry=document.createElement('button');
          retry.className='btn';retry.textContent='Retry';
          retry.onclick=()=>{retry.disabled=true;refreshMail(item.id)};
          cell.append(retry);
        }
      }
      note.textContent='Latest 100 transactional events. Preview delivery is redirected to the test inbox.';
    }

    const staffEl=id=>document.getElementById(id);
    let pendingFactor=null, checkingLogin=false;
    function resetFactor(){
      pendingFactor=null;
      staffEl('staffCode').value='';
      staffEl('staffQR').removeAttribute('src');
      staffEl('staffQR').hidden=true;
      staffEl('staffMfa').hidden=true;
      staffEl('staffPassword').hidden=false;
      staffEl('staffNotice').textContent='';
    }
    async function startFactor(user){
      if(!user?.email_confirmed_at || (!lab &&
        (user.app_metadata?.store_admin!==true && user.app_metadata?.support_admin!==true)))throw Error();
      if(lab && (await supabaseClient.rpc('kez_lab_member')).data!==true)throw Error();
      const mfa=supabaseClient.auth.mfa;
      const factors=await mfa.listFactors();
      if(factors.error)throw Error();
      const existing=factors.data.totp.find(f=>f.status==='verified');
      if(existing){
        pendingFactor=existing.id;
        staffEl('staffHint').textContent='Enter the current code from your authenticator app.';
      }else{
        if(factors.data.all.some(f=>f.status==='verified'))throw Error();
        const setup=await mfa.enroll({factorType:'totp',issuer:'KEZRBLX',friendlyName:'KEZRBLX '+crypto.randomUUID().slice(0,8)});
        if(setup.error)throw Error();
        pendingFactor=setup.data.id;
        staffEl('staffQR').src=setup.data.totp.qr_code;
        staffEl('staffQR').hidden=false;
        staffEl('staffHint').textContent='Scan this private QR code with your authenticator app. Keep it private and enter the code below.';
      }
      staffEl('adminPassword').value='';
      staffEl('staffPassword').hidden=true;
      staffEl('staffMfa').hidden=false;
      staffEl('staffCode').focus();
    }
    async function cancelFactor(){
      const incomplete=staffEl('staffQR').hidden ? null : pendingFactor;
      resetFactor();
      if(incomplete){
        try{await supabaseClient.auth.mfa.unenroll({factorId:incomplete})}
        catch{staffEl('staffNotice').textContent='Setup interrupted. Sign in again.'}
      }
      await supabaseClient.auth.signOut({scope:'local'});
    }
    staffEl('cancelStaff').onclick=cancelFactor;
    staffEl('staffMfa').onsubmit=async event=>{
      event.preventDefault();
      const code=staffEl('staffCode').value;
      if(checkingLogin || !pendingFactor || !/^\d{6}$/.test(code))return;
      checkingLogin=true;
      staffEl('verifyStaff').disabled=staffEl('cancelStaff').disabled=true;
      staffEl('staffNotice').textContent='Verifying…';
      staffEl('staffCode').value='';
      try{
        const result=await supabaseClient.auth.mfa.challengeAndVerify({factorId:pendingFactor,code});
        if(result.error)throw Error();
        resetFactor();
        if(!await checkSession()){
          await cancelFactor();
          staffEl('staffNotice').textContent='Staff access unavailable. Contact the store owner.';
        }
      }catch{
        staffEl('staffNotice').textContent='Verification failed. Check your code and try again.';
        staffEl('staffCode').focus();
      }finally{
        checkingLogin=false;
        staffEl('verifyStaff').disabled=staffEl('cancelStaff').disabled=false;
      }
    };
    async function checkSession() {
      const allowed = lab ? await SandboxStore.manage('list').then(Array.isArray,()=>false) : await verifiedAdmin(supabaseClient);
      document.getElementById('loginOverlay').style.display = allowed ? 'none' : 'flex';
      document.getElementById('adminContent').style.display = allowed ? 'block' : 'none';
      if (allowed && !document.getElementById('overview').dataset.ready) {
        document.getElementById('overview').dataset.ready='yes';
        if(lab){SandboxStore.showStock();await loadInventoryAdmin()}else {Operations.init();loadAdminData();}
        const {data}=await supabaseClient.auth.getUser();
        document.getElementById('staffEmail').textContent=data.user?.email||'';
      } else if(!allowed && document.getElementById('overview').dataset.ready) location.reload();
      if(!allowed && !lab && await verifiedAdmin(supabaseClient,'support_admin')){location.replace('admin-chat.html');return true;}
      return allowed;
    }

    async function handleLogin(e) {
      e.preventDefault();
      if(checkingLogin || pendingFactor)return;
      checkingLogin=true;
      resetFactor();
      const email = document.getElementById('adminEmail').value.trim();
      const password = document.getElementById('adminPassword').value;
      const btn = document.getElementById('loginBtn');

      btn.textContent = "LOGGING IN...";
      btn.disabled = true;

      try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
          email: email,
          password: password,
        });

        if(error)throw Error();
        await startFactor(data.user);
      } catch {
        await cancelFactor();
        alert("Staff login unavailable or access denied.");
      } finally {
        document.getElementById('adminPassword').value = '';
        btn.textContent = "LOG IN";
        btn.disabled = false;
        checkingLogin=false;
      }
    }

    async function logout() {
      await supabaseClient.auth.signOut();
      location.reload();
    }

    supabaseClient.auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT'){
        resetFactor();
        if(staffEl('adminContent').style.display==='block')location.reload();
      }
    });
    checkSession();

    async function updateShopStatus(value){
      const {error}=await supabaseClient.from('settings').upsert({key:'shop_status',value},{onConflict:'key'});
      if(error){alert('Could not save shop status.');await loadShopStatus()}
    }
    async function loadShopStatus(){
      const {data,error}=await supabaseClient.from('settings').select('value').eq('key','shop_status').maybeSingle();
      const select=document.getElementById('shopStatusSelect');
      select.disabled=!!error;
      select.value=data?.value||'online';
    }
    async function loadBannerAdmin() {
      try {
        const { data } = await supabaseClient
          .from('settings')
          .select('value')
          .eq('key', 'site_announcement')
          .single();

        if (data) {
          document.getElementById('bannerInput').value = data.value || '';
        }
      } catch(err) {
        console.error(err);
      }
    }

    async function saveBanner() {
      const text = document.getElementById('bannerInput').value.trim();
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
      const game = document.getElementById('itemGame').value;
      document.getElementById('bloxFruitsFields').style.display = (game === 'Blox Fruits') ? 'block' : 'none';
      document.getElementById('brainrotFields').style.display = (game === 'Steal A Brainrot') ? 'block' : 'none';
      document.getElementById('eggFields').style.display = (game === 'Steal An Egg') ? 'block' : 'none';
      document.getElementById('minecraftFields').style.display = (game === 'Minecraft') ? 'block' : 'none';
      document.getElementById('digitalGoodsFields').style.display = (game === 'Digital Goods') ? 'block' : 'none';
    }

    function calculateDiscountPreview() {
      const basePrice = parseFloat(document.getElementById('itemPrice').value) || 0;
      const discountPct = parseFloat(document.getElementById('itemDiscountPercent').value) || 0;

      let finalPrice = basePrice;
      if (discountPct > 0 && discountPct <= 100) {
        finalPrice = Math.round(basePrice - (basePrice * (discountPct / 100)));
      }

      document.getElementById('previewDiscountedPrice').textContent = "₱" + finalPrice.toLocaleString("en-PH");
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
      const query = document.getElementById('orderSearchInput').value.trim().toLowerCase();
      const state=document.getElementById('orderFilter').value;
      const report=document.getElementById('paymentFilter').value;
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
        if(data && !lab)await Inventory.load(data)
        publishInventory({rows:data||[],lab})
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
      if(error)document.getElementById('vouchesTableBody').rows[0].cells[0].textContent='Unable to load reviews. Check staff permissions.';
    }
    const descriptionField = document.getElementById('dgDescription');
    document.getElementById('addForm').addEventListener('submit', async function(e) {
      e.preventDefault();
      const publishBtn = document.getElementById('publishBtn');
      const editOriginalId = document.getElementById('editOriginalId').value;

      publishBtn.textContent = editOriginalId ? "UPDATING..." : "UPLOADING...";
      publishBtn.disabled = true;

      try {
        const game = document.getElementById('itemGame').value;
        const fileInput = document.getElementById('itemImageFile');
        let imageUrl = document.getElementById('existingImageUrl').value;

        if(fileInput.files[0])imageUrl=await StoreControls.upload(fileInput.files[0]);
        else if(document.getElementById('detachImage').checked)imageUrl='';

        const basePrice = parseFloat(document.getElementById('itemPrice').value.trim()) || 0;
        const discountPct = parseFloat(document.getElementById('itemDiscountPercent').value.trim()) || 0;

        let finalSellingPrice = basePrice;
        let originalPriceToSave = null;

        if (discountPct > 0) {
          originalPriceToSave = basePrice;
          finalSellingPrice = Math.round(basePrice - (basePrice * (discountPct / 100)));
        }

        const newItem = {
          id: document.getElementById('itemId').value.trim(),
          game: game,
          listing_type: document.getElementById('itemType').value,
          price: finalSellingPrice,
          old_price: originalPriceToSave,
          account: document.getElementById('itemAccount').value.trim(),
          image_url: imageUrl,
          featured: document.getElementById('itemFeatured').value === 'true',
          status: 'Available'
        };

        if (game === 'Blox Fruits') {
          newItem.level = document.getElementById('bfLevel').value.trim();
          newItem.bounty = document.getElementById('bfBounty').value.trim();
          newItem.fruit = document.getElementById('bfFruit').value.trim();
          newItem.fightingStyle = document.getElementById('bfFightingStyle').value.trim();
          newItem.race = document.getElementById('bfRace').value.trim();
          newItem.permanentFruit = document.getElementById('bfPermFruit').value.trim();
          newItem.gamepass = document.getElementById('bfGamepass').value.trim();
        } else if (game === 'Steal A Brainrot') {
          newItem.money = document.getElementById('brMoney').value.trim();
          newItem.steals = document.getElementById('brSteals').value.trim();
          newItem.rebirth = document.getElementById('brRebirth').value.trim();
          newItem.adminpanel = document.getElementById('brAdminPanel').value;
        } else if (game === 'Steal An Egg') {
          newItem.money = document.getElementById('eggMoney').value.trim();
          newItem.moneyPerSecond = document.getElementById('eggMoneySec').value.trim();
          newItem.speed = document.getElementById('eggSpeed').value.trim();
        } else if (game === 'Minecraft') {
          newItem.mcAccess = document.getElementById('mcAccess').value.trim();
          newItem.mcPlatform = document.getElementById('mcPlatform').value.trim();
          newItem.mcRank = document.getElementById('mcRank').value.trim();
          newItem.mcCapes = document.getElementById('mcCapes').value.trim();
        } else if (game === 'Digital Goods') {
          newItem.dgPlatform = document.getElementById('dgPlatform').value.trim();
          newItem.dgInclusions = document.getElementById('dgInclusions').value.trim();
        }

        // Omit empty values for legacy listings, but explicitly clear a saved description.
        const description = game === 'Digital Goods' ? descriptionField.value : '';
        if (description.trim()) newItem.product_description = description;
        else if (editOriginalId && descriptionField.defaultValue) newItem.product_description = null;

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
        publishBtn.textContent = "PUBLISH LISTING";
        publishBtn.disabled = false;
      }
    });

    function editItem(item) {
      document.getElementById('editOriginalId').value = item.id;
      document.getElementById('itemId').value = item.id;
      document.getElementById('itemGame').value = item.game;
      document.getElementById('itemType').value = item.listing_type || 'Account';
      document.getElementById('itemImageFile').value='';
      document.getElementById('detachImage').checked=false;
      Inventory.form(item);
      document.getElementById('itemFeatured').value = item.featured ? 'true' : 'false';

      let currentP = parseFloat(item.price) || 0;
      let oldP = parseFloat(item.old_price) || 0;
      let computedDiscount = "";

      if (oldP > currentP) {
        document.getElementById('itemPrice').value = oldP;
        computedDiscount = Math.round(((oldP - currentP) / oldP) * 100);
      } else {
        document.getElementById('itemPrice').value = currentP;
      }

      document.getElementById('itemDiscountPercent').value = computedDiscount;
      document.getElementById('itemAccount').value = item.account || '';
      document.getElementById('existingImageUrl').value = item.image_url || '';

      document.getElementById('bfLevel').value = item.level || '';
      document.getElementById('bfBounty').value = item.bounty || '';
      document.getElementById('bfFruit').value = item.fruit || '';
      document.getElementById('bfFightingStyle').value = item.fightingStyle || '';
      document.getElementById('bfRace').value = item.race || '';
      document.getElementById('bfPermFruit').value = item.permanentFruit || '';
      document.getElementById('bfGamepass').value = item.gamepass || '';

      document.getElementById('brMoney').value = item.money || '';
      document.getElementById('brSteals').value = item.steals || '';
      document.getElementById('brRebirth').value = item.rebirth || '';
      document.getElementById('brAdminPanel').value = item.adminpanel || 'false';

      document.getElementById('eggMoney').value = item.money || '';
      document.getElementById('eggMoneySec').value = item.moneyPerSecond || '';
      document.getElementById('eggSpeed').value = item.speed || '';

      document.getElementById('mcAccess').value = item.mcAccess || '';
      document.getElementById('mcPlatform').value = item.mcPlatform || '';
      document.getElementById('mcRank').value = item.mcRank || '';
      document.getElementById('mcCapes').value = item.mcCapes || '';

      document.getElementById('dgPlatform').value = item.dgPlatform || '';
      document.getElementById('dgInclusions').value = item.dgInclusions || '';
      descriptionField.defaultValue = item.game === 'Digital Goods' ? item.product_description ?? '' : '';
      descriptionField.value = descriptionField.defaultValue;

      calculateDiscountPreview();

      document.getElementById('formTitle').textContent = `Edit Listing / Control Discount (${item.id})`;
      document.getElementById('publishBtn').textContent = 'UPDATE LISTING';
      document.getElementById('cancelEditBtn').style.display = 'inline-block';

      toggleGameFields();
      window.scrollTo({ top: document.getElementById('addForm').offsetTop - 50, behavior: 'smooth' });
    }

    function resetForm() {
      descriptionField.defaultValue = '';
      document.getElementById('addForm').reset();
      Inventory.form();
      document.getElementById('editOriginalId').value = '';
      document.getElementById('existingImageUrl').value = '';
      document.getElementById('formTitle').textContent = 'Add New Listing';
      document.getElementById('publishBtn').textContent = 'PUBLISH LISTING';
      document.getElementById('cancelEditBtn').style.display = 'none';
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

    setInterval(()=>{if(!checkingLogin && !pendingFactor)checkSession()},30000);
  const staffControls = {Inventory,Activity,StoreControls,Operations,filterReviews:()=>Operations.reviews(reviewRows)}

  return {
    staffControls,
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
