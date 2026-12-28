const { createClient } = supabase;
const supabaseUrl = 'https://ytrtivbepvpjbgdtuqrt.supabase.co';
const supabaseKey = 'sb_publishable_qWOJctjWQouOqSzjek73pw_FYz7MbyS';
const supabaseClient = marketplaceClient(createClient, supabaseUrl, supabaseKey);
window.reviewClient = window.labSupport ? labSupportClient() : supabaseClient
