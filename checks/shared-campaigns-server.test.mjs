import test from "node:test";
import assert from "node:assert/strict";
import {createWorkspaceHandler} from "../supabase/functions/wamarket-workspace/core.js";
import {saveShared,loadShared,mazdaDraft,fromRow,ensureCampaignFolder} from "../lib/shared-campaigns.mjs";
test("existing backend: two authorized users share one campaign; stale update and viewer writes blocked",async()=>{
 const identities=Object.fromEntries([["trav","coordinator"],["mc","owner"],["viewer","viewer"],["blocked","viewer"]].map(([id,role])=>[id,{id,email:id+"@example.test",email_confirmed_at:"2026-12-29",app_metadata:{wamarket_access:id!=="blocked",wamarket_role:role},user_metadata:{name:id}}]));
 const rows=new Map();
 const handler=createWorkspaceHandler({SUPABASE_URL:"https://example.test",SUPABASE_SERVICE_ROLE_KEY:"test-only"},async(url,opts)=>{
  const u=new URL(url),path=u.pathname,method=opts.method,body=opts.body?JSON.parse(opts.body):null;
  if(path==="/auth/v1/user")return Response.json(identities[opts.headers.Authorization?.slice(7)]||{});
  if(path==="/auth/v1/admin/users")return Response.json({users:Object.values(identities)});
  if(["/rest/v1/wamarket_presence","/rest/v1/wamarket_dashboards","/rest/v1/wamarket_integrations"].includes(path))return Response.json([]);
  if(path==="/rest/v1/wamarket_records"){
   const id=u.searchParams.get("id")?.slice(3),version=Number(u.searchParams.get("version")?.slice(3));
   if(method==="POST"){assert(!rows.has(body.id));rows.set(body.id,structuredClone(body));return Response.json([rows.get(body.id)]);}
   if(method==="PATCH"){let old=rows.get(id);if(!old||old.version!==version)return Response.json([]);const row={...old,...body};rows.set(id,row);return Response.json([row]);}
   return Response.json(id?(rows.has(id)?[rows.get(id)]:[]):[...rows.values()]);
  }
  throw Error("Unexpected isolated request: "+path)
 });
 const request=id=>async(route,body)=>{
  const response=await handler(new Request("https://example.test/?route="+route,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+id},...(body?{body:JSON.stringify(body)}:{})}));
  const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});return result;
 };
 const trav={id:"trav",role:"coordinator",name:"Trav"},mc={id:"mc",role:"owner",name:"McKenzie"};
 const initial=await saveShared(request("trav"),mazdaDraft(),null,trav,"campaign-id");assert.equal(initial.version,1);
 await ensureCampaignFolder(request("trav"),initial);
 const other=(await loadShared(request("mc"))).active[0];assert.equal(other.id,initial.id);
 const newer=await saveShared(request("mc"),{...fromRow(other),goal:"Reviewed shared goal"},other,mc,"campaign-id");
 assert.equal(newer.version,2);assert.equal((await loadShared(request("trav"))).active[0].data.campaignPlan.goal,"Reviewed shared goal");
 await assert.rejects(saveShared(request("trav"),{...fromRow(initial),goal:"Stale"},initial,trav,"campaign-id"),e=>e.status===409);
 await assert.rejects(request("viewer")("record",{record:{id:"bad",kind:"project",title:"Denied"}}),e=>e.status===403);
 await assert.rejects(request("blocked")("state"),e=>e.status===403);
 assert.equal([...rows.values()].filter(r=>r.data.kind==="project").length,1);assert.equal([...rows.values()].filter(r=>r.data.kind==="folder").length,1);assert([...rows.values()].every(r=>["project","folder","__notification"].includes(r.data.kind)));assert.equal(rows.get("campaign-id").data.createdById,"trav");
});
