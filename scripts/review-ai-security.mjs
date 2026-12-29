// Read a sanitized NDJSON export from stdin; never connect to production.
import {summarizeSecurityEvents} from "../supabase/functions/chemistry-ai/security-telemetry.mjs";
try{
  const chunks=[];let size=0;
  for await(const chunk of process.stdin){
    size+=chunk.length;if(size>1048576)throw Error("Input limit");
    chunks.push(chunk);
  }
  const lines=Buffer.concat(chunks).toString("utf8").split(/\r?\n/).filter(line=>line.trim());
  if(lines.length>10000)throw Error("Event limit");
  console.log(JSON.stringify(summarizeSecurityEvents(lines.map(line=>JSON.parse(line))),null,2));
}catch{
  console.error("Invalid or excessive security event export. Supply sanitized cc-security-v1 NDJSON only.");
  process.exitCode=1;
}
