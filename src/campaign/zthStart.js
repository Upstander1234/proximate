// zthStart.js: the Zero-To-Hero identity a save carries, shared by the 2D game (App.jsx) and the
// 3D story (sim3d/menu/storySlot.js), so a story started in either game opens in the other.
import { KINDS } from "../fleet.js";
import { REFLECTION_PROMPTS, REFLECTION_PRIMARY_DELTA, REFLECTION_SECONDARY_DELTA, initializeCampaignNames } from "./core.js";
import { CAMPAIGN_NAME_SLOTS } from "./index.js";
import { newLife, PATHS } from "./life.js";

// Zero-To-Hero start: the campaign's character is fixed (a Layperson PATROL volunteer in Northwood) and the
// story opens with the life-path choice. Identity (gender presentation, pronouns, look) is reset so it is
// chosen on campaignCustomize, the campaign's own "who are you" screen.
export function zthStart(s){
  const patrol=KINDS.patrol;
  return {...s,gmode:"career",learningMode:"zth",level:"layperson",department:"Campus PD",
    myVeh:{transport:false,...patrol.vehicle,kind:"patrol",name:patrol.label},
    mode:"city",scopeOff:{},scopeOverride:{},phase:"lifePathPick",
    playerGender:"",playerPronouns:"",campaignAppearance:null};
}

// The opening's first choice (campaign/life.js PATHS), made before the character screen. All three start
// in the open week; community college volunteers with the town squad, the others start on foot.
export function chooseLifePath(s,path){
  const unit=path==="community"
    ?{department:"Volunteer Agency",myVeh:{...KINDS.volunteer.vehicle,kind:"volunteer",name:KINDS.volunteer.label}}
    :{department:"Volunteer Agency",myVeh:{key:"none",kind:"none",type:"none",normalSeats:1,totalSeats:1,transport:false,name:"On foot"}};
  return {...s,lifePath:path,...unit,mode:"suburban",phase:"campaignCustomize"};
}

// After the character screen: the four starting attributes are set by four questions about yourself,
// from 10 each, so going back and through again never stacks them.
export function beginReflection(s){
  return {...s,campaignNames:initializeCampaignNames(CAMPAIGN_NAME_SLOTS),
    fitness:10,confidence:10,knowledge:10,ambition:10,reflectionStep:REFLECTION_PROMPTS[0].id,phase:"campaignReflection"};
}

/** One answer (an option of the prompt at s.reflectionStep): the next question, or the result screen. */
export function answerReflection(s,opt){
  const next=REFLECTION_PROMPTS.findIndex(p=>p.id===s.reflectionStep)+1;
  const stats={...s,
    [opt.primary]:(s[opt.primary]??10)+REFLECTION_PRIMARY_DELTA,
    [opt.secondary]:(s[opt.secondary]??10)+REFLECTION_SECONDARY_DELTA};
  if(next>=REFLECTION_PROMPTS.length) return {...stats,reflectionStep:null,phase:"campaignStatsReveal"};
  return {...stats,reflectionStep:REFLECTION_PROMPTS[next].id};
}

// The end of character creation on a chosen path: the open week's first day, then difficulty.
// (Difficulty is chosen once, before the first day; setDifficulty locks it after.)
export function beginOpenWeek(s){
  return {...s,life:newLife(s.lifePath),money:(s.money||0)+PATHS[s.lifePath].startMoney,arrivalPromptSeen:true,ch1Done:1,phase:"lifeDifficulty"};
}
