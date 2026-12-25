import {makeHandler} from './core-v3.mjs';
Deno.serve(makeHandler({
 mainKey:Deno.env.get('CRM_MAIN_PUBLISHABLE_KEY') ?? "sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0",
 crmServerKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
}));
