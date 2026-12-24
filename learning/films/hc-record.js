LabFilm.kit("hc-record", `
# hc-record | 🐂 | No sign on the gate. / So there's no bull?
@title 🐂 🚶
- There's no sign on the gate. So a man walks into the field. And the bull looks up! {shake 1}
@scene ward | Robert, pharmacist ; Asha, patient
- Asha waits for a small procedure. The screen looks good. {sign 🖥️ No known allergies}
Robert: Any questions before we start? {hop robert}
Asha: Will I get that medicine again? Last time, my arms were red for three days. {look asha}
Robert: Did anybody ask you about allergies today? {look robert}
Asha: No. Nobody. {look asha}
@scene office | Dr Sarah, medical information ; Rohan, junior developer
- They choose another medicine, and Asha is fine. But there's a question. {sign ✅ Asha is fine}
Dr Sarah: No known allergies. Who wrote that? {sign 🖥️ No known allergies}
Rohan: Nobody. The list is empty. {sign 📋 0 entries}
Rohan: And when a list is empty, our screen says something friendly. {look rohan}
@stall
r: Asha had told a nurse, years ago. It stayed in a note. {sign 📝 Red arms}
p: No guest complained about my samosas today. But did I ask? {table 🥟}
@bars Is the friendly sentence true? | Asked, answer: no = 246000 = 246,000 | +Not confirmed = 136000 = 136,000
- For 246,000 patients, the sentence is true. Somebody asked them. {hot 1}
- For 136,000, nobody knows. {show 2} {hot 2} {sign More than one in three}
@decide 30,000 old notes | 📝
- Now you. Each note may contain an allergy, but the list doesn't. What do you do?
A* A person checks with each patient = Good choice! Then a nurse or a pharmacist writes it into the list.
B The computer fills the list = It can misread a note. A is better: ask the patient.
C Leave them, it's written there = But the list stays empty. A is better: ask the patient.
@place ❓ Not asked | 📅 Asked: none | +📋 In the list
- Now the screen is honest. It says: nobody asked yet. Or it shows a date. {bubble 1 Please ask!} {ok 2}
- One question takes 30 seconds. After 12 weeks, 11,000 more patients have their allergy in the list. {show 3} {num 11,000 | the old screen said: none}
- Asha is one of them. {hot 3} {ok 3}
- So the screen never guesses again. {rule An empty field is not a no. | Store who asked, and when.}
@lesson 🐂 | Empty doesn't mean no. | Store who asked, and when. | No sign? Ask the farmer!
r: An empty field only says: we don't know.
j: So store who asked, and when.
p: No sign on the gate? Ask the farmer. The bull won't tell you! {hop thing}
- On the page, you meet five different kinds of empty.
`);
