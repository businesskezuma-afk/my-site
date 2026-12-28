import {publishView} from './views'
import {createClient} from '@supabase/supabase-js'
import {createBackend} from './backend'
import {createActivity} from './activity'
import {createStock} from './stock'
import {createSandboxStore} from './sandbox-store'
import {createStoreControls} from './store-controls'
import {createSupport} from './support-client'

export default function start(config){
  const backend=createBackend(config,createClient)
  const {marketplaceClient,labSupportClient,verifiedAdmin,liveStore,storeConfigured}=backend
  const dependencies={config,...backend,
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
  let currentSort = "default";document.getElementById('sortSelect').value='default';
  let currentCurrency = localStorage.getItem('kezrblx_currency') || "PHP";
  let liveUsdToPhpRate = 62.84;
  let selectedCheckoutItem = null;
  localStorage.removeItem('custom_current_user');
  let currentUser = null;

  let wishlist = JSON.parse(localStorage.getItem('kezrblx_wishlist') || '[]');

  function showToast(message, icon = '🔔') {
    const container = document.getElementById('toastContainer');
    if(!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast-banner';
    const badge=document.createElement('span')
    badge.style.fontSize='16px'
    badge.textContent=icon
    toast.append(badge, ' '+message)

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('kezrblx_theme', newTheme);
    updateThemeButton(newTheme);
  }

  function updateThemeButton(theme) {
    const btn = document.getElementById('themeToggleBtn');
    if(btn) {
      btn.textContent = theme === 'light' ? '☀️ Light Mode' : '🌙 Dark Mode';
    }
  }

  (function() {
    const savedTheme = localStorage.getItem('kezrblx_theme');
    let initialTheme = savedTheme;
    if (!initialTheme) {
      initialTheme = 'dark';
    }
    document.documentElement.setAttribute('data-theme', initialTheme);
    queueMicrotask(() => {
      updateThemeButton(initialTheme);
      updateAuthNavButton();
      const selectEl = document.getElementById('currencySelect');
      if(selectEl) selectEl.value = currentCurrency;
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
      const countEl = document.getElementById('wishlistCountDash');
      if(countEl) countEl.textContent = wishlist.length;
    }
  }

  function updateAuthNavButton() {
    const btn = document.getElementById('authNavBtn');
    if (currentUser) {
      btn.textContent = `👤 Dashboard`;
      btn.onclick = openDashboardModal;
    } else {
      btn.textContent = `👤 Login`;
      btn.onclick = openAuthModal;
    }
  }


  const field = id => document.getElementById(id);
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
    field('authForm').reset();
    const [title,subtitle,label] = modes[mode];
    publishView('auth',{mode,title,label,disabled:!storeConfigured||busy,
      subtitle:storeConfigured ? subtitle : subtitle+' Preview only. Test database disconnected.'});
    field('authSubtitle').textContent=storeConfigured ? subtitle : subtitle+' Preview only. Test database disconnected.';
    field('authModal').style.display = 'flex';
  }
  function openAuthModal(){ if(!busy) authView('login'); }
  function closeAuthModal(){
    if(mode==='reset' && recoveryId)void handleLogout();
    field('authForm').reset();
    recoveryId = '';
    field('authModal').style.display = 'none';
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
    for(const id of ['dashUserName','dashUserEmail','dashUserAvatar']) field(id).textContent='';
    field('profileConfirm').value=field('updateProfileName').value='';
    field('currentPassword').value = field('updateProfilePassword').value = '';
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
  auth.onAuthStateChange(event=>{
    if(event==='SIGNED_OUT') clearCustomer();
    if(event==='TOKEN_REFRESHED') setTimeout(verifyCustomer,0);
  });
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
        field('authSubtitle').textContent='This link expired or could not be verified. Request a fresh link and open it in the same browser.';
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
  // A pasted email link may navigate only the fragment of an already open tab.
  window.addEventListener('hashchange',()=>{
    const params=new URLSearchParams(location.hash.slice(1));
    if(params.has('token_hash')||params.has('error')) location.reload();
  });
  initCustomer().catch(()=>{clearCustomer();openAuthModal();field('authSubtitle').textContent='Connection interrupted. Please try again.';});

  async function handleAuthSubmit(event){
    event.preventDefault();
    if(busy || !storeConfigured) return;
    if(['reset','register'].includes(mode) && field('authPassword').value!==field('authConfirm').value){
      field('authSubtitle').textContent='Passwords do not match.';
      return;
    }
    busy = true;
    field('authSubmitBtn').textContent='Please wait…';
    field('authSubmitBtn').disabled = true;
    const email = field('authEmail').value.trim();
    const password = field('authPassword').value;
    const submittedMode=mode;
    try {
      if(mode==='forgot'){
        if(resendAfter>Date.now()){
          field('authSubtitle').textContent='Please wait a minute before requesting another link.';
          return;
        }
        resendAfter=Date.now()+60000;
        const {error} = await auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'});
        if(error && (!error.status || error.status>=500)) throw Error();
        authView('login');
        field('authSubtitle').textContent='If an account exists, check your inbox and spam folder. Open the latest link in this browser.';
        return;
      }
      if(mode==='reset'){
        if(Date.now()>recoveryUntil){await handleLogout();authView('forgot');field('authSubtitle').textContent='Reset session expired. Request a new link.';return;}
        if(!recoveryId || !await verifyCustomer() || currentUser.id!==recoveryId) throw Error();
        const result=await auth.updateUser({password});
        if(result.error){
          field('authSubtitle').textContent='Password update failed. Check your connection or try a different strong password.';
          return;
        }
        recoveryId='';
        await handleLogout();
        authView('login');
        return alert('Password updated. Please sign in again.');
      }
      if(mode==='register'){
        const full_name = field('authName').value.trim();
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
      field('authPassword').value = '';
      field('authConfirm').value='';
      field('authSubtitle').textContent='Unable to complete request. Check your connection, credentials and password requirements.';
    } finally {
      busy = false;
      field('authSubmitBtn').disabled = !storeConfigured;
      if(submittedMode===mode)field('authSubmitBtn').textContent=modes[mode][2];
    }
  }

  async function openDashboardModal() {
    if(!await verifyCustomer()) return openAuthModal();
    document.getElementById('dashUserName').textContent = currentUser.full_name || currentUser.email.split('@')[0];
    document.getElementById('dashUserEmail').textContent = currentUser.email;
    document.getElementById('dashUserAvatar').textContent = (currentUser.full_name || currentUser.email).charAt(0).toUpperCase();
    document.getElementById('updateProfileName').value = currentUser.full_name || '';
    field('robloxName').value=currentUser.roblox
    field('profileContact').value=currentUser.contact
    field('promos').checked=currentUser.promos
    field('verifiedEmail').textContent=currentUser.verified?'Email verified':'Confirmation pending'
    Activity.start()

    const countEl = document.getElementById('wishlistCountDash');
    if(countEl) countEl.textContent = wishlist.length;

    switchDashTab('orders');
    document.getElementById('dashboardModal').style.display = 'flex';
  }

  function closeDashboardModal() { document.getElementById('dashboardModal').style.display = 'none'; }

  function switchDashTab(tab) {
    publishView('tab',tab)
    if(tab==='inbox')Activity.inbox()
    if(tab==='orders')loadUserOrders()
    if(tab==='wishlist')loadUserWishlistDetails()
  }

  function loadUserWishlistDetails() {
    field('wishlistCountDash').textContent=wishlist.length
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
    const full_name = field('updateProfileName').value.trim();
    const password = field('updateProfilePassword').value;
    const current = field('currentPassword').value;
    const repeated=field('profileConfirm').value;
    field('profileConfirm').value='';
    if(password!==repeated || password.length>128)return alert('Check your new password and confirmation.');
    field('currentPassword').value = field('updateProfilePassword').value = '';
    try {
      if(!id || !full_name || full_name.length>80 || !await verifyCustomer() || currentUser.id!==id) throw Error();
      const update = {data:{full_name,roblox:field('robloxName').value.trim(),contact:field('profileContact').value.trim(),promos:field('promos').checked}};
      if(password){
        if(!current || password.length<12) throw Error();
        const {data,error} = await auth.signInWithPassword({email:currentUser.email,password:current});
        if(error || data.user?.id!==id) throw Error();
        update.password = password;
      }
      if((await auth.updateUser(update)).error || !await verifyCustomer()) throw Error();
      field('dashUserName').textContent = currentUser.full_name;
      showToast('Profile updated.');
    } catch { alert('Profile update failed. Check your session and password requirements.'); }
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
    const btn=field('saveAlerts'), orders=field('notifyOrders'), support=field('notifySupport');
    btn.disabled=true;
    const {data,error}=await supabaseClient.rpc('kez_preferences',save?{p_orders:orders.checked,p_support:support.checked}:{});
    if(!error && data){
      orders.checked=data.orders;support.checked=data.support;
      btn.disabled=false;
    }
    field('alertsNote').textContent=error?'Preferences unavailable. Reopen to retry.':(save?'Saved. ':'')+'Security emails are always enabled.';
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

      const modalEl = document.getElementById('announcementModal');
      const textEl = document.getElementById('announcementTextContent');
      if (data && data.value) {
        textEl.textContent = data.value;
        modalEl.style.display = 'flex';
      } else {
        modalEl.style.display = 'none';
      }
    } catch (err) {
      console.error('Error loading announcement:', err);
    }
  }

  function closeAnnouncementModal() {
    document.getElementById('announcementModal').style.display = 'none';
  }

  async function checkShopAvailability() {
    try {
      const { data } = await supabaseClient
        .from('settings')
        .select('value')
        .eq('key', 'shop_status')
        .single();

      const status = data ? data.value : 'online';
      const badge = document.getElementById('onlineBadgeContainer');
      const dot = document.getElementById('onlineDot');
      const text = document.getElementById('onlineText');

      if(status === 'offline' || status === 'Offline & Ready' || status === 'Offline') {
        badge.style.color = '#ff5f56';
        badge.style.borderColor = 'rgba(255,95,92,0.25)';
        badge.style.background = 'rgba(255,95,92,0.08)';
        dot.style.background = '#ff5f56';
        dot.style.boxShadow = '0 0 8px #ff5f56';
        text.textContent = 'OFFLINE (MESSAGE ONLY)';
      } else {
        badge.style.color = 'var(--green-light)';
        badge.style.borderColor = 'rgba(0,213,100,0.25)';
        badge.style.background = 'var(--green-soft)';
        dot.style.background = 'var(--green-light)';
        dot.style.boxShadow = '0 0 8px var(--green-light)';
        text.textContent = 'ONLINE & READY';
      }
    } catch (err) {
      console.error('Error loading shop status:', err);
    }
  }

  function setupVisitorCounter() {
    let count = parseInt(localStorage.getItem('site_visitor_count') || '1240');
    if (!sessionStorage.getItem('has_counted')) {
      count++;
      localStorage.setItem('site_visitor_count', count);
      sessionStorage.setItem('has_counted', 'true');
    }
    document.getElementById('visitorCount').textContent = count.toLocaleString();
  }

  function updateLiveClock() {
    const now = new Date();
    const timeString = now.toTimeString().split(' ')[0];
    const updateTimeEl = document.getElementById('updateTime');
    if(updateTimeEl) updateTimeEl.textContent = timeString;
  }

  function openCheckoutModal(itemId) {
    const account = accounts.find(a => String(a.id) === String(itemId));
    if(!account) return;

    selectedCheckoutItem = { listing_type:account.listing_type,unitPrice:Number(account.price),id: account.id, price: formatPrice(account.price), game: account.game };
    document.getElementById("checkoutItemId").textContent = account.id;
    document.getElementById("checkoutItemPrice").textContent = formatPrice(account.price);

    Stock.open(account);
    const previewContainer = document.getElementById("checkoutItemPreviewContent");
    const game = normalizeGame(account.game);
    publishView('overview',productView(account));
    const isDigital = game === 'digital goods';
    field('checkoutModal').classList.toggle('digital-checkout',isDigital);
    switchCheckoutMode('onsite');
    document.getElementById("onSiteOrderForm").reset();
    document.getElementById("modeOnSite").style.display = "block";
    document.getElementById("modeFb").style.display = "none";
    document.getElementById("orderSuccessView").style.display = "none";
    document.getElementById("checkoutModal").style.display = "flex";
    if (isDigital||Stock.item(account)) previewContainer.closest(".modal-box").scrollTop = 0;
  }

  function closeCheckoutModal() {
    const modal = document.getElementById("checkoutModal");
    modal.style.display = "none";
    modal.classList.remove("digital-checkout");
  }

  function switchCheckoutMode(mode) {
    field('orderSuccessView').style.display = 'none'
    publishView('checkoutMode',mode)
  }

  function openImageModal(url) {
    const modal = document.getElementById("imageModal");
    const modalImg = document.getElementById("modalFullImage");
    const safe=StoreControls.productURL(url)
    if(!safe)return
    modalImg.src = safe;
    modal.style.display = "flex";
  }

  function closeImageModal() {
    document.getElementById("imageModal").style.display = "none";
  }

  let checkoutAttempt;
  async function submitOnSiteOrder(event) {
    event.preventDefault();
    const submit = document.getElementById('placeOrderBtn');
    if (submit.disabled||Stock.item(selectedCheckoutItem)&&!Stock.update()) return;
    const payload = {
      ...(Stock.item(selectedCheckoutItem)?{quantity:Number(field('units').value),unitPrice:selectedCheckoutItem.unitPrice}:{}),
      op:'checkout', item:String(selectedCheckoutItem.id),
      name:document.getElementById('orderBuyerName').value.trim(),
      contact:document.getElementById('orderContact').value.trim(),
      payment:document.getElementById('orderPaymentMethod').value
    };
    const fingerprint = JSON.stringify(payload);
    if (checkoutAttempt?.fingerprint !== fingerprint) checkoutAttempt = {fingerprint, request:crypto.randomUUID()};
    let uniqueOrderCode;
    submit.disabled = true;
    Stock.lock(true);submit.textContent = 'SUBMITTING…';
    try {
      const result = SandboxStore.enabled?await SandboxStore.checkout(payload,checkoutAttempt.request):await Support.call({...payload, request:checkoutAttempt.request});
      if(!result.code)throw Error('Check order history before retrying.')
      uniqueOrderCode = result.code;
      if(result.state&&result.state!=='held'||result.expires&&Date.parse(result.expires)<=Date.now()){
        checkoutAttempt=null;loadAccounts()
        throw Error('Check order '+result.code+' in your history before paying. This reservation is no longer active.')
      }
      if(result.expires)field('holdReceipt').textContent=result.quantity+' units · '+result.total+' · '+result.state+' until '+new Date(result.expires).toLocaleString()
      field('quantityBox').hidden=true
      loadAccounts();
      checkoutAttempt = null;
    } catch (err) {
      alert(err.message);
      return;
    } finally {
      submit.disabled = false;
      Stock.lock(false);if(Stock.item(selectedCheckoutItem))Stock.update();submit.textContent = SandboxStore.enabled?'PLACE TEST ORDER':'SUBMIT ORDER';
    }

    showToast(`Order created successfully! Code: ${uniqueOrderCode}`, '🎉');

    publishView('checkoutMode','success');
    document.getElementById("successOrderCode").textContent = uniqueOrderCode;
    document.getElementById("orderSuccessView").style.display = "block";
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
    const input = document.getElementById("searchInput");
    const val = input.value.trim().toLowerCase();
    const clearBtn = document.getElementById("clearButton");
    clearBtn.style.display = val !== "" ? "flex" : "none";

    const dropdown = document.getElementById("suggestionsDropdown");
    if(!val || accounts.length === 0) {
      dropdown.style.display = "none";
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
      dropdown.style.display = "none";
      return;
    }

    publishView('suggestions',matches)
    dropdown.style.display = "block";
  }

  function selectSuggestion(id) {
    document.getElementById("searchInput").value = id;
    document.getElementById("suggestionsDropdown").style.display = "none";
    searchAccounts();
  }

  function clearSearch(){
    const input = document.getElementById("searchInput");
    input.value = "";
    currentSearch = "";
    document.getElementById("clearButton").style.display = "none";
    document.getElementById("suggestionsDropdown").style.display = "none";
    applyFilters();
  }

  document.addEventListener("click", function(e) {
    if(!e.target.closest('.search-box')) {
      const dropdown = document.getElementById("suggestionsDropdown");
      if(dropdown) dropdown.style.display = "none";
    }
  });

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateCategoryCounts() {
    document.getElementById("countAll").textContent = accounts.length;
    document.getElementById("countEgg").textContent = accounts.filter(a => normalizeGame(a.game) === "steal an egg").length;
    document.getElementById("countBrainrot").textContent = accounts.filter(a => normalizeGame(a.game) === "steal a brainrot").length;
    document.getElementById("countBlox").textContent = accounts.filter(a => normalizeGame(a.game) === "blox fruits").length;
    document.getElementById("countMinecraft").textContent = accounts.filter(a => normalizeGame(a.game) === "minecraft").length;
    document.getElementById("countDigital").textContent = accounts.filter(a => normalizeGame(a.game) === "digital goods").length;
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
    const input = document.getElementById("searchInput");
    currentSearch = input.value.trim();
    document.getElementById("suggestionsDropdown").style.display = "none";
    applyFilters();
  }

  document.getElementById("searchInput").addEventListener("keydown", function(event){ if(event.key === "Enter") searchAccounts(); });

  function selectCategory(category, button){
    currentCategory = category;
    document.querySelectorAll(".category-btn").forEach(btn => btn.classList.remove("active"));
    button.classList.add("active");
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
    if(SandboxStore.enabled){
      try{await SandboxStore.refresh()}catch{field('tickerText').textContent='Inventory sandbox unavailable or expired. No live checkout.'}
      return
    }
    const [{data}]=await Promise.all([supabaseClient.from('accounts').select('*'),Stock.refresh()]);
    if(data) {
      accounts = data.filter(acc => String(acc.status).toLowerCase() === "available");
      for(const a of accounts)a.image_url=StoreControls.productURL(a.image_url);
      updateCategoryCounts();
      applyFilters();
      updateLiveClock();
    }
  }

  async function loadLatestVouches(){
    try{
      const {data,error}=await (config.labSupport?Support.realtime.rpc('kez_lab_reviews'):supabaseClient.rpc('kez_reviews'))
      if(error)throw error
      publishView('vouches',Array.isArray(data)?data.slice(0,4):[])
    }catch{publishView('vouches',false)}
  }

  if(SandboxStore.enabled)SandboxStore.init();
  loadAccounts();
  loadLatestVouches();
  loadSettings();StoreControls.load();
  checkShopAvailability();
  setupVisitorCounter();

  if(storeConfigured){
    let stockTimer
    supabaseClient.channel('kez-stock').on('broadcast',{event:'refresh'},()=>{
      if(!stockTimer)stockTimer=setTimeout(()=>{stockTimer=null;loadAccounts()},1200)
    }).subscribe()
  }
  setInterval(updateLiveClock, 1000);

  setInterval(() => {
    loadAccounts();
    loadLatestVouches();
    checkShopAvailability();
  }, 30000);

  return {
    shopServices:{Activity,Stock,Support},selectSuggestion,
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
