LabFilm.kit("dl-backlog", `
# dl-backlog | ✈️ | Every box is filled in. / Grandpa is a pilot now
@title 👴 ✈️
- A school form asks: what was Grandpa's job? The boy doesn't know. So he writes: pilot! {hop 2}
@scene office | Mary, VP product ; Lisa, doctor ; Nikhil, AI engineer
- AI reads a doctor's note, and fills in the form. In four seconds! {sign 📝 4 seconds}
Mary: Beautiful!
Lisa: Here it says: no known allergies. Where did I write that? {sign 📝 No known allergies}
- Nikhil searches in the note. There's nothing about it. {look nikhil}
Lisa: So the software made it up. And when I'm tired, I click on save. {look lisa}
- Nobody speaks. {dark}
@scene office | Swati, testing ; Divya, product owner
Swati: Our card says: all fields are filled. And all fields are filled! {sign ✅ All fields are filled}
Divya: Then we don't need better AI first. We need a better sentence. {look divya}
@stall
j: But an empty box looks so unfinished!
p: Grandpa sold tea, like me. Empty is better than pilot! {table 👴🫖}
@decide The note says nothing about it | 📝
- Now you. The doctor's note doesn't mention allergies. What should the form show?
A* Empty: not in the note = Good choice! The doctor sees it, and asks. That takes five seconds.
B No known allergies = The next doctor believes it. A is better: leave it empty, and say so.
C The most likely answer = A guess looks like a fact. A is better: leave it empty, and say so.
@map a 📝 Note > b 🤖 AI > c 🔎 Proof > d 🩺 Doctor
- Now each value needs its sentence from the note. No sentence, no value. {a>b text} {b>c sentence?} {hot c}
- And the doctor confirms it with a click. {c>d check} {ok d}
@bars Wrong values in 600 fields | Before = 9 = 9 | +Now = 3 = 3
- Before, nine were wrong. Two of them were invented allergies. {hot 1}
- Now it's three. And no invented allergy! {show 2} {cool 1} {sign 0 invented allergies}
- More boxes stay empty now. That's the price. {rule Write down what must work. | And write down what must never happen.}
@lesson ✈️ | Write down what must work. | And what must never happen. | An empty box is honest
r: Write down what must work, so that two people can check it.
j: And write down what must never happen.
p: Grandpa a pilot? He gets dizzy on a chair! {hop thing}
- On the page, Lisa looks at the allergies again. What does the form say now?
`);
