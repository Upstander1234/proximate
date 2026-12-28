// Credits shown to players (CreditsScreen.jsx): once, as the very first screen of
// a fresh session, and any time after from the title screen's Credits button.
//
// ONLY put an entry here once its license is verified and its required
// attribution is filled in. Do not add an audio or art entry from memory or from
// "I think this is free". Player-facing text uses no em dashes.
//
// Open-source software. Licenses read from each package's own package.json.
export const CREDITS = [
  {
    title: "Built with",
    entries: [
      { name: "React", license: "MIT" },
      { name: "Vite", license: "MIT" },
      { name: "Tailwind CSS", license: "MIT" },
      { name: "Firebase JS SDK", license: "Apache-2.0" },
      { name: "fflate", license: "MIT" },
    ],
  },
  {
    title: "On-device AI",
    entries: [
      { name: "WebLLM (MLC AI)", license: "Apache-2.0" },
      { name: "Transformers.js (Hugging Face)", license: "Apache-2.0" },
      { name: "kokoro-js", license: "Apache-2.0" },
      { name: "Qwen2.5-0.5B-Instruct (Alibaba Cloud)", license: "Apache-2.0" },
      { name: "Qwen3 (Alibaba Cloud)", license: "Apache-2.0" },
      { name: "Llama 3.2, Built with Llama (Meta)", license: "Llama 3.2 Community License" },
      { name: "Moonshine speech recognition (Useful Sensors)", license: "MIT" },
    ],
  },
  {
    title: "Heart and lung sounds",
    entries: [
      {
        name: "HLS-CMDS: Heart and Lung Sounds Dataset Recorded from a Clinical Manikin using Digital Stethoscope, by Yasaman Torabi, Shahram Shirani and James P. Reilly",
        source: "https://doi.org/10.17632/8972jxbpmp.3",
        license: "CC BY 4.0 (creativecommons.org/licenses/by/4.0)",
        changes: "Changes: recordings are re-timed to the patient's heart and breathing rate, and filtered or attenuated for muffled or reduced sounds",
      },
      {
        name: "HF_Lung_V1, by Hsu, Huang, Cheng and colleagues",
        source: "https://gitlab.com/techsupportHF/HF_Lung_V1",
        license: "CC BY 4.0 (creativecommons.org/licenses/by/4.0)",
        changes: "Changes: selected recordings converted to 4 kHz mono, trimmed, level-matched, and re-timed to the patient's breathing rate",
      },
      {
        name: "A dataset of lung sounds recorded from the chest wall using an electronic stethoscope, by Mohammad Fraiwan, Luay Fraiwan, Basheer Khassawneh and Ali Ibnian",
        source: "https://doi.org/10.17632/jwyy9np4gv.3",
        license: "CC BY 4.0 (creativecommons.org/licenses/by/4.0)",
        changes: "Changes: selected recordings converted to 4 kHz mono, trimmed, level-matched, and re-timed to the patient's breathing rate",
      },
      {
        name: "The CirCor DigiScope Phonocardiogram Dataset (version 1.0.3), by Oliveira, Renna, Costa, Nogueira, Oliveira, Elola, Ferreira, Jorge, Bahrami Rad, Reyna, Sameni, Clifford and Coimbra, PhysioNet",
        source: "https://doi.org/10.13026/tshs-mw03",
        license: "Open Data Commons Attribution License v1.0 (opendatacommons.org/licenses/by/1-0)",
        changes: "Changes: selected recordings converted to 4 kHz mono, trimmed, level-matched, and re-timed to the patient's heart rate",
      },
      {
        name: "Classification of Heart Sound Recordings: the PhysioNet / Computing in Cardiology Challenge 2016, by Liu, Springer, Clifford and colleagues",
        source: "https://doi.org/10.13026/C2G61N",
        license: "Open Data Commons Attribution License v1.0 (opendatacommons.org/licenses/by/1-0)",
        changes: "Changes: selected recordings converted to 4 kHz mono, trimmed, level-matched, and re-timed to the patient's heart rate",
      },
      {
        name: "ICBHI 2017 Respiratory Sound Database, compiled by Rocha, Filos, Mendes, Vogiatzis, Perantoni, Kaimakamis, Natsiavas, Oliveira, Jacome, Marques, Paiva, Serasa, Marques, Pereira and colleagues (An open access database for the evaluation of respiratory sound classification algorithms, Physiological Measurement 40 035001, 2019)",
        source: "https://bhichallenge.med.auth.gr/ICBHI_2017_Challenge",
        license: "Published by the ICBHI 2017 Challenge organizers as \"freely available for research\"; no CC/ODC license identifier is stated on the source page. Used here in good faith with full attribution; will be removed promptly on request from the database's owners.",
        changes: "Changes: selected recordings resampled to 4 kHz mono, trimmed, level-matched, and re-timed to the patient's breathing rate",
      },
      {
        name: "Not yet included: a pericardial friction rub. No open, freely redistributable recording of one could be found; this finding stays narrative only for now.",
      },
    ],
  },
  {
    title: "Music",
    entries: [
      {
        name: "Holizna (HoliznaCC0), albums Winter Lofi, Power Pop, Spring at last (LOFI TAPE) and Only In The Milky Way Part 1, from the Free Music Archive. Credited here as a courtesy; the tracks are CC0 and need no credit.",
        source: "https://freemusicarchive.org/music/holiznacc0/",
        license: "CC0 1.0 Universal (creativecommons.org/publicdomain/zero/1.0)",
        changes: "Changes: re-encoded to 128 kbps MP3",
      },
    ],
  },
  {
    title: "Character art",
    entries: [
      {
        name: "Illustrated character dolls and avatar maker, from VignetteHub (same author)",
        source: "src/avatar/",
        license: "Original procedural art, no AI",
        changes: "Changes: EMS work uniforms added",
      },
      {
        name: "Illustrated EMT character (sprite avatar): hairstyle and outfit variants, and the parts kit composed from them",
        source: "src/assets/avatar-src/medic*.jpg, split into layers in src/avatar/sprites/medic*/ and composed into public/avatars/kit/",
        license: "CC0, supplied by the project owner",
        changes: "Changes: split into recolourable material layers (tools/avatar/buildSpriteLayers.mjs); garbled name tag and patch lettering replaced with clean text",
      },
    ],
  },
  {
    title: "Location scenes",
    entries: [
      {
        name: "Zero-To-Hero location backgrounds (apartment, PATROL station)",
        source: "public/assets/backgrounds/life/",
        license: "AI-generated with Canva's image tool",
        changes: "Changes: exported at 1920x1080",
      },
      {
        name: "Zero-To-Hero location backgrounds (library, rec center, diner, park, arena, dispatch, ED, Crosswind, EMS Station 4, lecture hall, college, volunteer rescue) and the town map",
        source: "public/assets/backgrounds/life/",
        license: "Generated locally with FLUX.2 [klein] 4B (Apache-2.0 model); prompts written for this project",
        changes: "Changes: generated at 1344x768 and upscaled to 1920x1080; best of two candidates chosen",
      },
    ],
  },
  {
    title: "People",
    entries: [
      {
        name: "3D people: body, face shapes, skin, eyes, eyebrows, shoes and the patient's clothes, by the MakeHuman community",
        source: "https://static.makehumancommunity.org",
        license: "CC0 1.0 (public domain)",
        changes: "Changes: posed, rigged, reshaped and recolored; hair and most clothes built for this project",
      },
    ],
  },
  {
    title: "Furniture and props",
    entries: [
      {
        name: "Furniture and prop models from Poly Haven (polyhaven.com), by its artists. The story rooms use, among others: the painted wooden chair, bench, nightstand, shelves and stool, the round wooden tables, the vintage oil lamp, the potted plants and planter boxes, the metal office desk, the desk lamp, the cardboard box, the school chair, the plastic monobloc chair, the bar stool, the wheelchair, the first aid box, the sofa, the televisions, the cash register, the boombox, the armchair, the rocking chair, the wicker basket, the electric kettle, the steel frame shelves, the tool cart, the metal toolbox and the fire extinguisher., Poly Haven sofa, coffee table, chair and plants. Credited as a courtesy; they are CC0.",
        source: "https://polyhaven.com/models",
        license: "CC0 1.0 (public domain)",
        changes: "Changes: each model scaled to real dimensions and placed in a room",
      },
      {
        name: "Furniture Kit, by Kenney",
        source: "https://kenney.nl/assets/furniture-kit",
        license: "CC0 1.0 (public domain)",
        changes: "Changes: each model scaled to the room it stands in",
      },
      {
        name: "The small things on the overdose call, and two pieces of furniture, built for this project",
        source: "tools/blender/clue_props.py",
        license: "Original work, CC0 1.0 (public domain)",
        changes: "",
      },
      {
        name: "The tracked stair chair, built for this project",
        source: "tools/blender/stair_chair.py",
        license: "Original work, CC0 1.0 (public domain)",
        changes: "A real tracked evacuation chair was reference for shape and motion only",
      },
    ],
  },
  {
    title: "Equipment images",
    entries: [
      {
        name: "Syringe (NIH BioArt 506), by Ryan Kissinger, courtesy of NIAID",
        source: "https://commons.wikimedia.org/wiki/File:Syringe_(NIH_BioArt_506_-_636188).png",
        license: "Public domain",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Stethoscope-2, by Huji (this version by Sonarpulse)",
        source: "https://commons.wikimedia.org/wiki/File:Stethoscope-2.png",
        license: "Public domain",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Low Blood Sugar - Glucose Monitor, by formulatehealth",
        source: "https://commons.wikimedia.org/wiki/File:Low_Blood_Sugar_-_Glucose_Monitor_-_50191694906.jpg",
        license: "CC BY 2.0 (creativecommons.org/licenses/by/2.0)",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Sphygmomanometer and Cuff, by ML5",
        source: "https://commons.wikimedia.org/wiki/File:Sphygmomanometer%26Cuff.JPG",
        license: "Public domain",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "New Bag Valve Mask, by JonnyEMSJD",
        source: "https://commons.wikimedia.org/wiki/File:New_Bag_Valve_Mask.jpg",
        license: "Public domain",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Laryngoscope 2, by Erich gasboy",
        source: "https://commons.wikimedia.org/wiki/File:Laryngoscope_2.jpg",
        license: "Public domain",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Intravenous cannula 04, by Saltanat ebli",
        source: "https://commons.wikimedia.org/wiki/File:Intravenous_cannula_04.JPG",
        license: "CC0 1.0 (public domain dedication)",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Modern AED Automated external defibrillator, by VoLid27",
        source: "https://commons.wikimedia.org/wiki/File:Modern_AED_Automated_external_defibrillator.png",
        license: "CC0 1.0 (public domain dedication)",
        changes: "Changes: resized and converted to WebP",
      },
      {
        name: "Pulox Pulse Oximeter, by Stefan Bellini",
        source: "https://commons.wikimedia.org/wiki/File:Pulox_Pulse_Oximeter.JPG",
        license: "CC0 1.0 (public domain dedication)",
        changes: "Changes: resized and converted to WebP",
      },
    ],
  },
  // Sound and art credits go here once verified, e.g.
  // { title: "Sounds", entries: [{ name: "Title, by Author", source: "https://...", license: "CC BY 4.0", changes: "trimmed" }] },
];

// localStorage flag: set once the first-launch credits screen has been dismissed.
export const CREDITS_SEEN_KEY = "proximate_credits_seen";

// Assets that ship in public/ with no source or license recorded in this repo.
// This only means the repo has no record, not that anything is wrong with them.
// Not shown to players. Fill in a source and license for each (and add a credit
// above if the license requires one) before the game is distributed.
export const UNVERIFIED_ASSETS = [
  "public/assets/audio/menu_music.wav",
  "public/assets/audio/station_ambience.wav",
  "public/assets/audio/radio_chatter.wav",
  "public/assets/audio/truck_siren.wav",
  "public/assets/audio/dispatch_tone.wav",
  "public/assets/audio/fire_alarm.wav",
  "public/assets/audio/button_click.wav",
  "public/assets/audio/achievement.wav",
  "public/assets/audio/notification.wav",
  "public/assets/audio/heart_monitor_beep.wav",
  // The three below are different from the rest of this list: their origin was
  // actively asked about (the person who provided them, and whoever they got
  // them from) and nobody could identify a source to cite. Not a pending TODO —
  // leave unattributed rather than inventing a source or license for them.
  "public/assets/audio/auscultation/lung/USR_Normal_any_0.wav",
  "public/assets/audio/auscultation/lung/USR_Diminished_any_0.wav",
  "public/assets/audio/auscultation/lung/USR_Cough_any_0.wav",
];
