export const TERMINAL = new Set(["Completed","Published","Archived"]);
export const CHANNELS = ["Facebook","Instagram","Email","Website","Showroom TV","In-person","Paid media","Radio / print"];
export const clean = x => String(x ?? "").trim();
export const slug = x => clean(x).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
export function campaignRows(rows) {
  return (rows || []).filter(r=>r?.data && ["project","event"].includes(r.data.kind) && !r.data.privateMembers && !r.data.privateConversation && !r.data.demo);
}
export function editable(row) { return isActive(row) && !["Approved","Scheduled","Published"].includes(row.data.status); }
export function chicagoToday(){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const val=t=>parts.find(x=>x.type===t)?.value;return val("year")+"-"+val("month")+"-"+val("day");
}
export function isActive(r,today=chicagoToday()) {
 const v=r.data;
 if(v.archived||TERMINAL.has(v.status))return false;
 // Old or undated imported campaigns stay visible in history without altering their saved status.
 if((v.endDate||v.date)&& (v.endDate||v.date)<today)return false;
 if(!v.campaignPlan&&!v.endDate&&!v.date)return false;
 return v.kind==="project" || Boolean(v.campaignPlan)||["In Progress","Planned","Proposed","Approved","Scheduled","Review"].includes(v.status);
}
export function splitRows(rows) {
  const shared=campaignRows(rows);
  return {active:shared.filter(r=>isActive(r)),history:shared.filter(r=>!isActive(r)),reminders:campaignReminders(shared)};
}
export function newPlan() {
  return {title:"",kind:"project",dealership:"Walker Automotive Group",owner:"",date:"",endDate:"",goal:"",audience:"",message:"",cta:"",kpi:"",target:"",channels:[],placements:[],offerType:"none",offerDetails:"",offerStart:"",offerValidThrough:"",result:"",resultSource:"",learn:""};
}
export function mazdaDraft() {
  return {...newPlan(),title:"New Year. New Address. Same Hometown Faces.",dealership:"Walker Mazda",owner:"Trav",date:"2026-12-29",endDate:"2027-01-11",goal:"Drive customers to the new Mazda location",audience:"Local Mazda owners, shoppers and service customers",message:"Opening January 4, 2027 at 1515 Dorchester Drive, Alexandria. Same hometown faces.",cta:"Explore our new location",kpi:"Qualified appointments",channels:["Facebook","Email","Website","Showroom TV","In-person"]};
}
export function fromRow(row) {
  const r=row.data, p=r.campaignPlan||{};
  return {...newPlan(),title:r.title,kind:r.kind,dealership:r.dealership||"Walker Automotive Group",owner:r.owner||"",date:r.date||"",endDate:r.endDate||"",channels:Array.isArray(r.channels)?r.channels:[],...p};
}
export function makeUTM(url, fields) {
  let u;
  try {u=new URL(clean(url));}catch{throw Error("Enter the full approved destination URL");}
  if(u.protocol!=="https:"||u.username||u.password||u.hostname==="localhost"||u.hostname==="127.0.0.1"||u.searchParams.has("_vercel_share")||u.searchParams.get("preview")==="true") throw Error("Use a public HTTPS destination without credentials");
  for(const key of ["source","medium","campaign","content"]){const v=slug(fields[key]);if(!v)throw Error("Enter "+key);u.searchParams.set("utm_"+key,v);}
  return u.toString();
}
export function normalizePlan(d) {
  const p={...newPlan(),...d};
  for(const k of ["title","dealership","goal","audience","message","cta","kpi","owner","date","endDate","target","offerDetails","offerStart","offerValidThrough","result","resultSource","learn"])p[k]=clean(p[k]);
  if(!["project","event"].includes(p.kind))throw Error("Choose campaign or event");
  // Goal, audience, message, action and measure are optional. The manager brief marks any that are missing.
  if(!p.title||!p.owner||!p.date||!p.endDate)throw Error("Enter the campaign name, owner and dates");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!/^\d{4}-\d{2}-\d{2}$/.test(p.endDate)||p.endDate<p.date)throw Error("Choose a valid date range");
  if(!["none","promotion"].includes(p.offerType))throw Error("Choose whether this campaign has an offer");
  if(p.offerType==="promotion"){
    if(!p.offerDetails||!p.offerStart||!p.offerValidThrough)throw Error("Enter offer details, start and good-through date");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(p.offerStart)||!/^\d{4}-\d{2}-\d{2}$/.test(p.offerValidThrough)||p.offerValidThrough<p.offerStart)throw Error("Choose a valid offer date range");
  } else {p.offerDetails="";p.offerStart="";p.offerValidThrough="";}
  if(p.target!==""&&(!/^\d+$/.test(p.target)||!Number.isSafeInteger(Number(p.target))))throw Error("Target must be a whole nonnegative number");
  p.channels=[...new Set((p.channels||[]).filter(c=>CHANNELS.includes(c)))];
  if(!p.channels.length)throw Error("Choose at least one channel");
  p.trackingKey=slug(p.trackingKey||p.dealership+"_"+p.title);
  p.placements=(p.placements||[]).map(x=>{const id=clean(x.id);if(!id)throw Error("Missing placement ID");const source=slug(x.source),medium=slug(x.medium),content=slug(x.content),campaign=slug(x.campaign);if(campaign!==p.trackingKey)throw Error("Placement campaign label must match the campaign tracking key");return {id,source,medium,content,campaign,destination:clean(x.destination),url:makeUTM(x.destination,{source,medium,content,campaign})};});
  if(new Set(p.placements.map(x=>x.id)).size!==p.placements.length)throw Error("Duplicate placement ID");
  if(new Set(p.placements.map(x=>x.url)).size!==p.placements.length)throw Error("Give each placement its own creative label");
  return p;
}
export function toRecord(d,row,user,id,now=new Date().toISOString()) {
  if(!["owner","coordinator","executive"].includes(user.role))throw Error("This account cannot edit campaigns");
  const p=normalizePlan(d),old=row?.data||{};
  if(row&&(!editable(row)||old.privateMembers||old.privateConversation))throw Error("Open approved, scheduled, historical or private records in the existing review workflow");
  if(row&&old.kind!==p.kind)throw Error("Existing campaign type cannot change");
  const status=old.status||"Draft";
  // Keep legacy metadata, linked assets, notes, tasks, permissions and approvals intact.
  const {title,kind,dealership,owner,date,endDate,channels,...campaignPlan}=p;
  const record={...old,id:old.id||id,kind,title,dealership,owner,date,endDate,channels,campaignPlan,status,createdById:old.createdById||user.id,updated:now,history:[...(old.history||[]),{at:now,by:user.name,action:row?"Updated campaign plan":"Created campaign draft",status}]};
  if(!row){record.tasks=[
 {title:"Confirm goal, message and dates",status:"To Do",assignee:owner,due:date},
 {title:"Prepare channel assets and tracking links",status:"To Do",assignee:owner,due:date},
 {title:"Review and approve before launch",status:"To Do",assignee:"McKenzie",due:date},
 {title:"Launch approved campaign",status:"To Do",assignee:owner,due:date},
 {title:"Record actual results and lessons",status:"To Do",assignee:owner,due:endDate}
 ];record.comments=[];record.notes="";record.category="";record.recurrence="One-time";}
  return record;
}
export async function loadShared(request){const d=await request("state");if(!Array.isArray(d.records))throw Error("Shared campaign data unavailable");return splitRows(d.records);}
export async function saveShared(request,plan,row,user,id) {
 const record=toRecord(plan,row,user,id);
 const result=await request("record",{record,...(row?{version:row.version}:{})});
 if(!result.record||result.record.id!==record.id||!Number.isInteger(result.record.version))throw Error("Shared save unconfirmed. Refresh before retrying.");
 return result.record;
}

export async function ensureCampaignFolder(request,row){
 const r=row.data;
 if(r.kind!=="project")return;
 const id="campaign-folder-"+r.id;
 const state=await request("state");
 if(state.records.some(x=>x.id===id))return;
 const folder={id,kind:"folder",title:r.title,dealership:r.dealership,folder:"",campaign:r.id,status:"Active",createdById:r.createdById,updated:new Date().toISOString()};
 try {const result=await request("record",{record:folder});if(result.record?.id!==id)throw Error("Asset folder was not confirmed");}
 catch(e){const now=await request("state");if(!now.records.some(x=>x.id===id))throw e;}
}

const daysUntil=(date,today)=>Math.round((Date.parse(date+"T00:00:00Z")-Date.parse(today+"T00:00:00Z"))/86400000);
export function campaignReminders(rows,today=chicagoToday()){
 return campaignRows(rows).flatMap(row=>{
  const r=row.data,p=r.campaignPlan;
  if(!p||r.archived||["Archived"].includes(r.status))return [];
  const reminders=[];
  const closed=(r.endDate||r.date) && (r.endDate||r.date)<today;
  if(!closed&&!p.offerType)reminders.push({kind:"offer-missing",label:"Confirm whether this campaign has an offer",row});
  if(!closed&&p.offerType==="promotion"){
   if(!p.offerDetails||!p.offerStart||!p.offerValidThrough)reminders.push({kind:"offer-missing",label:"Add offer details and good-through date",row});
   else {const days=daysUntil(p.offerValidThrough,today);if(days<=7)reminders.push({kind:"offer-expiration",label:days<0?"Offer expired":days===0?"Offer expires today":"Offer expires in "+days+" day"+(days===1?"":"s"),row});}
  }
  if(closed&&!p.closeoutAt)reminders.push({kind:"closeout",label:"Record results and close out campaign",row});
  return reminders;
 });
}
export function managerBrief(p){
 return [
  "Campaign: "+(p.title||"Untitled"),
  "Location: "+(p.dealership||"Group-wide"),
  "Dates: "+(p.date||"Not set")+" through "+(p.endDate||"Not set"),
  "Owner: "+(p.owner||"Unassigned"),
  "Goal: "+(p.goal||"Not set"),
  "Message: "+(p.message||"Not set"),
  "Offer: "+(p.offerType==="promotion"?(p.offerDetails||"Details needed"):"No promotional offer"),
  ...(p.offerType==="promotion"?["Offer valid: "+(p.offerStart||"Start needed")+" through "+(p.offerValidThrough||"Expiration needed")]:[]),
  "Call to action: "+(p.cta||"Not set"),
  "Channels: "+((p.channels||[]).join(", ")||"Not set"),
  "Measure: "+(p.kpi||"Not set")+(p.target!==""&&p.target!=null?" | Target: "+p.target:""),
  ...(p.result?["Actual result: "+p.result,"Source: "+(p.resultSource||"Not recorded")]:[]),
  ...(p.learn?["Lessons / next steps: "+p.learn]:[]),
  p.offerType==="promotion"?"Please brief your sales team on the offer, expiration and customer action.":"Please brief your sales team on the campaign and customer action."
 ].join("\n");
}
export function closeoutRecord(row,details,actor,now=new Date().toISOString()){
 if(!["owner","coordinator","executive"].includes(actor.role)||!row?.data?.campaignPlan||row.data.privateMembers||row.data.privateConversation||row.data.archived)throw Error("This record cannot be closed out here");
 const r=row.data;if(!(r.endDate||r.date)||(r.endDate||r.date)>=chicagoToday())throw Error("Closeout is available after the campaign ends");
 const result=clean(details.result),resultSource=clean(details.resultSource),learn=clean(details.learn);
 if(!result||!resultSource)throw Error("Enter the actual result and its source");
 return {...r,campaignPlan:{...r.campaignPlan,result,resultSource,learn,closeoutAt:now},updated:now,history:[...(r.history||[]),{at:now,by:actor.name,action:"Recorded campaign closeout",status:r.status}]};
}
export async function saveCloseout(request,row,details,actor){
 const record=closeoutRecord(row,details,actor);const saved=await request("record",{record,version:row.version});
 if(!saved.record||saved.record.id!==record.id||!Number.isInteger(saved.record.version))throw Error("Closeout save unconfirmed");
 return saved.record;
}
