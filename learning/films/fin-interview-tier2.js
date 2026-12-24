LabFilm.kit("fin-interview-tier2", `
# fin-interview-tier2 | 🐷 | One piggy bank, / two wishes
@title 👵 🐷 🧔
- Two people look at the same thing, at the same moment. Both are right. And still, it goes wrong. {hop 2}
@scene home | Radha, grandmother ; Sonu, grandson
Radha: There are 500 in our piggy bank. {table 🐷} {sign 🐷 500}
Sonu: I looked too. 500! I'll take 400 for a cricket bat.
Radha: But I've just promised 400 for my dance class! {look radha}
- They looked together. And now there are two promises, and one pig. {shake sonu}
@scene office | Seema, CFO ; Amit, backend developer
- At ApexWealth, the pig is a wallet. One customer, a phone and a tablet. {table 📱📲}
Amit: The phone asked: is there enough? Yes. The tablet asked too. Yes.
Seema: There were 500, and 800 went out. {sign Had 500, sent 800}
Seema: So whose money did we send? {dark}
@time 0 ms 📱 Phone looks | +6 ms 📲 Tablet looks | +Then 📤 Both send
- Look at the clock. The phone looks, and it sees 500. {hot 1}
- 6 milliseconds later, the tablet looks. Still 500, because nobody has taken anything yet. {show 2} {hot 2}
- Both checks were right. But both were already old. {show 3} {no 3}
@decide Two requests, one wallet | 👛
- Now you. How do you stop the second one?
A Check the money twice = Both can look twice, and still see 500. B is better: check and take together.
B* Check and take in one step = Good choice! The second one comes, finds 100, and hears a no.
C Make the servers faster = Then they meet less often, but they still meet. B is better: check and take together.
@place 1 | 🔒 One step | +✅ First | +✋ Second
- Now looking and taking are one step. Nobody can come between. {hop 1}
- The first one takes 400. {show 2} {bubble 2 100 left}
- The second one waits a moment, and then it hears: not enough. {show 3} {rule Check and take | in one single step.}
@scene home | Radha, grandmother ; Sonu, grandson
Radha: New rule. Who looks, holds the pig. {table 🐷}
Sonu: And the other one waits? {look sonu}
Radha: Yes. That's the price. But nobody promises money that's gone. {sign Look and take. Then you}
@lesson 🐷 | A look is soon old. | Check and take in one step. | One pig, one pair of hands
r: What you saw a moment ago can already be old.
j: So check and take in one step.
p: In my house, my wife holds the pig. I only hear the no! {hop thing}
- On the page, Prakash asks what happens at 5,000 transfers a second.
`);
