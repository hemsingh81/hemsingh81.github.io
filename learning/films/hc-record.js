LabFilm.kit("hc-record", `
# hc-record | 🐂 | No sign on the gate. / So there's no bull?
@title 🐂 🪧
- There's no sign on the gate. So a man walks into the field. And the bull looks up! {shake 1}
@stall
r: A hospital screen said: no known allergies. But the patient, Asha, knew one. {sign No known allergies}
j: Then somebody typed it wrong!
r: Nobody typed anything. The list was empty, and the screen made a friendly sentence. {sign The list was empty}
p: No guest complained about my samosas today. But did I ask? {table 🥟❓}
@map a 👩 Asha > b 📝 Old note > c 📋 List > d 🖥️ Screen
- Years ago, Asha told a clinic about red arms after a medicine. {a>b red arms} {hot b}
- It stayed in a note. It never came into the allergy list. {cut b>c} {no c}
- This time, Asha asked the pharmacist in time. They chose another medicine, and Asha is fine. {ok a} {sign Asha is fine}
@place 🙅 Asked: none | 🤷 Not asked | 🛏️ Could not ask
- An empty list has many reasons. Maybe somebody asked, and the answer was no. {hot 1} {ok 1}
- Maybe nobody asked. Or the patient wasn't awake. {hot 2} {hot 3}
- For 136,000 patients, nobody had confirmed the friendly sentence. {num 136,000 | patients: nobody confirmed it}
@decide 30,000 old notes | 📝
- Now you. Each note may contain an allergy, but the list doesn't. What do you do?
A* A person checks with each patient = Good choice! Then a nurse or a pharmacist writes it into the list.
B The computer fills the list = It can misread a note. A is better: ask the patient.
C Leave them, it's written there = But the list stays empty. A is better: ask the patient.
@compare 📅 Ask and store | 🧾 It costs
- Now the screen says: not reviewed, ask the patient. Or it shows the date of the answer. {left Not reviewed: ask} {left Asked, with a date}
- One question takes 30 seconds. For 76,000 patients, that's about 633 hours. {right 30 seconds each} {right 633 hours together}
- It's worth it. {rule An empty field is not a no. | Store who asked, and when.}
@lesson 🐂 | Empty doesn't mean no. | Store who asked, and when. | No sign? Ask the farmer!
r: An empty field only says: we don't know.
j: So store who asked, and when.
p: No sign on the gate? Ask the farmer. The bull won't tell you! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
