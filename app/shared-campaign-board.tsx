import React,{useEffect,useState} from "react";
import {cloudRequest,flushCloudWorkspace} from "../lib/cloud-workspace";
import {user} from "../lib/preview-store";
import {CHANNELS,editable,ensureCampaignFolder,fromRow,loadShared,makeUTM,mazdaDraft,newPlan,saveShared,slug} from "../lib/shared-campaigns.mjs";
import "./shared-campaign-board.css";
type Props={stores:string[],onOpen:(r:any)=>void,overview?:boolean,readOnlyPreview?:boolean};
export default function SharedCampaignBoard({stores,onOpen,overview=false,readOnlyPreview=false}:Props){
 const [data,D]=useState<any>(null),[err,E]=useState(""),[fetchError,FE]=useState(""),[draftId,ID]=useState(""),[msg,M]=useState(""),[q,Q]=useState(""),[store,S]=useState("All"),[draft,F]=useState<any>(null),[selected,R]=useState<any>(null),[busy,B]=useState(false),[placement,P]=useState<any>({destination:"",source:"facebook",medium:"organic_social",content:""}),[history,H]=useState(false);
 const canEdit=["owner","coordinator","executive"].includes(user().role);
 async function refresh(){try{D(await loadShared(cloudRequest));FE("");}catch(e:any){FE(e.message);}}
 useEffect(()=>{void refresh();const id=setInterval(refresh,10000);const focus=()=>void refresh();window.addEventListener("focus",focus);return()=>{clearInterval(id);window.removeEventListener("focus",focus)}},[]);
 function start(p:any,row:any=null,id?:string){R(row);F(p);ID(row?.id||id||crypto.randomUUID());M("");E("");P({destination:"",source:"facebook",medium:"organic_social",content:""});}
 function field(k:string,label:string,opts:any={}){return <label key={k}>{label}<input {...opts} value={draft[k]} onChange={e=>F({...draft,[k]:e.target.value})}/></label>}
 function area(k:string,label:string){return <label key={k}>{label}<textarea rows={2} value={draft[k]} onChange={e=>F({...draft,[k]:e.target.value})}/></label>}
 async function save(e:React.FormEvent){e.preventDefault();if(readOnlyPreview)return;B(true);E("");M("");try{
  // The server checks the exact version the editor opened. No stale merge.
  const row=await saveShared(cloudRequest,draft,selected,user(),draftId);
  M("Saved to the shared campaign board.");F(null);R(null);
  if(!selected)try{await ensureCampaignFolder(cloudRequest,row);}catch{M("Campaign saved; asset folder needs verification in the existing workspace.");}
  try {await flushCloudWorkspace();}catch{M("Campaign saved; other workspace views are catching up.");}
  await refresh();
 }catch(e:any){E(e.status===409?"A teammate saved a newer version, or this draft was already saved. Your draft remains open. Copy any changes you need, cancel, and reopen the shared record.":e.message)}finally{B(false)}}
 function addPlacement(){try{const campaign=draft.trackingKey||slug(draft.dealership+"_"+draft.title);const url=makeUTM(placement.destination,{...placement,campaign});if(draft.placements.some((p:any)=>p.url===url))throw Error("Use a unique creative label");F({...draft,trackingKey:campaign,placements:[...draft.placements,{...placement,campaign,url,id:crypto.randomUUID()}]});P({...placement,content:""});E("")}catch(e:any){E(e.message)}}
 const rows=(data?.active||[]).filter((r:any)=>(store==="All"||r.data.dealership===store||r.data.dealerships?.includes(store))&&String(r.data.title).toLowerCase().includes(q.toLowerCase()));
 const existingMazda=[...(data?.active||[]),...(data?.history||[])].find((r:any)=>r.id==="campaign-mazda-relocation-2027"||(r.data.dealership==="Walker Mazda"&&slug(r.data.title)===slug(mazdaDraft().title)));
 const list=(items:any[],old=false)=>items.map(row=><article className="sc-row" key={row.id}><div><strong>{row.data.title}</strong><small>{row.data.dealership||"Group"} · {row.data.kind==="event"?"Event":"Campaign"} · {row.data.owner||"Unassigned"}{row.data.date?" · "+row.data.date:""}</small></div><span className="sc-status">{row.data.status||"Unspecified"}</span><button type="button" onClick={()=>onOpen(row.data)}>Details</button>{!old&&canEdit&&editable(row)&&<button type="button" onClick={()=>start(fromRow(row),row)}>Edit plan</button>}</article>);
 return <section className="sc-board" aria-label="Shared campaigns">
  <header className="sc-heading"><div><small>ONE TEAM · ALL ROOFTOPS</small><h2>{overview?"Campaigns at a glance":"Shared campaigns"}</h2><p>One record per campaign or event. Authorized teammates see the same plan.</p></div>{canEdit&&<button className="sc-primary" onClick={()=>start(newPlan())}>+ New campaign</button>}</header>
  {fetchError&&<div className="sc-alert" role="alert">{fetchError} <button onClick={refresh}>Retry connection</button></div>}
  {err&&<div className="sc-alert" role="alert">{err} <button onClick={refresh}>Refresh board</button></div>}
  {msg&&<div className="sc-message" role="status">{msg}</div>}
  <div className="sc-starter"><div><b>January 4 · Walker Mazda</b><p>Start from the New Year relocation campaign draft. Nothing is saved until you submit.</p></div>{canEdit&&!draft&&data&&<button onClick={()=>existingMazda?onOpen(existingMazda.data):start(mazdaDraft(),null,"campaign-mazda-relocation-2027")}>{existingMazda?"Open shared plan":"Use draft"}</button>}</div>
  {!draft&&<><div className="sc-tools"><input aria-label="Search campaigns" placeholder="Search campaigns" value={q} onChange={e=>Q(e.target.value)}/><select aria-label="Rooftop" value={store} onChange={e=>S(e.target.value)}><option>All</option>{stores.map(s=><option key={s}>{s}</option>)}</select><button onClick={refresh}>Refresh</button></div>
  {!data?<p>Loading shared records…</p>:<><div className="sc-count">{rows.length} active or planned · {data.history.length} in history / verification</div>{rows.length?list(overview?rows.slice(0,5):rows):<p className="sc-empty">No campaigns match. Create one to start.</p>}<button className="sc-history" onClick={()=>H(!history)}>{history?"Hide":"Show"} historical, overdue and unverified records ({data.history.length})</button>{history&&list(data.history,true)}</>}</>}
  {draft&&<form className="sc-form" onSubmit={save}><div className="sc-form-head"><h3>{selected?"Edit shared plan":"New campaign draft"}</h3><button type="button" onClick={()=>{F(null);R(null);E("")}}>Cancel</button></div>
   <div className="sc-grid">{field("title","Campaign name",{required:true,maxLength:300})}<label>Type<select disabled={!!selected} value={draft.kind} onChange={e=>F({...draft,kind:e.target.value})}><option value="project">Campaign</option><option value="event">Event</option></select></label><label>Rooftop<select value={draft.dealership} onChange={e=>F({...draft,dealership:e.target.value})}>{[...new Set(["Walker Automotive Group",draft.dealership,...stores])].map(s=><option key={s}>{s}</option>)}</select></label>{field("owner","Owner",{required:true})}{field("date","Start",{type:"date",required:true})}{field("endDate","End",{type:"date",required:true})}{area("goal","1. Goal")}{area("audience","2. Audience")}{area("message","3. Main message")}{area("cta","Call to action")}</div>
   <fieldset><legend>4. Channels</legend><div className="sc-channels">{CHANNELS.map(c=><label key={c}><input type="checkbox" checked={draft.channels.includes(c)} onChange={e=>F({...draft,channels:e.target.checked?[...draft.channels,c]:draft.channels.filter((x:string)=>x!==c)})}/>{c}</label>)}</div></fieldset>
   <div className="sc-grid">{field("kpi","5. Primary result / KPI",{required:true})}{field("target","Target (optional)",{type:"number",min:0,step:1})}</div>
   <details><summary>Tracking links (optional)</summary><p>Each channel needs its own link. Use the approved public URL, not a private preview.</p><div className="sc-grid">{["destination","source","medium","content"].map(k=><label key={k}>{k==="content"?"Creative label":k}<input value={placement[k]} onChange={e=>P({...placement,[k]:e.target.value})}/></label>)}</div><button type="button" onClick={addPlacement}>Generate link</button>{draft.placements.map((p:any)=><div className="sc-link" key={p.id}><code>{p.url}</code><button type="button" onClick={()=>navigator.clipboard.writeText(p.url)}>Copy</button><button type="button" onClick={()=>F({...draft,placements:draft.placements.filter((x:any)=>x.id!==p.id)})}>Remove</button></div>)}</details>
   <details><summary>Results and lessons (optional)</summary><div className="sc-grid">{area("result","Actual measured result + source")}{area("learn","What worked / next change")}</div><p>GA4 integration is not verified. No data shown as zero without evidence.</p></details>
   <div className="sc-actions"><button className="sc-primary" disabled={readOnlyPreview||busy||!!fetchError}>{readOnlyPreview?"Save disabled in preview":busy?"Saving shared record…":"Save shared draft"}</button><small>No publication, emails or media spend.</small></div>
  </form>}
 </section>
}
