export const LANGUAGES = [
  { id: "hinglish", label: "Hinglish", native: "Hinglish", speech: "hi-IN" },
  { id: "hindi", label: "Hindi", native: "हिंदी", speech: "hi-IN" },
  { id: "english", label: "English", native: "English", speech: "en-IN" },
  { id: "bhojpuri", label: "Bhojpuri", native: "भोजपुरी", speech: "hi-IN" },
  { id: "haryanvi", label: "Haryanvi", native: "हरियाणवी", speech: "hi-IN" },
  { id: "rajasthani", label: "Rajasthani", native: "राजस्थानी", speech: "hi-IN" },
];

export const GREETING = {
  hindi: "नमस्ते! मैं आपका हेल्थसाथी हूँ। बताइए, आज आपको या घर में किसी को क्या तकलीफ़ हो रही है?",
  english: "Namaste! I am your HealthSaathi. Tell me, what trouble are you or someone at home facing today?",
  default: "Namaste! Main aapka HealthSaathi hoon. Bataiye, aaj aapko ya ghar mein kisi ko kya takleef ho rahi hai?",
};
export const greetingFor = (l) => GREETING[l] || GREETING.default;

export const EMERGENCY_VOICE = {
  hindi: "यह इमरजेंसी हो सकती है। कृपया अभी इमरजेंसी मेडिकल मदद लें। भारत में 112 पर कॉल करें। AI जवाब का इंतज़ार न करें।",
  english: "This may be an emergency. Please get emergency medical help now. In India, call 112. Do not wait for an AI response.",
  default: "Yeh emergency ho sakti hai. Kripya abhi emergency medical help lein. India mein 112 par call karein. AI response ka intezar na karein.",
};
export const emergencyVoice = (l) => EMERGENCY_VOICE[l] || EMERGENCY_VOICE.default;

// Client-side mirror of the backend red-flag rules so emergencies interrupt instantly, even offline.
const RED_FLAGS = [
  /chest\s*(pain|pressure)|(seene|sine|chaati|chhati|chati)\s*(me|mein|main)?\s*(dard|dabav|dabaav|bharipan)|सीने\s*में\s*दर्द|छाती\s*में\s*दर्द/i,
  /can'?t\s*breathe|difficulty\s*breathing|not\s*breathing|saa?ns\s*(nahi|nahin|nhi)|saa?ns\s*lene\s*(me|mein|main)\s*(bahut\s*)?(dikkat|takleef)|सांस\s*(नहीं|लेने\s*में)/i,
  /unconscious|not\s*responding|passed\s*out|behosh|बेहोश/i,
  /stroke|face\s*droop|slurred|paraly|lakwa|muh\s*(tedha|terha)|लकवा/i,
  /(heavy|severe|uncontrolled)\s*bleeding|bahut\s*khoon|khoon\s*(nahi|nahin)\s*ruk|खून\s*नहीं\s*रुक/i,
  /seizure|convulsion|\bfits?\b|mirgi|daura\s*(pad|aa)|दौरा|मिर्गी/i,
  /anaphyla|severe\s*allerg|throat\s*swell|gala\s*(sooj|band)|गला\s*सूज/i,
  /suicid|kill\s*myself|khudkushi|आत्महत्या/i,
];
export const hasRedFlag = (t) => RED_FLAGS.some((r) => r.test(t || ""));

export const TRIAGE = {
  emergency: { label: "RED · Emergency", color: "#FF4D5D", hint: "Get emergency care now. Call 112." },
  urgent: { label: "ORANGE · Urgent", color: "#FF9F43", hint: "See a doctor today, within a few hours." },
  routine: { label: "GREEN · Routine care", color: "#36C98F", hint: "Book a non-emergency doctor visit." },
  guidance: { label: "BLUE · General guidance", color: "#38B6FF", hint: "Self-care with safety-net advice." },
  pending: { label: "Assessing", color: "#35D6E8", hint: "A few more questions." },
};

export const FIRST_AID = [
  { id: "heart", title: "Heart attack signs", hi: "Dil ka daura", steps: ["Call 112 / 108 immediately.", "Mareez ko baitha dein, aaram karayein, tight kapde dheele karein.", "Agar mareez behosh ho aur saans na le rahi ho — CPR shuru karein: chaati ke beech mein zor se aur tez dabayein (100–120 baar/minute).", "Khud gaadi chala kar hospital na jaayein."] },
  { id: "bleeding", title: "Severe bleeding", hi: "Zyada khoon behna", steps: ["Call 112.", "Saaf kapde se ghaav par seedha zor se dabaav dein — chhodein nahi.", "Ghaav wale hisse ko dil se upar rakhein.", "Kapda bheeg jaaye to upar se doosra kapda rakhein, pehla na hatayein."] },
  { id: "choking", title: "Choking", hi: "Gale mein kuch atakna", steps: ["Agar vyakti khaans sakta hai to khaansne dein.", "Na bol paaye / saans na le paaye: peeth par kandhon ke beech 5 zor ke thappad.", "Phir 5 baar pet par upar ki taraf jhatka (Heimlich).", "Behosh ho jaaye to 112 call karein aur CPR shuru karein."] },
  { id: "burns", title: "Burns", hi: "Jalna", steps: ["Jale hisse ko 20 minute tak saaf, thande (barf nahi) behte paani mein rakhein.", "Angoothi, ghadi hata dein. Chipke kapde na kheenchein.", "Toothpaste, ghee ya tel na lagayein.", "Saaf kapde ya cling film se dheele dhakein. Bada jalna ho to 108."] },
  { id: "snake", title: "Snake bite", hi: "Saanp ka kaatna", steps: ["Turant 108 / 112 call karein — sarkari hospital mein anti-venom muft milta hai.", "Mareez ko shaant aur sthir rakhein, kaate hisse ko hilne na dein.", "Kaat kar ya choos kar zehar nikalne ki koshish na karein, tight patti na baandhein.", "Jhaad-phoonk mein samay na gawayein."] },
  { id: "heat", title: "Heat stroke", hi: "Loo lagna", steps: ["Chhaon ya thandi jagah le jaayein.", "Kapde dheele karein, thande geele kapde se sharir ponchhein, hawa karein.", "Hosh mein ho to thoda-thoda paani / ORS dein.", "Behoshi, uljhan ya bahut tez bukhar ho to 108 call karein."] },
  { id: "seizure", title: "Seizure (fits)", hi: "Mirgi / daura", steps: ["Aas-paas ki nukeeli cheezein hata dein, sir ke neeche kuch naram rakhein.", "Pakad kar na rokein, muh mein kuch na daalein (chammach/joota nahi).", "Daura rukne ke baad karwat dila kar litayein.", "5 minute se zyada chale ya baar-baar ho to 112."] },
  { id: "dehydration", title: "Dehydration / loose motions", hi: "Dast aur paani ki kami", steps: ["ORS packet ko 1 litre saaf paani mein ghol kar thoda-thoda pilayein.", "Bacchon ko doodh/khana jaari rakhein; zinc ke liye doctor se poochein.", "Khoon wala dast, peshab band hona, bahut susti ho to turant doctor ke paas."] },
];
