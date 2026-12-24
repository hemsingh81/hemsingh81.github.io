LabFilm.kit("az-interview-tier3", `
# az-interview-tier3 | 🎁 | A present for a boy. / And how old is he?
@title 🎁 👦
- Somebody needs a present for a boy. Quickly! What do you take? {hop 1}
@scene office | Sandeep, CIO ; Rohan, candidate
Sandeep: Our new customer in Germany needs a second region. {sign 📍📍 A second region!}
Sandeep: Which one do you take? {table 🗺️}
- Rohan knows three good names. And he says none of them. {look rohan}
Rohan: What did the customer forget to tell us?
Sandeep: Nothing. I think.
@stall
p: Yesterday, a man needed a present for a boy. I sold him a toy car. {table 🎁🚗}
j: How nice! Was the boy happy?
p: The boy is 42. {sign 🎂 42}
@scene office | Sandeep, CIO ; Rohan, candidate
- Sandeep calls the customer. It takes two minutes. {table 📞}
- He listens. He doesn't write anything down. {dark}
Sandeep: The data must stay in the EU. They thought that we knew. {dark off} {sign 🇪🇺 Only in the EU}
@place 🎡 UK West | 🌊 North Europe | 🏭 Germany West
- Now look at the three names again. {hot 1 2 3}
- One of them isn't in the EU. A minute ago, it was a good answer. {no 1}
- Two are left. Only now you compare them. {ok 2 3}
- First cross out. Then choose. {rule First cross out, | then choose.}
@decide The portal must never stop | 📞
- Now you. The next customer says: our portal must never stop. What do you do first?
A* Ask: how long is okay? = Good choice! An hour, or a minute? Each answer is another design, and another price.
B Build two of everything = Perhaps an hour is fine for them, and they pay for too much. A is better: ask first.
C Say: it depends = That's true, and it helps nobody. A is better: ask how long it may be down.
@scene office | Sandeep, CIO ; Rohan, candidate
Sandeep: So you always ask what's missing?
Rohan: Always.
Sandeep: Then I forgot something, too. The budget. {table 🧾} {hop sandeep}
@lesson 🎁 | Ask what's missing. | Cross out, then choose. | How old is the boy?
r: People forget the most important thing, because they know it so well.
j: So I ask before I draw.
p: And I ask how old the boy is! {hop thing}
- On the page, the customer in Germany wants the keys, too.
`);
