// Main project only. Deploy after secret configuration and security review; never log raw records or credentials.
import {makeSourceGateway} from './source-gateway.mjs';
Deno.serve(makeSourceGateway({
 secret:Deno.env.get('CRM_V4_GATEWAY_SECRET'),
 mainKey:Deno.env.get('CRM_MAIN_PUBLISHABLE_KEY') ?? 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0',
 sourceServerKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
}));
