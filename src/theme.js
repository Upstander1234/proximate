// Neutrals are warm charcoal (a rig's cab at night), not blue-gray; the vitals
// hues after them follow real monitor conventions and stay as they are.
export const C={bg:"#0E100E",panel:"#151815",panelHi:"#1E221E",line:"#30352F",text:"#D6D4CA",
  dim:"#858880",faint:"#4A4E47",hr:"#46E39B",spo2:"#56C5E8",bp:"#E8EDEF",rr:"#B79BE8",
  amber:"#F2A33C",red:"#FF4D5A",blue:"#4D7CFF",violet:"#A78BFA"};
export const MONO="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
export const SANS="'Barlow', system-ui, sans-serif";
// Condensed caps for headings, buttons and labels (Barlow Condensed comes from highway signage).
export const LABEL="'Barlow Condensed', 'Arial Narrow', sans-serif";

// Preferred values for NEW UI and UI already being touched for another reason --
// not a mandate to rewrite existing inline styles. Values below match what's
// already predominant in App.jsx (grep-derived, not invented), collapsed onto a
// small named scale so new/touched code has a vocabulary to converge on.
export const SPACE={xs:4,sm:8,md:12,lg:16,xl:24,xxl:32};
export const RADIUS={sm:2,md:3,lg:4}; // nearly square: panels read as equipment, not app cards
export const FONT_SIZE={xs:10,sm:11.5,base:13,lg:15,xl:18,display:32};
