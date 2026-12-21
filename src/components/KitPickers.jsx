// Kit-screen uniform pockets, provider impression list, and the diagnosis input.
import { useState } from "react";
import { C, MONO } from "../theme.js";
import { PI, POCKETS } from "../gear.js";
import { pocketAllowed, impressionCodes } from "../kitRules.js";

export function PocketPicker({ pockets, L, onToggle }) {
  return (<>
    <div style={{fontFamily:MONO,fontSize:10,letterSpacing:".18em",color:C.dim,marginBottom:8}}>ON YOUR UNIFORM (FREE)</div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {Object.entries(POCKETS).map(([k,p])=>{const lock=!pocketAllowed(p,L),on=pockets.includes(k);
        return (<button key={k} disabled={lock} aria-pressed={on} onClick={()=>onToggle(k)}
          className="text-left px-3 py-2 rounded" style={{background:on?"#16241C":C.panelHi,
            border:`${on?2:1}px solid ${on?C.hr:C.line}`,color:lock?C.faint:C.text,opacity:lock?.35:1}}>
          <div style={{fontSize:12.5,fontWeight:500}}>
            <span aria-hidden="true" style={{color:on?C.hr:C.dim,marginRight:6,fontSize:15}}>{on?"☑":"☐"}</span>{p.name}</div>
          <div style={{fontSize:10,color:C.dim,marginTop:2}}>{p.note}</div></button>);})}
    </div></>);
}

export function ImpressionPicker({ disabled, onPick }) {
  const [filter,setFilter]=useState("");
  return (<>
    <input value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter impressions"
      placeholder="Filter" className="w-full px-3 py-2 rounded mb-2"
      style={{background:C.panelHi,border:`1px solid ${C.line}`,color:C.text,fontSize:13}}/>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      {impressionCodes(filter).map(k=>(<button key={k} disabled={disabled} onClick={()=>onPick(k)} className="text-left px-3 py-2 rounded"
        style={{background:"#2A1418",border:`1px solid ${C.red}`,color:C.red,fontSize:13,opacity:disabled?.4:1}}>
        <div className="flex justify-between"><span>▲ {PI[k].n}</span>
          {PI[k].base?<span style={{fontFamily:MONO,fontSize:9,color:C.faint}}>BASE</span>:null}</div></button>))}
    </div></>);
}

// Free text only: no suggestion list, the player supplies the answer.
export function DiagnosisInput({ value, onChange, onSubmit }) {
  return (<div className="flex gap-2 mt-5">
    <input value={value} onChange={e=>onChange(e.target.value)} autoComplete="off" aria-label="Your diagnosis"
      onKeyDown={e=>{if(e.key==="Enter") onSubmit();}}
      placeholder="Your diagnosis" className="px-3 py-2 rounded flex-1"
      style={{background:C.panelHi,border:`1px solid ${C.line}`,color:C.text,fontSize:13}}/>
    <button onClick={()=>onSubmit()} className="px-4 py-2 rounded"
      style={{background:"#0F2A1E",border:`1px solid ${C.hr}`,color:C.hr,fontSize:13}}>Guess</button>
  </div>);
}
