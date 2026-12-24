// Validation harness for OPEN_CONVERSATION_VALIDATION.md. Walks a synthetic student to one
// question ("not sure" to everything before it, unless `pre` says otherwise), sends one answer,
// and lists exactly what the engine took from that answer. It only reads the engine.
const R = new URL("../../public/engine/", import.meta.url).href;
const { createInterview } = await import(R+"interview.mjs");
const { needsSupport } = await import(R+"safety.mjs");

function snapshot(iv){const {profile:p,ruledOut:r}=iv.result();return {
  evidence:p.evidence, curious:p.statedAspirations.filter(a=>a.source==="own_choice").map(a=>a.clusterId),
  family:p.statedAspirations.filter(a=>a.source==="family_expectation").map(a=>a.clusterId),
  avoid:r.clusterIds, sci:r.science, cond:p.constraints.avoidConditions, life:p.lifestyle,
  strengths:p.observedStrengths.map(s=>s.strength), asp:p.aspirations, contra:p.contradictions}}
export function extract(qid, text, pre={}){
  const iv=createInterview({sessionId:"qa"});
  let guard=0;
  while(iv.current() && iv.current().id!==qid && guard++<30) iv.answer({text: pre[iv.current().id] ?? "not sure"});
  if(!iv.current()) return {reached:false};
  const before=snapshot(iv); before.planOpen=iv.result().summary.unclear.some(u=>/future plan is still open/.test(u)); const evBefore=new Set(before.evidence.map(e=>e.id));
  const res=iv.answer({text});
  if(res.type!=="accepted") return {reached:true, tokens:[res.type], quality:res.type};
  const after=snapshot(iv);
  const sign=(v)=>v>0?"+":"-";
  const t=[];
  for(const e of after.evidence.filter(e=>!evBefore.has(e.id))){
    // Evidence does not store its group, so it is found from the profile's trait tables.
    t.push(`${groupName(iv,e)}:${e.traitId}${e.contribution>0?"+":e.contribution<0?"-":"0"}${e.certainty==="tentative"?"?":""}`);
  }
  const add=(k,a,b)=>{for(const x of a) if(!b.includes(x)) t.push(`${k}:${x}`)};
  add("curious",after.curious,before.curious); add("family",after.family,before.family); add("avoid",after.avoid,before.avoid); add("cond",after.cond,before.cond);
  add("strength",after.strengths,before.strengths);
  for(const k of Object.keys(after.life)) if(after.life[k]!==before.life[k]) t.push(`life:${k}=${after.life[k]}`);
  if(after.sci && !before.sci) t.push("SCIENCE-REJECTED");
  if(after.contra.length>before.contra.length) t.push("contradiction:"+after.contra.at(-1).traitIds.join("+"));
  for(const a of after.asp) t.push(`asp:${a.type}${a.figureId?"/"+a.figureId:""}${a.field?"/field="+a.field:""}${a.clusterId?"/area="+a.clusterId:""}${a.careerId?"/career="+a.careerId:""}${a.qualities.length?"/q="+a.qualities.join(","):""}${a.similarWork?"/similar="+a.similarWork:""}/inf=${a.influence}`);
  const open=(x)=>x.result().summary.unclear.some(u=>/future plan is still open/.test(u));
  if(open(iv) && !before.planOpen) t.push("outlook:not_clear");
  const last=iv.answers().at(-1);
  return {reached:true, tokens:t, quality:last.quality, next:iv.current()?.id};
}
function groupName(iv,e){const p=iv.result().profile;
  for(const [g,obj] of [["interest",p.interests],["style",p.workStyle],["motivation",p.motivations]]) if(obj[e.traitId]?.evidenceIds.includes(e.id)) return g;
  if(p.subjects[e.traitId]?.evidenceIds.includes(e.id)) return e.questionId==="Q04"?"confidence":"liking";
  return "?";}
export { needsSupport };

const strip = (t) => t.replace(/\?$/, "");
/** Compares what the engine read with what the answer means: "correct", "partial" or "incorrect". */
export function judge(c) {
  const r = extract(c.q, c.text, c.pre);
  if (!r.reached) return { ...c, actual: [], verdict: "not run" };
  const a = [...new Set(r.tokens.map(strip))], e = c.expect.map(strip);
  const same = a.length === e.length && e.every((x) => a.includes(x));
  const hit = e.filter((x) => a.includes(x)).length, extra = a.filter((x) => !e.includes(x)).length;
  const qualityOk = !c.quality || c.quality === r.quality;
  const verdict = same && qualityOk ? "correct" : (hit > 0 && hit < e.length) || (hit === e.length && extra > 0) || same ? "partial" : "incorrect";
  return { ...c, actual: r.tokens, quality: r.quality, verdict };
}
