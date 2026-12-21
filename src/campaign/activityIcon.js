// Card icon for an activity: an explicit icon wins, otherwise the first keyword rule that matches the id or name.
const RULES = [
  [/date|dinner|romance|kiss|flirt|match|swipe|dating|encounter|couple/i, "💞"],
  [/sleep|nap|rest|bed/i, "🛏️"], [/cook|meal|eat|food|lunch|breakfast|recipe|diner|restaurant/i, "🍽️"],
  [/coffee|cafe|tea/i, "☕"], [/drink|bar\b|beer|party|club|pub/i, "🍻"],
  [/study|class|course|lecture|exam|library|tutor|read|learn|school|campus|enroll|register|credit/i, "📚"],
  [/gym|lift|workout|fitness|run|jog|swim|sport|yoga|train/i, "🏋️"],
  [/shop|buy|store|mall|market|thrift|grocery|order|purchase/i, "🛍️"],
  [/laundry|dress|clothes|outfit|wardrobe|haircut|salon/i, "👕"],
  [/renew|license|passport|permit|file|tax|claim|visa|citizen|vote|jury|court|fine|legal|lawyer|id\b|registration|record|notary/i, "📄"],
  [/job|work|shift|career|apply|interview|resume|boss|promotion|hire/i, "💼"],
  [/doctor|clinic|hospital|therapy|counsel|health|medical|dental|pharmacy|checkup|injury/i, "🩺"],
  [/call|phone|text|message|mail|chat|video/i, "📞"], [/friend|hang|crew|social|neighbor|family|visit|club/i, "👥"],
  [/bank|loan|money|budget|save|invest|pay|bill|rent|mortgage|finance|credit/i, "💵"],
  [/car|drive|bike|bus|ride|garage|park|fuel/i, "🚗"], [/home|move|apartment|dorm|house|clean|repair|furnish|decorate/i, "🏠"],
  [/walk|park|hike|outdoor|garden|camp|beach|trail/i, "🌳"], [/pray|church|temple|volunteer|donate|charity/i, "🤝"],
  [/game|tv|movie|stream|music|concert|show|hobby|art|paint|craft|photo/i, "🎮"],
  [/baby|child|kid|pregnan|fertility|parent|nursery/i, "🍼"], [/pet|dog|cat/i, "🐾"],
];
export function iconFor(activity, explicit) {
  if (explicit) return explicit;
  const text = `${activity?.id || ""} ${activity?.name || ""}`.replace(/([a-z])([A-Z])/g, "$1 $2");
  const hit = RULES.find(([re]) => re.test(text));
  return hit ? hit[1] : "✦";
}
