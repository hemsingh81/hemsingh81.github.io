LabFilm.kit("az-iac", `
# az-iac | 🧂 | The salt / nobody wrote down
@title 🧂 📖
- A pinch of salt, and a book that knows nothing about it. {hop 1}
@stall
p: My wife puts salt in my soup. Very good! Next day, I cook from the book. No salt. {table 🍲📖}
j: So who took it out?
r: Nobody. I've seen that at work, too. {sign Nobody took it out}
@scene office | Kiran, operations lead ; Manoj, platform lead
- Thursday, four in the afternoon. A partner is on the phone. {sign ☎️ You said it was fixed!}
Kiran: Their files don't come through. Again! {look kiran}
Manoj: But we repaired that. Nine days ago. I saw it work!
Kiran: Then who took the repair out?
- Manoj opens the list of today. There's only one name on it: his own pipeline. {dark}
@map b 📖 Code > c ☁️ Azure ; h ✋ By hand > c
- The repair went straight to Azure, by hand. {h>c repair} {hot h}
- Nobody told the code. {cool h} {shake b}
- Today the pipeline, an automatic builder, made Azure like the code again. {b>c build} {no h}
@place | 📖 The code | ☁️ Azure | +🔎 Night check
- When the two are different, we call it drift. {hot 1 2}
- So now a check compares them, every night. {cool 1 2} {show 3} {bubble 3 One is different!}
@decide The check finds a repair by hand | 🔎
- Now you. It's a good repair, and it works. What do you do in the morning?
A Leave it, it works = Yes, until the pipeline runs again. C is better: put it in the code.
B Forbid repairs by hand = Then a partner waits all night. C is better: put it in the code.
C* Put it in the code = Good choice! Now the book knows about the salt, and the repair stays.
@scene office | Kiran, operations lead ; Manoj, platform lead
- Two months later. An auditor asks: and if somebody does it by hand? {sign 🧐 And by hand?}
Kiran: That happened once this month. The night check saw it. {table 📋}
Manoj: And the next morning, it was in the code. {look manoj}
- The auditor closes the folder. {rule Repair it at night, | write it down in the morning.}
@lesson 🧂 | A repair by hand is half a repair. | A night check finds the rest. | Write it down
r: A repair by hand is only half a repair.
j: A check every night finds the other half.
p: The salt is in my book now. My wife has signed it! {hop thing}
- On the page, one lock is broken, and a plan wants to destroy 41 things.
`);
