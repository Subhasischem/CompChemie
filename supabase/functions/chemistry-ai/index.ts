import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { createHandler } from "./handler.mjs";
import { withSecurityTelemetry } from "./security-telemetry.mjs";

Deno.serve(withSecurityTelemetry(createHandler({env:(name:string)=>Deno.env.get(name),createClient})));
