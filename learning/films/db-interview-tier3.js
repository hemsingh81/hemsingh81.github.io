LabFilm.kit("db-interview-tier3", `
# db-interview-tier3 | 🎂 | A cake needs an hour, / even for the boss
@title 🎂 ⏰
- The guests come in ten minutes. The cake needs an hour. What do you tell them? {hop 1}
@scene control night | Nisha, ledger engineer ; Ashok, head of finance
- Three o'clock at night. The database takes no new payments. {alarm} {sign 03:00}
Ashok: When can people pay again?
Nisha: I'm still measuring.
Ashok: Ten minutes? Can I write ten minutes? {table 📱✍️}
- His thumb is over the button. And now, everything stops. {alarm off} {look ashok}
- It's only a question in an interview. What does Nisha say? {dark}
@map p 💳 New payment > n 🔢 Numbers > c 🧹 Cleaning > +r 📊 Old report
- First, what happened? Every change needs a number. {p>n number?}
- The numbers go round in a circle, and few are left. So it says stop. {no p}
- Cleaning makes numbers free. But an old report is still open, and blocks it. {show r} {cut n>c}
@bars Minutes until people can pay | He wants = 10 = 10 | +It needs = 90 = 60 to 90
- Ashok hopes for ten minutes. {hot 1}
- Close the report, and clean. That takes 60 to 90 minutes. {show 2}
@stall
p: My guests came early, so I took the cake out early. {table 🎂}
j: And? How was it?
p: It was a good soup. {table 🥣}
@decide Ashok wants to write ten minutes | ⏱️
- Now you. Ashok is waiting, with his thumb over the button. What do you say?
A Yes, ten minutes = Then in ten minutes, you have two problems: the payments, and the promise. C is better: 60 to 90.
B Restart it, that's quick = A restart makes no numbers free. C is better: 60 to 90, and what still works.
C* 60 to 90, and what works = Good choice! People can still see their payments. New ones may wait in a queue.
@scene control night | Nisha, ledger engineer ; Ashok, head of finance
Nisha: Not ten. 60 to 90 minutes. {sign 60 to 90 minutes}
Ashok: I don't like it. But I can send it. {table 📱}
- He sends it, and sits down next to her. {rule First find out what's true. | Then promise that.}
@lesson 🎂 | Find what blocks the way. | Say a time you believe. | Let the cake bake
r: First find what blocks the cleaning. Then measure.
j: And I say the real time, even if ten sounds nicer.
p: And next time, my guests get cake. With a fork! {hop thing}
- On the page, the next question wakes you up at night, too.
`);
