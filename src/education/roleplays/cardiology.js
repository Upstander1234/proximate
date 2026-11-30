// Patient-interview roleplays, converted word for word from the owner's own "Week 3 Cardiology Roleplay Script (for UCLA)"
// (src/education/roleplays/source_cardiology_roleplay.docx, used with permission). Each case is a scripted patient: the
// player picks questions, the patient answers. "key" marks the questions an EMS history (OPQRST, SAMPLE) should not
// skip; the roleplay scores how many of them you asked. Shared by the game's class sessions and the study tab.
export const CARDIOLOGY_ROLEPLAYS = [
 {
  "title": "Cardiology Case Scenario 1",
  "sections": [
   {
    "title": "Opening / Reason for Visit",
    "qa": [
     {
      "q": "What brought you in today?",
      "a": "I’ve been getting pressure in my chest when I walk quickly or go up stairs.",
      "key": false
     },
     {
      "q": "Did another doctor refer you to cardiology?",
      "a": "Yes. My primary care doctor referred me.",
      "key": false
     },
     {
      "q": "Do you know what they were concerned about?",
      "a": "They were worried because the chest pressure keeps happening when I exercise.",
      "key": false
     }
    ]
   },
   {
    "title": "Main Concern / Symptoms",
    "qa": [
     {
      "q": "When did your symptoms start?",
      "a": "About three weeks ago.",
      "key": true
     },
     {
      "q": "Where do you feel the problem?",
      "a": "In the middle of my chest.",
      "key": true
     },
     {
      "q": "Can you point to where?",
      "a": "Patient points to the center of the chest.",
      "key": true
     },
     {
      "q": "How would you describe the symptom?",
      "a": "It feels like pressure or tightness. It’s not really a sharp pain.",
      "key": true
     },
     {
      "q": "Does the pain spread anywhere?",
      "a": "Sometimes it spreads a little into my left shoulder and arm.",
      "key": true
     },
     {
      "q": "Are your symptoms constant, or do they come and go?",
      "a": "They come and go.",
      "key": true
     },
     {
      "q": "What were you doing when the symptoms started?",
      "a": "The first time, I was walking uphill.",
      "key": true
     },
     {
      "q": "Does it happen at rest, with activity, or both?",
      "a": "Mostly with activity.",
      "key": false
     },
     {
      "q": "How severe is it?",
      "a": "Usually around a 6 out of 10.",
      "key": true
     },
     {
      "q": "What makes it worse?",
      "a": "Walking quickly, climbing stairs, or exercising.",
      "key": true
     },
     {
      "q": "What makes it better?",
      "a": "Resting usually makes it go away.",
      "key": true
     },
     {
      "q": "Have the symptoms been getting better, worse, or staying the same?",
      "a": "They’ve been happening a little more often.",
      "key": true
     },
     {
      "q": "How often does this happen?",
      "a": "About three or four times a week.",
      "key": false
     },
     {
      "q": "How long does each episode last?",
      "a": "Usually five to ten minutes.",
      "key": true
     },
     {
      "q": "Have you had this problem before?",
      "a": "No, this is new.",
      "key": false
     },
     {
      "q": "Are you having the symptoms right now?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Relevant Associated Symptoms",
    "qa": []
   },
   {
    "title": "Chest / Heart",
    "qa": [
     {
      "q": "Any chest pain, pressure, or tightness?",
      "a": "Yes, mostly pressure and tightness.",
      "key": false
     },
     {
      "q": "Any racing, pounding, or skipping heartbeat?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any shortness of breath?",
      "a": "Yes, sometimes when the chest pressure happens.",
      "key": true
     },
     {
      "q": "Does the shortness of breath happen when walking, exercising, or lying flat?",
      "a": "Mostly when I’m walking or exercising.",
      "key": true
     }
    ]
   },
   {
    "title": "Circulation",
    "qa": [
     {
      "q": "Any swelling in your legs or ankles?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any dizziness or fainting?",
      "a": "I feel a little lightheaded sometimes, but I’ve never fainted.",
      "key": true
     },
     {
      "q": "Do you wake up at night short of breath?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "General",
    "qa": [
     {
      "q": "Any unusual tiredness?",
      "a": "Yes, I’ve been feeling more tired than usual.",
      "key": false
     },
     {
      "q": "Any sweating, nausea, or vomiting with the symptoms?",
      "a": "I sometimes sweat when the pressure happens, but no nausea or vomiting.",
      "key": true
     },
     {
      "q": "Any cough or coughing up blood?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Heart History & Risk Factors",
    "qa": [
     {
      "q": "Have you ever had heart problems, such as a heart attack or irregular heartbeat?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you ever been told that you have heart failure or heart valve disease?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had heart tests before?",
      "a": "Yes. I had an ECG at my doctor’s office last week.",
      "key": false
     },
     {
      "q": "Do you know what it showed?",
      "a": "They told me it looked normal.",
      "key": false
     },
     {
      "q": "Have you had any heart procedures or surgeries?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have high blood pressure?",
      "a": "Yes. I’ve had it for about ten years.",
      "key": false
     },
     {
      "q": "Do you have high cholesterol?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have diabetes?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you smoke, or did you smoke in the past?",
      "a": "I smoked for about twenty years, but I quit six years ago.",
      "key": false
     },
     {
      "q": "Does anyone in your family have heart disease?",
      "a": "Yes. My father had heart disease.",
      "key": false
     },
     {
      "q": "Has anyone in your family had a heart attack or sudden death at a young age?",
      "a": "My father had a heart attack when he was 52.",
      "key": true
     }
    ]
   },
   {
    "title": "Medications & Allergies",
    "qa": [
     {
      "q": "What medications do you take?",
      "a": "I take medication for my blood pressure and cholesterol.",
      "key": true
     },
     {
      "q": "Have you taken your medications today?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Do you have any medication allergies?",
      "a": "No known allergies.",
      "key": true
     },
     {
      "q": "Have you recently started any new medications?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you missed any doses of your heart medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Previous Cardiac Testing",
    "qa": [
     {
      "q": "Have you had an ECG before?",
      "a": "Yes, last week.",
      "key": false
     },
     {
      "q": "Have you had an echocardiogram or stress test?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you ever worn a heart monitor?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had a cardiac CT or cardiac MRI?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you know what the ECG showed?",
      "a": "They said it was normal.",
      "key": false
     },
     {
      "q": "Were you having symptoms when the ECG was performed?",
      "a": "No. I felt fine at the time.",
      "key": false
     }
    ]
   },
   {
    "title": "Additional Safety Questions",
    "qa": [
     {
      "q": "Have you ever received contrast during an imaging study?",
      "a": "Yes, several years ago.",
      "key": false
     },
     {
      "q": "Have you ever had a reaction to contrast?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have any kidney problems?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Preparation for Cardiac Testing",
    "qa": [
     {
      "q": "Have you eaten or had anything to drink today?",
      "a": "I had breakfast this morning.",
      "key": false
     },
     {
      "q": "Have you had coffee, tea, energy drinks, or other caffeine today?",
      "a": "No. My doctor told me to avoid caffeine today.",
      "key": false
     },
     {
      "q": "Were you given any special instructions?",
      "a": "Yes. They told me to wear comfortable clothes and shoes.",
      "key": false
     },
     {
      "q": "Were you told to stop any medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Patient Concerns",
    "qa": []
   }
  ],
  "name": "Aleksandar Petrovic",
  "age": 64,
  "dob": "February 11, 1962",
  "visit": "Cardiology evaluation"
 },
 {
  "title": "Cardiology Case Scenario 2",
  "sections": [
   {
    "title": "Opening / Reason for Visit",
    "qa": [
     {
      "q": "What brought you in today?",
      "a": "My heart has been racing on and off, and sometimes I feel like it skips a beat.",
      "key": false
     },
     {
      "q": "Did another doctor refer you to cardiology?",
      "a": "Yes. My primary care doctor referred me.",
      "key": false
     },
     {
      "q": "Do you know what they were concerned about?",
      "a": "They were concerned because the episodes have been happening more often.",
      "key": false
     }
    ]
   },
   {
    "title": "Main Concern / Symptoms",
    "qa": [
     {
      "q": "When did your symptoms start?",
      "a": "About two months ago.",
      "key": true
     },
     {
      "q": "Where do you feel the problem?",
      "a": "Mostly in my chest.",
      "key": true
     },
     {
      "q": "Can you point to where you feel it?",
      "a": "Patient points to the middle of the chest.",
      "key": true
     },
     {
      "q": "How would you describe the symptom?",
      "a": "It feels like my heart suddenly starts racing or fluttering.",
      "key": true
     },
     {
      "q": "Does the pain spread to your arm, neck, jaw, or back?",
      "a": "I don’t really have pain.",
      "key": true
     },
     {
      "q": "Are your symptoms constant, or do they come and go?",
      "a": "They come and go.",
      "key": true
     },
     {
      "q": "What were you doing when the symptoms started?",
      "a": "The first time, I was sitting at home watching television.",
      "key": true
     },
     {
      "q": "Does it happen at rest, with activity, or both?",
      "a": "Both. Sometimes it happens when I’m walking, but sometimes I’m just sitting.",
      "key": false
     },
     {
      "q": "On a scale from 0 to 10, how severe are the symptoms?",
      "a": "About a 4 out of 10. It’s uncomfortable more than painful.",
      "key": true
     },
     {
      "q": "What makes the symptoms better or worse?",
      "a": "I haven’t noticed anything that clearly makes them better or worse.",
      "key": true
     },
     {
      "q": "Have your symptoms been getting better, worse, or staying the same?",
      "a": "They’ve been happening more often.",
      "key": true
     },
     {
      "q": "How often does this happen?",
      "a": "About three or four times a week.",
      "key": false
     },
     {
      "q": "How long does each episode usually last?",
      "a": "Usually around five to fifteen minutes.",
      "key": true
     },
     {
      "q": "Have you had this problem before?",
      "a": "No, not before these past two months.",
      "key": false
     },
     {
      "q": "Are you having the symptoms right now?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Relevant Associated Symptoms",
    "qa": []
   },
   {
    "title": "Chest / Heart",
    "qa": [
     {
      "q": "Any chest pain, pressure, or tightness?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any racing, pounding, or skipping heartbeat?",
      "a": "Yes. Sometimes it feels fast, and sometimes it feels like it skips.",
      "key": false
     },
     {
      "q": "Any shortness of breath?",
      "a": "Yes, a little during some of the episodes.",
      "key": true
     },
     {
      "q": "Does the shortness of breath happen when walking, exercising, or lying flat?",
      "a": "It usually happens when my heart starts racing.",
      "key": true
     }
    ]
   },
   {
    "title": "Circulation",
    "qa": [
     {
      "q": "Any swelling in your legs or ankles?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any dizziness or fainting?",
      "a": "I sometimes feel lightheaded, but I’ve never fainted.",
      "key": true
     },
     {
      "q": "Do you ever wake up at night feeling short of breath?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "General",
    "qa": [
     {
      "q": "Any unusual tiredness?",
      "a": "Yes, I’ve felt a little more tired lately.",
      "key": false
     },
     {
      "q": "Any sweating, nausea, or vomiting with the symptoms?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Any cough or coughing up blood?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Heart History & Risk Factors",
    "qa": [
     {
      "q": "Have you ever had heart problems, such as a heart attack or irregular heartbeat?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you ever been told that you have heart failure or heart valve disease?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had heart tests before?",
      "a": "Yes. I had an ECG last week.",
      "key": false
     },
     {
      "q": "Do you know what the previous test showed?",
      "a": "My doctor said it looked normal.",
      "key": false
     },
     {
      "q": "Have you had any heart procedures or surgeries?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have high blood pressure?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have high cholesterol?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have diabetes?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you smoke, or did you smoke in the past?",
      "a": "No. I’ve never smoked.",
      "key": false
     },
     {
      "q": "Does anyone in your family have heart disease?",
      "a": "My older sister has an irregular heartbeat.",
      "key": false
     },
     {
      "q": "Has anyone in your family had a heart attack or sudden death at a young age?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Medications & Allergies",
    "qa": [
     {
      "q": "What medications do you take?",
      "a": "I take medication for my blood pressure.",
      "key": true
     },
     {
      "q": "Have you taken your medications today?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Do you have any medication allergies?",
      "a": "No known allergies.",
      "key": true
     },
     {
      "q": "Have you recently started any new medications?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you missed any doses of your heart medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Previous Cardiac Testing",
    "qa": [
     {
      "q": "Have you had an ECG before?",
      "a": "Yes, last week.",
      "key": false
     },
     {
      "q": "Have you had an echocardiogram or stress test?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you ever worn a heart monitor?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had a cardiac CT or cardiac MRI?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you know what the ECG showed?",
      "a": "They told me it was normal.",
      "key": false
     },
     {
      "q": "Were you having symptoms when the test was performed?",
      "a": "No. My heart felt normal at the time.",
      "key": false
     }
    ]
   },
   {
    "title": "Additional Safety Questions",
    "qa": [
     {
      "q": "Have you ever received contrast during an imaging study?",
      "a": "Yes, many years ago.",
      "key": false
     },
     {
      "q": "Have you ever had a reaction to contrast?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have any kidney problems?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Preparation for Cardiac Testing",
    "qa": [
     {
      "q": "Have you eaten or had anything to drink today?",
      "a": "Yes, I had breakfast.",
      "key": false
     },
     {
      "q": "Have you had coffee, tea, energy drinks, or other caffeine today?",
      "a": "I had one cup of tea this morning.",
      "key": false
     },
     {
      "q": "Were you given any special instructions?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Were you told to stop any medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Patient Concerns",
    "qa": []
   }
  ],
  "name": "Anika Deshmukh",
  "age": 72,
  "dob": "June 23, 1954",
  "visit": "Cardiology evaluation"
 },
 {
  "title": "Cardiology Case Scenario 3",
  "sections": [
   {
    "title": "Opening / Reason for Visit",
    "qa": [
     {
      "q": "What brought you in today?",
      "a": "I’ve been getting more short of breath lately, especially when I walk or go up stairs.",
      "key": false
     },
     {
      "q": "Did another doctor refer you to cardiology?",
      "a": "Yes. My primary care doctor referred me.",
      "key": false
     },
     {
      "q": "Do you know what they were concerned about?",
      "a": "They were concerned because I’ve also started having swelling in my ankles.",
      "key": false
     }
    ]
   },
   {
    "title": "Main Concern / Symptoms",
    "qa": [
     {
      "q": "When did your symptoms start?",
      "a": "About six weeks ago.",
      "key": true
     },
     {
      "q": "Where do you feel the problem?",
      "a": "It’s mostly that I feel like I can’t catch my breath.",
      "key": true
     },
     {
      "q": "How would you describe the symptom?",
      "a": "I get winded much more easily than I used to.",
      "key": true
     },
     {
      "q": "Are your symptoms constant, or do they come and go?",
      "a": "They mostly happen when I’m active.",
      "key": true
     },
     {
      "q": "What were you doing when the symptoms started?",
      "a": "I first noticed it while carrying groceries up the stairs.",
      "key": true
     },
     {
      "q": "Does it happen at rest, with activity, or both?",
      "a": "Mostly with activity, but sometimes I feel short of breath when I lie flat.",
      "key": false
     },
     {
      "q": "On a scale from 0 to 10, how severe are the symptoms?",
      "a": "About a 5 out of 10.",
      "key": true
     },
     {
      "q": "What makes the symptoms worse?",
      "a": "Walking, climbing stairs, and lying completely flat.",
      "key": true
     },
     {
      "q": "What makes the symptoms better?",
      "a": "Sitting down and resting helps.",
      "key": true
     },
     {
      "q": "Have your symptoms been getting better, worse, or staying the same?",
      "a": "They’ve been slowly getting worse.",
      "key": true
     },
     {
      "q": "How often does this happen?",
      "a": "Almost every day now.",
      "key": false
     },
     {
      "q": "How long does each episode last?",
      "a": "It usually improves after I rest for several minutes.",
      "key": true
     },
     {
      "q": "Have you had this problem before?",
      "a": "No, not like this.",
      "key": false
     },
     {
      "q": "Are you having the symptoms right now?",
      "a": "No, I’m okay while I’m sitting.",
      "key": true
     }
    ]
   },
   {
    "title": "Relevant Associated Symptoms",
    "qa": []
   },
   {
    "title": "Chest / Heart",
    "qa": [
     {
      "q": "Any chest pain, pressure, or tightness?",
      "a": "No chest pain.",
      "key": false
     },
     {
      "q": "Any racing, pounding, or skipping heartbeat?",
      "a": "Sometimes I feel my heart beating harder when I’m walking, but it doesn’t really race.",
      "key": false
     },
     {
      "q": "Any shortness of breath?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Does the shortness of breath happen when walking, exercising, or lying flat?",
      "a": "Mostly when I’m walking, but sometimes when I lie flat too.",
      "key": true
     }
    ]
   },
   {
    "title": "Circulation",
    "qa": [
     {
      "q": "Any swelling in your legs or ankles?",
      "a": "Yes. Both of my ankles have been swelling, especially at the end of the day.",
      "key": false
     },
     {
      "q": "Any dizziness or fainting?",
      "a": "I get a little dizzy sometimes when I stand up quickly, but I’ve never fainted.",
      "key": true
     },
     {
      "q": "Do you ever wake up at night feeling short of breath?",
      "a": "Yes. That has happened a few times.",
      "key": true
     }
    ]
   },
   {
    "title": "General",
    "qa": [
     {
      "q": "Any unusual tiredness?",
      "a": "Yes. I’ve been more tired than usual.",
      "key": false
     },
     {
      "q": "Any sweating, nausea, or vomiting with the symptoms?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Any cough or coughing up blood?",
      "a": "I’ve had a mild dry cough, but no blood.",
      "key": false
     }
    ]
   },
   {
    "title": "Heart History & Risk Factors",
    "qa": [
     {
      "q": "Have you ever had heart problems, such as a heart attack or irregular heartbeat?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you ever been told that you have heart failure or heart valve disease?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had heart tests before?",
      "a": "Yes. I had an ECG a few days ago.",
      "key": false
     },
     {
      "q": "Do you know what the previous test showed?",
      "a": "My doctor said it wasn’t completely normal, but they didn’t explain much.",
      "key": false
     },
     {
      "q": "Have you had any heart procedures or surgeries?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have high blood pressure?",
      "a": "Yes. I’ve had it for about fifteen years.",
      "key": false
     },
     {
      "q": "Do you have high cholesterol?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have diabetes?",
      "a": "Yes, type 2 diabetes.",
      "key": false
     },
     {
      "q": "Do you smoke, or did you smoke in the past?",
      "a": "I smoked when I was younger, but I quit about twenty years ago.",
      "key": false
     },
     {
      "q": "Does anyone in your family have heart disease?",
      "a": "My mother had heart problems when she was older.",
      "key": false
     },
     {
      "q": "Has anyone in your family had a heart attack or sudden death at a young age?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Medications & Allergies",
    "qa": [
     {
      "q": "What medications do you take?",
      "a": "I take medicine for my blood pressure, cholesterol, and diabetes.",
      "key": true
     },
     {
      "q": "Have you taken your medications today?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Do you have any medication allergies?",
      "a": "No known allergies.",
      "key": true
     },
     {
      "q": "Have you recently started any new medications?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you missed any doses of your heart medications?",
      "a": "Not usually.",
      "key": true
     }
    ]
   },
   {
    "title": "Previous Cardiac Testing",
    "qa": [
     {
      "q": "Have you had an ECG before?",
      "a": "Yes, a few days ago.",
      "key": false
     },
     {
      "q": "Have you had an echocardiogram or stress test?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you ever worn a heart monitor?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had a cardiac CT or cardiac MRI?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you know what the ECG showed?",
      "a": "My doctor only said that they wanted a cardiologist to look into my symptoms more.",
      "key": false
     },
     {
      "q": "Were you having symptoms when the test was performed?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Additional Safety Questions",
    "qa": [
     {
      "q": "Have you ever received contrast during an imaging study?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Have you ever had a reaction to contrast?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have any kidney problems?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Preparation for Cardiac Testing",
    "qa": [
     {
      "q": "Have you eaten or had anything to drink today?",
      "a": "Yes, I had breakfast.",
      "key": false
     },
     {
      "q": "Have you had coffee, tea, energy drinks, or other caffeine today?",
      "a": "I had a cup of coffee this morning.",
      "key": false
     },
     {
      "q": "Were you given any special instructions?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Were you told to stop any medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Patient Concerns",
    "qa": []
   }
  ],
  "name": "Leila Haddad",
  "age": 68,
  "dob": "September 14, 1958",
  "visit": "Cardiology evaluation"
 },
 {
  "title": "Cardiology Case Scenario 4",
  "sections": [
   {
    "title": "Opening / Reason for Visit",
    "qa": [
     {
      "q": "What brought you in today?",
      "a": "I’ve been having episodes where I suddenly feel dizzy, especially when I stand up or walk for a while.",
      "key": false
     },
     {
      "q": "Did another doctor refer you to cardiology?",
      "a": "Yes. My primary care doctor referred me.",
      "key": false
     },
     {
      "q": "Do you know what they were concerned about?",
      "a": "They were concerned because I almost fainted twice.",
      "key": false
     }
    ]
   },
   {
    "title": "Main Concern / Symptoms",
    "qa": [
     {
      "q": "When did your symptoms start?",
      "a": "About one month ago.",
      "key": true
     },
     {
      "q": "Where do you feel the problem?",
      "a": "It’s mostly a feeling of dizziness and weakness.",
      "key": true
     },
     {
      "q": "How would you describe the symptom?",
      "a": "I feel lightheaded, like I might pass out.",
      "key": true
     },
     {
      "q": "Are your symptoms constant, or do they come and go?",
      "a": "They come and go.",
      "key": true
     },
     {
      "q": "What were you doing when the symptoms started?",
      "a": "The first time, I stood up quickly after sitting for a long time.",
      "key": true
     },
     {
      "q": "Does it happen at rest, with activity, or both?",
      "a": "Mostly when I stand up or walk around.",
      "key": false
     },
     {
      "q": "On a scale from 0 to 10, how severe are the symptoms?",
      "a": "About a 6 out of 10 when it happens.",
      "key": true
     },
     {
      "q": "What makes the symptoms better or worse?",
      "a": "Standing makes it worse. Sitting or lying down usually helps.",
      "key": true
     },
     {
      "q": "Have your symptoms been getting better, worse, or staying the same?",
      "a": "They’ve been happening more often.",
      "key": true
     },
     {
      "q": "How often does this happen?",
      "a": "About four or five times a week.",
      "key": false
     },
     {
      "q": "How long does each episode usually last?",
      "a": "Usually less than a minute.",
      "key": true
     },
     {
      "q": "Have you had this problem before?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Are you having the symptoms right now?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Relevant Associated Symptoms",
    "qa": []
   },
   {
    "title": "Chest / Heart",
    "qa": [
     {
      "q": "Any chest pain, pressure, or tightness?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any racing, pounding, or skipping heartbeat?",
      "a": "Sometimes I feel my heart beating slowly or unusually hard.",
      "key": false
     },
     {
      "q": "Any shortness of breath?",
      "a": "Not usually.",
      "key": true
     }
    ]
   },
   {
    "title": "Circulation",
    "qa": [
     {
      "q": "Any swelling in your legs or ankles?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any dizziness or fainting?",
      "a": "Yes, dizziness. I haven’t completely fainted, but I almost did twice.",
      "key": true
     },
     {
      "q": "Do you ever wake up at night feeling short of breath?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "General",
    "qa": [
     {
      "q": "Any unusual tiredness?",
      "a": "Yes, I’ve been feeling more tired lately.",
      "key": false
     },
     {
      "q": "Any sweating, nausea, or vomiting with the symptoms?",
      "a": "Sometimes I feel a little nauseous when I get very dizzy.",
      "key": true
     },
     {
      "q": "Any cough or coughing up blood?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Heart History & Risk Factors",
    "qa": [
     {
      "q": "Have you ever had heart problems, such as a heart attack or irregular heartbeat?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you ever been told that you have heart failure or heart valve disease?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had heart tests before?",
      "a": "Yes. I had an ECG last week.",
      "key": false
     },
     {
      "q": "Do you know what the previous test showed?",
      "a": "My doctor said my heart rate was slower than expected.",
      "key": false
     },
     {
      "q": "Have you had any heart procedures or surgeries?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have high blood pressure?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have high cholesterol?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have diabetes?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you smoke, or did you smoke in the past?",
      "a": "I used to smoke, but I quit about ten years ago.",
      "key": false
     },
     {
      "q": "Does anyone in your family have heart disease?",
      "a": "My father had heart disease.",
      "key": false
     },
     {
      "q": "Has anyone in your family had a heart attack or sudden death at a young age?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Medications & Allergies",
    "qa": [
     {
      "q": "What medications do you take?",
      "a": "I take medication for my blood pressure.",
      "key": true
     },
     {
      "q": "Have you taken your medications today?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Do you have any medication allergies?",
      "a": "No known allergies.",
      "key": true
     },
     {
      "q": "Have you recently started any new medications?",
      "a": "My doctor increased my blood pressure medication about two months ago.",
      "key": true
     },
     {
      "q": "Have you missed any doses of your heart medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Previous Cardiac Testing",
    "qa": [
     {
      "q": "Have you had an ECG before?",
      "a": "Yes, last week.",
      "key": false
     },
     {
      "q": "Have you had an echocardiogram or stress test?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you ever worn a heart monitor?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had a cardiac CT or cardiac MRI?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you know what the ECG showed?",
      "a": "They said my heart rate was slower than normal.",
      "key": false
     },
     {
      "q": "Were you having symptoms when the test was performed?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Additional Safety Questions",
    "qa": [
     {
      "q": "Have you ever received contrast during an imaging study?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Have you ever had a reaction to contrast?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have any kidney problems?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Preparation for Cardiac Testing",
    "qa": [
     {
      "q": "Have you eaten or had anything to drink today?",
      "a": "Yes, I had breakfast.",
      "key": false
     },
     {
      "q": "Have you had coffee, tea, energy drinks, or other caffeine today?",
      "a": "I had one cup of coffee.",
      "key": false
     },
     {
      "q": "Were you given any special instructions?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Were you told to stop any medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Patient Concerns",
    "qa": []
   }
  ],
  "name": "Mateo Alvarez",
  "age": 57,
  "dob": "January 30, 1969",
  "visit": "Cardiology evaluation"
 },
 {
  "title": "Cardiology Case Scenario 5",
  "sections": [
   {
    "title": "Opening / Reason for Visit",
    "qa": [
     {
      "q": "What brought you in today?",
      "a": "I’ve been getting short of breath and tired much more easily than before.",
      "key": false
     },
     {
      "q": "Did another doctor refer you to cardiology?",
      "a": "Yes. My primary care doctor referred me.",
      "key": false
     },
     {
      "q": "Do you know what they were concerned about?",
      "a": "They heard a heart murmur during my physical exam and wanted me to get it checked.",
      "key": false
     }
    ]
   },
   {
    "title": "Main Concern / Symptoms",
    "qa": [
     {
      "q": "When did your symptoms start?",
      "a": "About two months ago.",
      "key": true
     },
     {
      "q": "Where do you feel the problem?",
      "a": "It’s mostly shortness of breath and tiredness.",
      "key": true
     },
     {
      "q": "How would you describe the symptom?",
      "a": "I feel like I get winded very easily, even with things that didn’t bother me before.",
      "key": true
     },
     {
      "q": "Are your symptoms constant, or do they come and go?",
      "a": "They mostly happen when I’m active.",
      "key": true
     },
     {
      "q": "What were you doing when the symptoms started?",
      "a": "I first noticed it while walking up a flight of stairs.",
      "key": true
     },
     {
      "q": "Does it happen at rest, with activity, or both?",
      "a": "Mostly with activity.",
      "key": false
     },
     {
      "q": "On a scale from 0 to 10, how severe are the symptoms?",
      "a": "About a 5 out of 10.",
      "key": true
     },
     {
      "q": "What makes the symptoms better or worse?",
      "a": "Walking quickly or climbing stairs makes it worse. Rest makes it better.",
      "key": true
     },
     {
      "q": "Have your symptoms been getting better, worse, or staying the same?",
      "a": "They’ve been slowly getting worse.",
      "key": true
     },
     {
      "q": "How often does this happen?",
      "a": "Almost every day now.",
      "key": false
     },
     {
      "q": "How long does each episode usually last?",
      "a": "It usually improves after I sit down for a few minutes.",
      "key": true
     },
     {
      "q": "Have you had this problem before?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Are you having the symptoms right now?",
      "a": "No, not while I’m sitting.",
      "key": true
     }
    ]
   },
   {
    "title": "Relevant Associated Symptoms",
    "qa": []
   },
   {
    "title": "Chest / Heart",
    "qa": [
     {
      "q": "Any chest pain, pressure, or tightness?",
      "a": "Sometimes I feel mild pressure in my chest when I walk quickly.",
      "key": false
     },
     {
      "q": "Any racing, pounding, or skipping heartbeat?",
      "a": "Sometimes I feel my heart beating harder, but not really racing.",
      "key": false
     },
     {
      "q": "Any shortness of breath?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Does the shortness of breath happen when walking, exercising, or lying flat?",
      "a": "Mostly when walking or exercising.",
      "key": true
     }
    ]
   },
   {
    "title": "Circulation",
    "qa": [
     {
      "q": "Any swelling in your legs or ankles?",
      "a": "A little swelling in my ankles at the end of the day.",
      "key": false
     },
     {
      "q": "Any dizziness or fainting?",
      "a": "I sometimes feel lightheaded when I’m walking fast, but I’ve never fainted.",
      "key": true
     },
     {
      "q": "Do you ever wake up at night feeling short of breath?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "General",
    "qa": [
     {
      "q": "Any unusual tiredness?",
      "a": "Yes, definitely.",
      "key": false
     },
     {
      "q": "Any sweating, nausea, or vomiting with the symptoms?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Any cough or coughing up blood?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Heart History & Risk Factors",
    "qa": [
     {
      "q": "Have you ever had heart problems, such as a heart attack or irregular heartbeat?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you ever been told that you have heart failure or heart valve disease?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had heart tests before?",
      "a": "I had an ECG at my doctor’s office.",
      "key": false
     },
     {
      "q": "Do you know what the previous test showed?",
      "a": "They said it wasn’t very concerning, but they still wanted more testing.",
      "key": false
     },
     {
      "q": "Have you had any heart procedures or surgeries?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have high blood pressure?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have high cholesterol?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have diabetes?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you smoke, or did you smoke in the past?",
      "a": "No, I’ve never smoked.",
      "key": false
     },
     {
      "q": "Does anyone in your family have heart disease?",
      "a": "My mother had a heart valve problem when she was older.",
      "key": false
     },
     {
      "q": "Has anyone in your family had a heart attack or sudden death at a young age?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Medications & Allergies",
    "qa": [
     {
      "q": "What medications do you take?",
      "a": "I take medication for my blood pressure and cholesterol.",
      "key": true
     },
     {
      "q": "Have you taken your medications today?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Do you have any medication allergies?",
      "a": "No known allergies.",
      "key": true
     },
     {
      "q": "Have you recently started any new medications?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you missed any doses of your heart medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Previous Cardiac Testing",
    "qa": [
     {
      "q": "Have you had an ECG before?",
      "a": "Yes, recently.",
      "key": false
     },
     {
      "q": "Have you had an echocardiogram or stress test?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you ever worn a heart monitor?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had a cardiac CT or cardiac MRI?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you know what the ECG showed?",
      "a": "My doctor said it did not explain my symptoms.",
      "key": false
     },
     {
      "q": "Were you having symptoms when the test was performed?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Additional Safety Questions",
    "qa": [
     {
      "q": "Have you ever received contrast during an imaging study?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Have you ever had a reaction to contrast?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have any kidney problems?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Preparation for Cardiac Testing",
    "qa": [
     {
      "q": "Have you eaten or had anything to drink today?",
      "a": "Yes, I had breakfast.",
      "key": false
     },
     {
      "q": "Have you had coffee, tea, energy drinks, or other caffeine today?",
      "a": "I had a cup of tea this morning.",
      "key": false
     },
     {
      "q": "Were you given any special instructions?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Were you told to stop any medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Patient Concerns",
    "qa": []
   }
  ],
  "name": "Priya Nair",
  "age": 61,
  "dob": "April 8, 1965",
  "visit": "Cardiology evaluation"
 },
 {
  "title": "Cardiology Case Scenario 6",
  "sections": [
   {
    "title": "Opening / Reason for Visit",
    "qa": [
     {
      "q": "What brought you in today?",
      "a": "I’ve been having chest discomfort and shortness of breath, especially when I walk quickly.",
      "key": false
     },
     {
      "q": "Did another doctor refer you to cardiology?",
      "a": "Yes. My primary care doctor referred me.",
      "key": false
     },
     {
      "q": "Do you know what they were concerned about?",
      "a": "They were concerned because my symptoms have been happening more often.",
      "key": false
     }
    ]
   },
   {
    "title": "Main Concern / Symptoms",
    "qa": [
     {
      "q": "When did your symptoms start?",
      "a": "About one month ago.",
      "key": true
     },
     {
      "q": "Where do you feel the problem?",
      "a": "Mostly in the center and left side of my chest.",
      "key": true
     },
     {
      "q": "Can you point to where you feel it?",
      "a": "Patient points to the left center of the chest.",
      "key": true
     },
     {
      "q": "How would you describe the symptom?",
      "a": "It feels like pressure or heaviness.",
      "key": true
     },
     {
      "q": "Does the pain spread to your arm, neck, jaw, or back?",
      "a": "Sometimes it spreads into my left arm.",
      "key": true
     },
     {
      "q": "Are your symptoms constant, or do they come and go?",
      "a": "They come and go.",
      "key": true
     },
     {
      "q": "What were you doing when the symptoms started?",
      "a": "The first time, I was walking quickly through a parking lot.",
      "key": true
     },
     {
      "q": "Does it happen at rest, with activity, or both?",
      "a": "Mostly with activity.",
      "key": false
     },
     {
      "q": "On a scale from 0 to 10, how severe are the symptoms?",
      "a": "Usually about a 5 out of 10.",
      "key": true
     },
     {
      "q": "What makes the symptoms better or worse?",
      "a": "Walking quickly or going uphill makes it worse. Rest usually helps.",
      "key": true
     },
     {
      "q": "Have your symptoms been getting better, worse, or staying the same?",
      "a": "They’ve been happening a little more often.",
      "key": true
     },
     {
      "q": "How often does this happen?",
      "a": "About three times a week.",
      "key": false
     },
     {
      "q": "How long does each episode usually last?",
      "a": "Usually around five minutes.",
      "key": true
     },
     {
      "q": "Have you had this problem before?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Are you having the symptoms right now?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Relevant Associated Symptoms",
    "qa": []
   },
   {
    "title": "Chest / Heart",
    "qa": [
     {
      "q": "Any chest pain, pressure, or tightness?",
      "a": "Yes, pressure.",
      "key": false
     },
     {
      "q": "Any racing, pounding, or skipping heartbeat?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any shortness of breath?",
      "a": "Yes, mostly when the chest pressure happens.",
      "key": true
     },
     {
      "q": "Does the shortness of breath happen when walking, exercising, or lying flat?",
      "a": "Mostly when walking or exercising.",
      "key": true
     }
    ]
   },
   {
    "title": "Circulation",
    "qa": [
     {
      "q": "Any swelling in your legs or ankles?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Any dizziness or fainting?",
      "a": "I feel a little lightheaded sometimes, but I’ve never fainted.",
      "key": true
     },
     {
      "q": "Do you ever wake up at night feeling short of breath?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "General",
    "qa": [
     {
      "q": "Any unusual tiredness?",
      "a": "Yes, a little.",
      "key": false
     },
     {
      "q": "Any sweating, nausea, or vomiting with the symptoms?",
      "a": "Sometimes I sweat, but I don’t feel nauseous.",
      "key": true
     },
     {
      "q": "Any cough or coughing up blood?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Heart History & Risk Factors",
    "qa": [
     {
      "q": "Have you ever had heart problems, such as a heart attack or irregular heartbeat?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you ever been told that you have heart failure or heart valve disease?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had heart tests before?",
      "a": "Yes. I had an ECG recently.",
      "key": false
     },
     {
      "q": "Do you know what the previous test showed?",
      "a": "My doctor said it looked normal while I was resting.",
      "key": false
     },
     {
      "q": "Have you had any heart procedures or surgeries?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have high blood pressure?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have high cholesterol?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Do you have diabetes?",
      "a": "Yes, type 2 diabetes.",
      "key": false
     },
     {
      "q": "Do you smoke, or did you smoke in the past?",
      "a": "I used to smoke, but I quit about eight years ago.",
      "key": false
     },
     {
      "q": "Does anyone in your family have heart disease?",
      "a": "Yes. My older brother has heart disease.",
      "key": false
     },
     {
      "q": "Has anyone in your family had a heart attack or sudden death at a young age?",
      "a": "My brother had a heart attack at 55.",
      "key": true
     }
    ]
   },
   {
    "title": "Medications & Allergies",
    "qa": [
     {
      "q": "What medications do you take?",
      "a": "I take medicine for my blood pressure, cholesterol, and diabetes.",
      "key": true
     },
     {
      "q": "Have you taken your medications today?",
      "a": "Yes.",
      "key": true
     },
     {
      "q": "Do you have any medication allergies?",
      "a": "No known allergies.",
      "key": true
     },
     {
      "q": "Have you recently started any new medications?",
      "a": "No.",
      "key": true
     },
     {
      "q": "Have you missed any doses of your heart medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Previous Cardiac Testing",
    "qa": [
     {
      "q": "Have you had an ECG before?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Have you had an echocardiogram or stress test?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you ever worn a heart monitor?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Have you had a cardiac CT or cardiac MRI?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you know what the ECG showed?",
      "a": "They said it did not show anything abnormal.",
      "key": false
     },
     {
      "q": "Were you having symptoms when the test was performed?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Additional Safety Questions",
    "qa": [
     {
      "q": "Have you ever received contrast during an imaging study?",
      "a": "Yes.",
      "key": false
     },
     {
      "q": "Have you ever had a reaction to contrast?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Do you have any kidney problems?",
      "a": "No.",
      "key": false
     }
    ]
   },
   {
    "title": "Preparation for Cardiac Testing",
    "qa": [
     {
      "q": "Have you eaten or had anything to drink today?",
      "a": "I had a light breakfast.",
      "key": false
     },
     {
      "q": "Have you had coffee, tea, energy drinks, or other caffeine today?",
      "a": "No.",
      "key": false
     },
     {
      "q": "Were you given any special instructions?",
      "a": "Yes. They told me not to have caffeine and to wear comfortable clothes.",
      "key": false
     },
     {
      "q": "Were you told to stop any medications?",
      "a": "No.",
      "key": true
     }
    ]
   },
   {
    "title": "Patient Concerns",
    "qa": []
   }
  ],
  "name": "Elena Markovic",
  "age": 66,
  "dob": "December 2, 1959",
  "visit": "Cardiology evaluation"
 }
];
