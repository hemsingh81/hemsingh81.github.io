LabFilm.kit("sre-kql", `
# sre-kql | 🍞 | The dark house / and the new toaster
@title 🏠 🍞
- The whole house is dark. You can check every lamp. Or you ask one good question. {hop 1}
@scene home night | Kiran, SRE lead
- Two minutes before three. A huge ticket sale starts. Kiran's tea is getting cold. {table 💻🖥️🍵} {sign 🎫 The sale starts at 03:00}
- Six times the usual traffic. And one line goes straight up. {sign 📈 6 times the traffic}
Kiran: That's not right. {look kiran}
@map a 🌍 How bad? > +b 🏠 Where? > +c 🔌 Which part? > +d 🍞 What's new?
- KQL is a language for asking your logs. Start wide: how bad is it? {hot a} {sign Only 81% can pay}
- Where? The payment page waits for the fraud check. {show b} {a>b}
- Which part? The fraud check waits for its database. {show c} {b>c}
- And what's new? A version from 23:30. There's the toaster! {show d} {c>d} {shake d}
- From the whole house to one toaster. {num 11 | minutes from alarm to cause}
@decide You've found the toaster | 🍞
- Now you. You know what's new, but not why it hurts the database. Customers can't pay. What do you do?
A Find out why first = That's a question for Monday, and customers can't pay now. C is better: go back first.
B Restart everything = Then the same new version starts again. C is better: go back to the old one.
C* Go back to the old version = Good choice! First the light, then the questions. At 03:27, all is well.
@scene home night | Vikram, CTO
- In another house, the CTO is awake too. He scrolls, and scrolls. {table 📱} {sign 💬💬💬 25 minutes of messages}
Vikram: Can the shops take money? Yes or no? {look vikram}
- So many messages. And no answer. {dark}
@compare 👔 For Vikram | 🔎 For the engineer
- So now there are two pages. One just says yes or no. {left Can shops take money?} {left How much may still fail?}
- The other one asks the next question for you. {right Where? Which part?} {right What's new?}
- Go from wide to narrow. {rule Go from wide to narrow. | Stop when you can act.}
@lesson 🍞 | How bad? Where? What's new? | Stop when you can act. | Pull out the toaster!
r: How bad, where, which part, and what's new?
j: And I stop when I can act, not when I know everything.
p: I pulled it out. Now I have light, and nothing to eat! {hop thing}
- On the page, 33 questions wait for you, ready to copy.
`);
