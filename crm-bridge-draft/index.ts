import {makeHandler} from './core.mjs';
Deno.serve(makeHandler({
 mainKey:Deno.env.get('CRM_MAIN_PUBLISHABLE_KEY'),
 crmServerKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
}));
