// history.js: what a typed question gets back. Moved unchanged out of App.jsx (roadmap Phase 1) so the
// 2D game and the 3D call take a history by the same rule: the facts are the scenario's own probe text,
// never a model's.
import { quickAnswer, planAnswer, selectSentences, splitSentences } from "../dialogue/questionIntents.js";

/**
 * Answer every history part of `text` against the scenario's probes. Mutates the call state `n` (what has
 * been asked and heard) and reports each reply through `apply(n, result)`. Returns false when nothing in
 * the text was a history question, which is left to the caller's small talk.
 * `onFacts({key, r})` is told of a single answered history (2D restates it in the patient's own words).
 */
export function answerHistory(n, v, text, { probes = {}, age = null, apply, onFacts } = {}) {
  // planAnswer splits a compound question; every part gets answered, in order.
  const plan=planAnswer(text,{sample:!!n.sampleAsked,opqrst:!!n.opqrstAsked});
  const paragraph=(key)=>{
    const pr=key==="opqrst"?(probes.opqrst||probes.history):probes.sample;
    if(pr) return pr(n,v);
    return key==="sample"
      ? {say:'"Allergies, none that I know of. Medications, nothing I take regularly. No real medical history. I last ate a few hours ago. Nothing unusual led up to this."',
         kind:"pt",find:"SAMPLE: NKDA, no regular meds, no significant hx, last oral intake hrs ago."}
      : {say:"No further history offered, nothing more to go on.",kind:"obs"};
  };
  // Name, age, consent and the like are answered from facts the game already holds.
  const history=plan.history.map(h=>({vocab:h.vocab,questions:[...h.parts]}));
  let answered=false;
  for(const intent of plan.quick){
    const needs=intent==="social"||intent==="aspirin"||intent==="prior";
    const quick=quickAnswer(intent,{name:n.patientName,age,
      history:intent==="nausea"?String(paragraph("opqrst").say||""):"",
      sample:needs?String(paragraph("sample").say||""):"",
      opqrst:needs?String(paragraph("opqrst").say||""):""});
    if(quick){
      answered=true;
      apply(n,{say:quick,kind:"pt",...(intent==="name"?{set:{idKnown:1},find:`Patient ID: ${n.patientName}`}:{})});
    } else if(intent==="nausea"){
      // Scripted in the history: answer from there.
      const h=history.find(x=>x.vocab==="opqrst");
      if(h) h.questions.push("any nausea"); else history.push({vocab:"opqrst",questions:["any nausea"]});
    }
  }
  for(const {vocab:key,questions} of history){
    const askedFlag=key==="opqrst"?"opqrstAsked":"sampleAsked";
    const heardKey=key==="opqrst"?"opqrstHeard":"sampleHeard";
    const full=paragraph(key);
    const {parts,quoted}=splitSentences(full.say);
    let idx=selectSentences(parts,questions.join(" "),key);
    const heard=new Set(n[heardKey]||[]);
    // No specific topic (or nothing in the paragraph matches it): a first ask
    // gets the whole paragraph; a repeat gets whatever has not been said yet.
    if(!idx.length) idx=n[askedFlag]?parts.map((_,i)=>i).filter(i=>!heard.has(i)):parts.map((_,i)=>i);
    let r;
    if(!idx.length||full.kind!=="pt"&&n[askedFlag]){
      r={say:"Patient repeats themselves, nothing new to add.",kind:"obs"};
      apply(n,r);
    } else {
      idx.forEach(i=>heard.add(i));
      const allHeard=parts.every((_,i)=>heard.has(i));
      const sayText=idx.map(i=>parts[i]).join(" ");
      r={...full,say:quoted?`"${sayText}"`:sayText};
      // The chart line/evidence summarize the whole history: recorded once
      // everything has actually been heard.
      if(!allHeard||n[`${askedFlag}Charted`]){ delete r.find; delete r.evid; }
      apply(n,{...r,set:{...(r.set||{}),[askedFlag]:1,[heardKey]:[...heard],...(allHeard?{[`${askedFlag}Charted`]:1}:{})}});
      // At most one local upgrade per question: skipped when two vocabularies were answered.
      if(r.say&&history.length===1) onFacts?.({key,r});
    }
  }
  return answered || history.length > 0;
}
