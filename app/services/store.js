import {authGate} from './auth-gate.mjs'
import {formatUnits} from './quantity.mjs'
import {read,patch,set,resetFormFields} from './fields.js'
import {publishView} from './views'
import {createClient} from '@supabase/supabase-js'
import {createBackend} from './backend'
import {createActivity} from './activity'
import {createStock} from './stock'
import {watchStock} from './stock-stream.mjs'
import {createSandboxStore} from './sandbox-store'
import {createStoreControls} from './store-controls'
import {createSupport} from './support-client'

export default function start(config){
  const backend=createBackend(config,createClient)
  const {marketplaceClient,labSupportClient,verifiedAdmin,liveStore,storeConfigured}=backend
  const dependencies={customerChat:true,config,...backend,
    get supabaseClient(){return supabaseClient},
    get accounts(){return accounts},set accounts(value){accounts=value},
    get selectedCheckoutItem(){return selectedCheckoutItem},
    get currentUser(){return currentUser},
    get auth(){return auth},
    verifyCustomer,
    closeDashboardModal,
    switchDashTab,
    formatPrice,
    updateLiveClock,
    updateCategoryCounts,
    applyFilters
  }
  const Activity=dependencies.Activity=createActivity(dependencies)
  const Stock=dependencies.Stock=createStock(dependencies)
  const SandboxStore=dependencies.SandboxStore=createSandboxStore(dependencies)
  const StoreControls=dependencies.StoreControls=createStoreControls(dependencies)
  const Support=dependencies.Support=createSupport(dependencies)

  const ITEMS_PER_PAGE = 20;
  let currentPage = 1;
  const NEW_DAYS = 3;


  const supabaseUrl = 'https://ytrtivbepvpjbgdtuqrt.supabase.co';
  const supabaseKey = 'sb_publishable_qWOJctjWQouOqSzjek73pw_FYz7MbyS';
  const supabaseClient = marketplaceClient(createClient, supabaseUrl, supabaseKey);

  let accounts = [];
  let currentFilteredAccounts = [];
  let currentCategory = "all";
  let currentTypeFilter = "all";
  let currentSearch = "";
  let currentSort = "default";set('sortSelect','value','default');
  let currentCurrency = localStorage.getItem('kezrblx_currency') || "PHP";
  let liveUsdToPhpRate = 62.84;
  let selectedCheckoutItem = null;
  localStorage.removeItem('custom_current_user');
  let currentUser = null;

  let wishlist = JSON.parse(localStorage.getItem('kezrblx_wishlist') || '[]');

  function showToast(message, icon = '🔔') {
    const id=crypto.randomUUID()
    const change=fn=>set('notifications','toasts',fn(read('notifications').toasts||[]))
    change(items=>[...items,{id,icon,message}])
    setTimeout(()=>{
      change(items=>items.map(item=>item.id===id?{...item,fading:true}:item))
      setTimeout(()=>change(items=>items.filter(item=>item.id!==id)),300)
    },3500)
  }

  function toggleTheme() {
    const currentTheme=read('appearance').theme
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    set('appearance','theme',newTheme)
    localStorage.setItem('kezrblx_theme', newTheme);
    updateThemeButton(newTheme);
  }

  function updateThemeButton(theme) {
    const btn = 'themeToggleBtn';
    {
      set(btn,'text',theme === 'light' ? '☀️ Light Mode' : '🌙 Dark Mode');
    }
  }

  (function() {
    const savedTheme = localStorage.getItem('kezrblx_theme');
    let initialTheme = savedTheme;
    if (!initialTheme) {
      initialTheme = 'dark';
    }
    set('appearance','theme',initialTheme)
    queueMicrotask(() => {
      updateThemeButton(initialTheme);
      updateAuthNavButton();
      const selectEl = 'currencySelect';
      set(selectEl,'value',currentCurrency);
    });
    fetchLiveExchangeRate();
  })();

  function toggleWishlist(itemId) {
    const index = wishlist.indexOf(itemId);
    const acc = accounts.find(a => String(a.id) === String(itemId));

    if(index > -1) {
      wishlist.splice(index, 1);
      showToast(`Item ID ${itemId} removed from your Wishlist.`, '🗑️');
    } else {
      wishlist.push(itemId);
      showToast(`Item ID ${itemId} (${acc ? acc.game : 'Item'}) added to your Wishlist!`, '❤️');
    }
    localStorage.setItem('kezrblx_wishlist', JSON.stringify(wishlist));
    renderAccounts();
    if(currentUser) {
      const countEl = 'wishlistCountDash';
      set(countEl,'text',wishlist.length);
    }
  }

  function updateAuthNavButton() {
    const btn = 'authNavBtn';
    if (currentUser) {
      set(btn,'text',`👤 Dashboard`);
      set(btn,'onClick',openDashboardModal);
    } else {
      set(btn,'text',`👤 Login`);
      set(btn,'onClick',openAuthModal);
    }
  }

  const auth = supabaseClient.auth;
  let mode = 'login', busy = false, recoveryId = '', revision = 0;
  let recoveryUntil=0, resendAfter=0;
  const modes = {
    login:['Customer Login','Sign in with your verified email.','LOGIN NOW'],
    register:['Create Account','Use at least 12 characters and confirm your email.','REGISTER'],
    forgot:['Reset Password','We’ll email a reset link if the account exists.','SEND LINK'],
    reset:['Choose a new password','Enter a new password of at least 12 characters.','SAVE PASSWORD']
  };

  function authView(next) {
    mode = next;
    resetFormFields('authForm');
    const [title,subtitle,label] = modes[mode];
    publishView('auth',{mode,title})
    patch('authSubmitBtn',{text:label,disabled:!storeConfigured||busy})
    set('authSubtitle','text',storeConfigured?subtitle:subtitle+' Preview only. Test database disconnected.')
    set('authModal','display','flex');
  }
  function openAuthModal(){ if(!busy) authView('login'); }
  function closeAuthModal(){
    if(mode==='reset' && recoveryId)void handleLogout();
    resetFormFields('authForm');
    recoveryId = '';
    set('authModal','display','none');
  }
  function showForgotPasswordView(){ if(!busy) authView('forgot'); }
  function toggleAuthMode(){ if(busy)return; if(mode==='reset') closeAuthModal(); authView(mode==='login'?'register':'login'); }

  function clearCustomer(){
    recoveryId = '';
    revision++;
    currentUser = null;
    Activity.clear()
    Support.resetView();
    closeDashboardModal();
    publishView('orders',{rows:[]});
    publishView('wishlist',{products:[],count:0});
    for(const id of ['dashUserName','dashUserEmail','dashUserAvatar']) set(id,'text','');
    set('profileConfirm','value',set('updateProfileName','value',''));
    set('currentPassword','value',set('updateProfilePassword','value',''));
    updateAuthNavButton();
  }
  async function verifyCustomer(){
    const run = ++revision;
    try {
      const {data:{user},error} = await auth.getUser();
      if(run!==revision) return false;
      if(error || !user?.email_confirmed_at || !user.email) throw Error();
      if(currentUser?.id!==user.id)Support.resetView();
      currentUser = {id:user.id,email:user.email,verified:!!user.email_confirmed_at,roblox:String(user.user_metadata?.roblox||'').slice(0,20),contact:String(user.user_metadata?.contact||'').slice(0,120),promos:user.user_metadata?.promos===true,full_name:String(user.user_metadata?.full_name||'').slice(0,80)};
      updateAuthNavButton();
      return true;
    } catch {
      if(run===revision) clearCustomer();
      return false;
    }
  }
  async function initCustomer(){
    if(!storeConfigured) return;
    const url = new URL(location.href);
    const code = url.searchParams.get('code');
    const fragment = new URLSearchParams(url.hash.slice(1));
    const type = fragment.get('type'), token_hash = fragment.get('token_hash');
    if(code || token_hash || fragment.has('error') || url.searchParams.has('error')){
      history.replaceState(null,'',url.pathname);
      const invalid=()=>{
        authView('forgot');
        set('authSubtitle','text','This link expired or could not be verified. Request a fresh link and open it in the same browser.');
      };
      let result;
      if(token_hash && ['signup','invite','recovery'].includes(type) && /^[a-zA-Z0-9_-]{32,256}$/.test(token_hash)){
        if(!confirm('Continue with the KEZRBLX email you requested?'))return;
        result=await auth.verifyOtp({type,token_hash});
      }else if(code) result=await auth.exchangeCodeForSession(code);
      else return invalid();
      const {data,error}=result;
      if(error || !data.session || !await verifyCustomer() || data.user.id!==currentUser.id)return invalid();
      if(data.redirectType==='recovery' || (!code && ['recovery','invite'].includes(type))){
        recoveryId = currentUser.id;
        recoveryUntil=Date.now()+10*60*1000;
        authView('reset');
      }else showToast('Email verified. You are signed in.');
      return;
    }
    await verifyCustomer();
  }

  initCustomer().catch(()=>{clearCustomer();openAuthModal();set('authSubtitle','text','Connection interrupted. Please try again.');});

  async function handleAuthSubmit(event){
    event.preventDefault();
    if(busy || !storeConfigured) return;
    if(['reset','register'].includes(mode) && read('authPassword').value!==read('authConfirm').value){
      set('authSubtitle','text','Passwords do not match.');
      return;
    }
    busy = true;
    set('authSubmitBtn','text','Please wait…');
    set('authSubmitBtn','disabled',true);
    const email = read('authEmail').value.trim();
    const password = read('authPassword').value;
    const submittedMode=mode;
    try {
      if(mode==='forgot'){
        if(resendAfter>Date.now()){
          set('authSubtitle','text','Please wait a minute before requesting another link.');
          return;
        }
        resendAfter=Date.now()+60000;
        const {error} = await auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'});
        if(error && (!error.status || error.status===409 || error.status>=500)) throw Error();
        authView('login');
        set('authSubtitle','text','If an account exists, check your inbox and spam folder. Open the latest link in this browser.');
        return;
      }
      if(mode==='reset'){
        if(Date.now()>recoveryUntil){await handleLogout();authView('forgot');set('authSubtitle','text','Reset session expired. Request a new link.');return;}
        if(!recoveryId || !await verifyCustomer() || currentUser.id!==recoveryId) throw Error();
        const result=await auth.updateUser({password});
        if(result.error){
          set('authSubtitle','text','Password update failed. Check your connection or try a different strong password.');
          return;
        }
        recoveryId='';
        await handleLogout();
        authView('login');
        return alert('Password updated. Please sign in again.');
      }
      if(mode==='register'){
        const full_name = read('authName').value.trim();
        if(!full_name) throw Error();
        const {error} = await auth.signUp({email,password,options:{data:{full_name},emailRedirectTo:location.origin+'/'}});
        if(error && error.code!=='user_already_exists') throw Error();
        authView('login');
        return alert('Check your inbox for confirmation or sign in if already registered.');
      }
      const {error} = await auth.signInWithPassword({email,password});
      if(error || !await verifyCustomer()) throw Error();
      closeAuthModal();
      showToast('Signed in successfully.');
    } catch {
      set('authPassword','value','');
      set('authConfirm','value','');
      set('authSubtitle','text','Unable to complete request. Check your connection, credentials and password requirements.');
    } finally {
      busy = false;
      set('authSubmitBtn','disabled',!storeConfigured);
      if(submittedMode===mode)set('authSubmitBtn','text',modes[mode][2]);
    }
  }

  async function openDashboardModal() {
    if(!await verifyCustomer()) return openAuthModal();
    set('dashUserName','text',currentUser.full_name || currentUser.email.split('@')[0]);
    set('dashUserEmail','text',currentUser.email);
    set('dashUserAvatar','text',(currentUser.full_name || currentUser.email).charAt(0).toUpperCase());
    set('updateProfileName','value',currentUser.full_name || '');
    set('robloxName','value',currentUser.roblox)
    set('profileContact','value',currentUser.contact)
    set('promos','checked',currentUser.promos)
    set('verifiedEmail','text',currentUser.verified?'Email verified':'Confirmation pending')
    Activity.start()

    const countEl = 'wishlistCountDash';
    set(countEl,'text',wishlist.length);

    switchDashTab('orders');
    set('dashboardModal','display','flex');
  }

  function closeDashboardModal() { set('dashboardModal','display','none'); }

  function switchDashTab(tab) {
    publishView('tab',tab)
    if(tab==='inbox')Activity.inbox()
    if(tab==='orders')loadUserOrders()
    if(tab==='wishlist')loadUserWishlistDetails()
  }

  function loadUserWishlistDetails() {
    set('wishlistCountDash','text',wishlist.length)
    const products = accounts.filter(a=>wishlist.includes(a.id)).map(acc=>{
      const game = normalizeGame(acc.game);
      let detailsText = "";
      if(game === "steal an egg"){
        detailsText = `Username: ${acc.account || 'N/A'} | Money: ${acc.money || 'N/A'} | Speed: ${acc.speed || 'N/A'}`;
      } else if(game === "steal a brainrot"){
        detailsText = `Username: ${acc.account || 'N/A'} | Money: ${acc.money || 'N/A'} | Rebirth: ${acc.rebirth || 'N/A'}`;
      } else if(game === "blox fruits"){
        detailsText = `Username: ${acc.account || 'N/A'} | Level: ${acc.level || 'N/A'} | Fruit: ${acc.fruit || 'N/A'}`;
      } else if(game === "minecraft"){
        detailsText = `Username: ${acc.account || 'N/A'} | Access: ${acc.mcAccess || 'N/A'} | Rank: ${acc.mcRank || 'N/A'}`;
      } else {
        detailsText = `Platform: ${acc.dgPlatform || 'N/A'} | Info: ${acc.account || 'N/A'}`;
      }

      return {...productView(acc),detailsText}
    })
    publishView('wishlist',{products,count:wishlist.length})
  }

  async function handleUpdateProfile(event) {
    event.preventDefault();
    const id = currentUser?.id;
    const full_name = read('updateProfileName').value.trim();
    const password = read('updateProfilePassword').value;
    const current = read('currentPassword').value;
    const repeated=read('profileConfirm').value;
    set('profileConfirm','value','');
    if(password!==repeated || password.length>128)return alert('Check your new password and confirmation.');
    set('currentPassword','value',set('updateProfilePassword','value',''));
    try {
      if(!id || !full_name || full_name.length>80 || !await verifyCustomer() || currentUser.id!==id) throw Error();
      const update = {data:{full_name,roblox:read('robloxName').value.trim(),contact:read('profileContact').value.trim(),promos:read('promos').checked}};
      if(password){
        if(!current || password.length<12) throw Error();
        const {data,error} = await auth.signInWithPassword({email:currentUser.email,password:current});
        if(error || data.user?.id!==id) throw Error();
        update.password = password;
      }
      if((await auth.updateUser(update)).error || !await verifyCustomer()) throw Error();
      set('dashUserName','text',currentUser.full_name);
      showToast('Profile updated.');
    } catch { if(!authGate.isPaused())alert('Profile update failed. Check your session and password requirements.'); }
  }

  async function handleLogout(){
    clearCustomer();
    try {
      if((await auth.signOut()).error) throw Error();
    } catch {
      sessionStorage.removeItem('kez-customer');
      alert('Session revocation failed. Close this tab and revoke other sessions.');
    }
    try { await Support.logout(); }
    catch { alert('Support logout failed. Clear site cookies on shared devices.'); }
  }

  async function preferences(save){
    const btn='saveAlerts', orders='notifyOrders', support='notifySupport';
    set(btn,'disabled',true);
    const {data,error}=await supabaseClient.rpc('kez_preferences',save?{p_orders:read(orders).checked,p_support:read(support).checked}:{});
    if(!error && data){
      set(orders,'checked',data.orders);set(support,'checked',data.support);
      set(btn,'disabled',false);
    }
    set('alertsNote','text',error?'Preferences unavailable. Reopen to retry.':(save?'Saved. ':'')+'Security emails are always enabled.');
  }

  function reportCustomerPayment(code) {
    return supabaseClient.rpc('kez_payment',{code,action:'submitted'})
  }

  let orderRequest = 0
  async function loadUserOrders() {
    const request = ++orderRequest
    const owner = currentUser?.id
    const active = () => request === orderRequest && currentUser?.id === owner
    const notice = message => publishView('orders',{message,rows:[]})
    if (!owner) return notice('Please log in to view your purchase history.')
    notice('Loading orders...')
    try {
      const rows = await Support.call({op:'history'})
      if (!active())return
      if (!Array.isArray(rows))throw Error('Order history unavailable.')
      Activity.counts(rows)
      if (!rows.length)return notice('No verified orders on this account. For older orders, contact support.')
      publishView('orders',{rows})
      Activity.filter()
    } catch (err) {
      if (active())notice(err.message)
    }
  }

  async function fetchLiveExchangeRate() {
    try {
      const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
      const data = await response.json();
      if (data && data.rates && data.rates.PHP) {
        liveUsdToPhpRate = data.rates.PHP;
      }
    } catch (err) {
      console.error("Failed to fetch live exchange rate, using default:", err);
    }
  }

  function changeCurrency(currency) {
    currentCurrency = currency;
    localStorage.setItem('kezrblx_currency', currency);
    renderAccounts();
  }

  function formatPrice(price){
    let value = String(price || "").replace(/₱/g,"").replace(/,/g,"");
    const phpNumber = parseFloat(value.replace(/[^0-9.-]/g, ""));
    if (isNaN(phpNumber)) return "₱0";

    if (currentCurrency === "USD") {
      const baseUsd = phpNumber / liveUsdToPhpRate;
      const usdValue = baseUsd + 0.30;
      return "$" + usdValue.toFixed(2);
    } else {
      return "₱" + phpNumber.toLocaleString("en-PH");
    }
  }

  async function loadSettings() {
    try {
      const { data } = await supabaseClient
        .from('settings')
        .select('value')
        .eq('key', 'site_announcement')
        .single();

      const modalEl = 'announcementModal';
      const textEl = 'announcementTextContent';
      if (data && data.value) {
        set(textEl,'text',data.value);
        set(modalEl,'display','flex');
      } else {
        set(modalEl,'display','none');
      }
    } catch (err) {
      console.error('Error loading announcement:', err);
    }
  }

  function closeAnnouncementModal() {
    set('announcementModal','display','none');
  }

  let shop, inventory, inventoryRevision=0, settingsRevision=0
  async function withinDeadline(request){
    let timer
    try{
      return await Promise.race([request,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Store request timed out')),8000)
      })])
    }finally{clearTimeout(timer)}
  }
  let streamReady
  function showAvailability(){
    const state=inventory===false||shop===false?'unavailable':
      !inventory?'checking':SandboxStore.enabled?'lab':shop||'checking'
    publishView('availability',state==='online' && streamReady!==true ? (streamReady===false?'polling':'checking') : state)
  }

  async function checkShopAvailability(){
    if(SandboxStore.enabled||!storeConfigured)return
    const revision=++settingsRevision
    try{
      const [status,controls]=await withinDeadline(Promise.all([
        supabaseClient.from('settings').select('value').eq('key','shop_status').maybeSingle(),
        StoreControls.load()
      ]))
      if(revision!==settingsRevision)return
      if(status.error||!controls)throw Error('Settings unavailable')
      shop=['offline','offline & ready'].includes(String(status.data?.value).toLowerCase())?'offline':'online'
    }catch{
      if(revision!==settingsRevision)return
      shop=false
    }
    showAvailability()
  }

  function setupVisitorCounter() {
    let count = parseInt(localStorage.getItem('site_visitor_count') || '1240');
    if (!sessionStorage.getItem('has_counted')) {
      count++;
      localStorage.setItem('site_visitor_count', count);
      sessionStorage.setItem('has_counted', 'true');
    }
    set('visitorCount','text',count.toLocaleString());
  }

  function updateLiveClock() {
    const now = new Date();
    const timeString = now.toTimeString().split(' ')[0];
    const updateTimeEl = 'updateTime';
    set(updateTimeEl,'text',timeString);
  }

  function openCheckoutModal(itemId) {
    const account = accounts.find(a => String(a.id) === String(itemId));
    if(!account||!Stock.can(account)) return;

    selectedCheckoutItem = { listing_type:account.listing_type,unitPrice:Number(account.price),id: account.id, price: formatPrice(account.price), game: account.game };
    set("checkoutItemId",'text',account.id);
    set("checkoutItemPrice",'text',formatPrice(account.price));

    Stock.open(account);

    const game = normalizeGame(account.game);
    publishView('overview',productView(account));
    const isDigital = game === 'digital goods';
    set('checkoutModal','className','modal-overlay'+(isDigital?' digital-checkout':''))
    switchCheckoutMode('onsite');
    resetFormFields('onSiteOrderForm');

    set("orderSuccessView",'display',"none");
    set("checkoutModal",'display',"flex");
    if(isDigital||Stock.item(account))set('checkoutBox','scrollRequest',{block:'start'})
  }

  function closeCheckoutModal() {
    const modal = "checkoutModal";
    set(modal,'display',"none");
    set('checkoutModal','className','modal-overlay')
  }

  function switchCheckoutMode(mode) {
    set('orderSuccessView','display','none')
    publishView('checkoutMode',mode)
  }

  function openImageModal(url) {
    const modal = "imageModal";
    const modalImg = "modalFullImage";
    const safe=StoreControls.productURL(url)
    if(!safe)return
    set(modalImg,'src',safe);
    set(modal,'display',"flex");
  }

  function closeImageModal() {
    set("imageModal",'display',"none");
  }

  let checkoutAttempt;
  async function submitOnSiteOrder(event) {
    event.preventDefault();
    const submit = 'placeOrderBtn';
    if (read(submit).disabled||Stock.item(selectedCheckoutItem)&&!Stock.update()) return;
    const payload = {
      ...(Stock.item(selectedCheckoutItem)?{quantity:Number(read('units').value),unitPrice:selectedCheckoutItem.unitPrice}:{}),
      op:'checkout', item:String(selectedCheckoutItem.id),
      name:read('orderBuyerName').value.trim(),
      contact:read('orderContact').value.trim(),
      payment:read('orderPaymentMethod').value
    };
    const fingerprint = JSON.stringify(payload);
    if (checkoutAttempt?.fingerprint !== fingerprint) checkoutAttempt = {fingerprint, request:crypto.randomUUID()};
    let uniqueOrderCode;
    set(submit,'disabled',true);
    Stock.lock(true);set(submit,'text','SUBMITTING…');
    try {
      const result = SandboxStore.enabled?await SandboxStore.checkout(payload,checkoutAttempt.request):await Support.call({...payload, request:checkoutAttempt.request});
      if(!result.code)throw Error('Check order history before retrying.')
      uniqueOrderCode = result.code;
      if(result.state&&result.state!=='held'||result.expires&&Date.parse(result.expires)<=Date.now()){
        checkoutAttempt=null;loadAccounts()
        throw Error('Check order '+result.code+' in your history before paying. This reservation is no longer active.')
      }
      if(result.expires)set('holdReceipt','text',formatUnits(result.quantity)+' · '+result.total+' · '+result.state+' until '+new Date(result.expires).toLocaleString())
      set('quantityBox','hidden',true)
      loadAccounts();
      checkoutAttempt = null;
    } catch (err) {
      if(selectedCheckoutItem?.game==='Robux Via Username')loadAccounts()
      alert(err.message);
      return;
    } finally {
      set(submit,'disabled',false);
      Stock.lock(false);if(Stock.item(selectedCheckoutItem))Stock.update();set(submit,'text',SandboxStore.enabled?'PLACE TEST ORDER':'SUBMIT ORDER');
    }

    showToast(`Order created successfully! Code: ${uniqueOrderCode}`, '🎉');

    publishView('checkoutMode','success');
    set("successOrderCode",'text',uniqueOrderCode);
    set("orderSuccessView",'display',"block");
  }

  function normalizeGame(game){ return String(game || "").trim().toLowerCase().replace(/\s+/g, " "); }
  function normalizeSearchText(value){ return String(value ?? "").toLowerCase().trim().replace(/₱/g,"").replace(/,/g,"").replace(/php/gi,"").replace(/\s+/g," "); }

  function getPriceNumber(price){
    const parsed = parseFloat(String(price || "").replace(/[^0-9.-]/g, ""));
    return isNaN(parsed) ? 0 : parsed;
  }

  function parseDateAdded(value){
    if(!value) return null;
    const date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function isNewAccount(dateAdded){
    const addedDate = parseDateAdded(dateAdded);
    if(!addedDate) return false;
    const now = new Date();
    const diffDays = (now - addedDate) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= NEW_DAYS;
  }



  function sortAccounts(list){
    const sorted = [...list];
    if(currentSort==='newest')sorted.sort((a,b)=>(Date.parse(b.date_added||b.listed_at)||0)-(Date.parse(a.date_added||a.listed_at)||0))
    else if(currentSort === "default") {
      sorted.sort((a,b) => {
        if(currentCategory==='robux via username')return Number(a.price)-Number(b.price)
        const aFeatured = a.featured ? 1 : 0;
        const bFeatured = b.featured ? 1 : 0;
        return bFeatured - aFeatured;
      });
    } else if(currentSort === "low") {
      sorted.sort((a,b) => getPriceNumber(a.price) - getPriceNumber(b.price));
    } else if(currentSort === "high") {
      sorted.sort((a,b) => getPriceNumber(b.price) - getPriceNumber(a.price));
    }
    return sorted;
  }

  function handleSearchInput() {
    const input = "searchInput";
    const val = read(input).value.trim().toLowerCase();
    const clearBtn = "clearButton";
    set(clearBtn,'display',val !== "" ? "flex" : "none");

    const dropdown = "suggestionsDropdown";
    if(!val || accounts.length === 0) {
      set(dropdown,'display',"none");
      return;
    }

    const matches = accounts.filter(acc => {
      const idMatch = String(acc.id || "").toLowerCase().includes(val);
      const accMatch = String(acc.account || "").toLowerCase().includes(val);
      const gameMatch = String(acc.game || "").toLowerCase().includes(val);
      const fruitMatch = String(acc.fruit || "").toLowerCase().includes(val);
      const dgMatch = String(acc.dgPlatform || "").toLowerCase().includes(val);
      return idMatch || accMatch || gameMatch || fruitMatch || dgMatch;
    }).slice(0, 5);

    if(matches.length === 0) {
      set(dropdown,'display',"none");
      return;
    }

    publishView('suggestions',matches)
    set(dropdown,'display',"block");
  }

  function selectSuggestion(id) {
    set("searchInput",'value',id);
    set("suggestionsDropdown",'display',"none");
    searchAccounts();
  }

  function clearSearch(){
    const input = "searchInput";
    set(input,'value',"");
    currentSearch = "";
    set("clearButton",'display',"none");
    set("suggestionsDropdown",'display',"none");
    applyFilters();
  }



  function matchesSmartSearch(account, query){
    const normalized = normalizeSearchText(query);
    if(!normalized) return true;
    const textData = Object.values(account).join(" ").toLowerCase();
    return normalized.split(/\s+/).every(token => textData.includes(token));
  }

  function productView(account){
    const price=getPriceNumber(account.price)
    const old=getPriceNumber(account.old_price||account.original_price)
    return {
      account,game:normalizeGame(account.game),item:Stock.item(account),
      stock:Stock.status(account),available:Stock.can(account),saved:wishlist.includes(account.id),
      recent:isNewAccount(account.date_added||account.dateAdded),price:formatPrice(old>price?price:account.price),
      oldPrice:old>price?formatPrice(old):null,savings:old>price?formatPrice(old-price):null
    }
  }

  function renderAccounts(){
    const sorted=sortAccounts(currentFilteredAccounts)
    const total=Math.ceil(sorted.length/ITEMS_PER_PAGE)
    currentPage=Math.min(currentPage,total||1)
    const start=(currentPage-1)*ITEMS_PER_PAGE
    publishView('catalog',{page:currentPage,total,products:sorted.slice(start,start+ITEMS_PER_PAGE).map(productView)})
  }

  function changePage(page) {
    currentPage = page;
    renderAccounts();
    set('appearance','scrollTop',{})
  }

  function updateCategoryCounts() {
    set('countRobux','text',accounts.filter(a=>normalizeGame(a.game)==='robux via username').length)
    set("countAll",'text',accounts.length);
    set("countEgg",'text',accounts.filter(a => normalizeGame(a.game) === "steal an egg").length);
    set("countBrainrot",'text',accounts.filter(a => normalizeGame(a.game) === "steal a brainrot").length);
    set("countBlox",'text',accounts.filter(a => normalizeGame(a.game) === "blox fruits").length);
    set("countMinecraft",'text',accounts.filter(a => normalizeGame(a.game) === "minecraft").length);
    set("countDigital",'text',accounts.filter(a => normalizeGame(a.game) === "digital goods").length);
  }

  function applyFilters(){
    const query = currentSearch.trim().toLowerCase();
    currentFilteredAccounts = accounts.filter(acc => {
      const game = normalizeGame(acc.game);
      const lType = String(acc.listing_type || "Account").trim();

      if(currentCategory !== "all" && game !== currentCategory) return false;
      if(currentTypeFilter !== "all" && lType.toLowerCase() !== currentTypeFilter.toLowerCase()) return false;
      if(query !== "" && !matchesSmartSearch(acc, query)) return false;
      return true;
    });
    currentPage = 1;
    renderAccounts();
  }

  function searchAccounts(){
    const input = "searchInput";
    currentSearch = read(input).value.trim();
    set("suggestionsDropdown",'display',"none");
    applyFilters();
  }



  function selectCategory(category){
    currentCategory = category;
    set('filters','category',category)
    applyFilters();
  }

  function changeTypeFilter(value) {
    currentTypeFilter = value;
    applyFilters();
  }

  function changeSort(value){
    currentSort = value;
    renderAccounts();
  }

  async function loadAccounts(){
    const revision=++inventoryRevision
    try{
      if(SandboxStore.enabled)await withinDeadline(SandboxStore.refresh())
      else{
        if(!storeConfigured)throw Error('Store disconnected')
        const [list,stock]=await withinDeadline(Promise.all([supabaseClient.from('accounts').select('*'),Stock.refresh()]))
        if(revision!==inventoryRevision)return
        if(list.error||!Array.isArray(list.data)||!stock)throw Error('Inventory unavailable')
        accounts=list.data.filter(acc=>String(acc.status).toLowerCase()==='available')
        for(const a of accounts)a.image_url=StoreControls.productURL(a.image_url)
        updateCategoryCounts()
        applyFilters()
        updateLiveClock()
      }
      if(revision!==inventoryRevision)return
      inventory=true
    }catch{
      if(revision!==inventoryRevision)return
      inventory=false
    }
    showAvailability()
  }

  function retryStore(){
    loadAccounts()
    loadLatestVouches()
    checkShopAvailability()
  }

  async function loadLatestVouches(){
    try{
      const {data,error}=await withinDeadline(config.labSupport?Support.realtime.rpc('kez_lab_reviews'):supabaseClient.rpc('kez_reviews'))
      if(error)throw error
      publishView('vouches',Array.isArray(data)?data.slice(0,4):[])
    }catch{publishView('vouches',false)}
  }

  if(SandboxStore.enabled)SandboxStore.init();
  retryStore()
  loadSettings()
  setupVisitorCounter();

  function connect(){
    const {data:{subscription}}=auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT')clearCustomer()
      if(event==='TOKEN_REFRESHED')setTimeout(verifyCustomer,0)
    })
    let stockTimer
    const stopStock=storeConfigured&&watchStock(supabaseClient,()=>{
      if(!stockTimer)stockTimer=setTimeout(()=>{stockTimer=null;loadAccounts()},1200)
    },ready=>{streamReady=ready;showAvailability()})
    const refresh=setInterval(retryStore,30000)
    const expiry=setInterval(()=>{if(Stock.expire())renderAccounts()},1000)
    const holds=SandboxStore.enabled&&setInterval(SandboxStore.checkPending,5000)
    return ()=>{
      clearInterval(refresh)
      clearInterval(expiry)
      clearInterval(holds)
      clearTimeout(stockTimer)
      if(stopStock)stopStock()
      subscription.unsubscribe()
      Activity.stop()
      Support.stop()
    }
  }

  return {
    connect,retryStore,
    recoveryClient:supabaseClient,
    shopServices:{Activity,Stock,Support,SandboxStore},selectSuggestion,
    closeAuthModal,
    handleAuthSubmit,
    showForgotPasswordView,
    toggleAuthMode,
    openImageModal,
    toggleWishlist,
    openCheckoutModal,
    changePage,
    closeCheckoutModal,
    switchCheckoutMode,
    submitOnSiteOrder,
    closeImageModal,
    changeCurrency,
    toggleTheme,
    handleSearchInput,
    clearSearch,
    searchAccounts,
    selectCategory,
    changeTypeFilter,
    changeSort,
    closeAnnouncementModal,
    reportCustomerPayment,
    closeDashboardModal,
    loadUserWishlistDetails,
    switchDashTab,
    preferences,
    handleUpdateProfile,
    handleLogout
  }
}
