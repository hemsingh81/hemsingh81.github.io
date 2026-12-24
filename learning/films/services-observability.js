LabFilm.kit("services-observability", `
# services-observability | 🐜 | One ant / with a tall hat
@title 🐜 🎩
- The app says one sentence. In the whole company, nobody can explain it. {shake 1}
@scene home | Geeta, customer
- Saturday evening. Geeta is hungry, and she has chosen everything. {table 🍽️📱}
Geeta: Something went wrong? What went wrong? {sign ⚠️ Something went wrong}
Geeta: Fine. Then it's pizza. {look geeta}
@scene office | Ritu, new SRE ; Amit, Ordering team
- On Monday, Ritu starts her new job. She has one question.
Ritu: Order 7781. Can you show me every step it made? {sign 🧾 ORD-7781}
Amit: Twelve services, and all twelve have errors. {num 12 | services with errors}
Ritu: And which errors belong to Geeta? {look ritu}
- It gets very quiet. {dark}
@stall
j: Then let's write down more!
p: More ants? I can't follow one ant now. I'd give her a hat. {table 🐜🎩}
@map a 🚪 Front door > b 🛒 Ordering > c 💳 Payments > d 👤 Accounts
- The hat is a number, the trace ID. Each request gets one at the door. {hot a} {sign 🎩 One trace ID}
- Every service writes it down, and passes it on. {a>b 🎩} {b>c 🎩} {c>d 🎩}
@decide Saturday again, and many errors | 🔎
- Now you. You see the whole trip, and many services show errors. Where do you look first?
A At the loudest service = It may only suffer from another one. C is better: the first step that failed.
B Ask every team = Each one will say: not us. C is better: the first step that failed.
C* The first step that failed = Good choice! The other errors often only follow from it.
@bars Minutes to the repair | Before = 44 = 44 minutes | +Now = 12 = 12 minutes
- The first time, it took 44 minutes. And nobody ever knew why. {hot 1}
- Now it's 12, and they know the reason. {show 2} {hot 2}
@scene office | Ritu, SRE ; Amit, Ordering team
Amit: One number, and I see everything! Let's keep it all, for ever! {sign 🎩 Every step}
Ritu: Then you explain the bill to Meera. {look ritu}
Amit: So, the failures. And a few of the others. {rule One number, | from the door to the end.}
@lesson 🐜 | One number for the whole trip. | Find the first failure. | Don't lose the hat
r: One number for the whole trip. Then look for the first failure.
p: I found my ant. She's in the sugar, with her hat! {hop thing}
- In a queue, the hat gets lost. On the page, you find out where.
`);
