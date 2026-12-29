// zthStart.js: the Zero-To-Hero identity a save carries, shared by the 2D game (App.jsx) and the
// 3D story (sim3d/menu/storySlot.js), so a story started in either game opens in the other.
import { KINDS } from "../fleet.js";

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
