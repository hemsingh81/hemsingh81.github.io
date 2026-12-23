LabFilm.kit("dp-gateway-bff", `
# dp-gateway-bff | ✉️ | The doorman / opens all the letters
@title 💂 ✉️ ✉️
- He should only bring the letters upstairs. But now he opens them, and answers them too. {hop 1}
@stall
r: Behind an online shop, there are many small programs. {sign Many small programs}
r: So we put one door in front. It's called a gateway. {sign 🚪 One door: the gateway}
j: Great! Then we put the discount rules there too. Everybody passes it!
p: Our doorman began like that. First the letters. Then he decided who may marry. {table 💂✉️}
@map a 📱 App > b 🚪 Gateway > c 🛒 Orders ; b > d 🏷️ Prices
- The app knows only one address. {a>b order?}
- The gateway reads the label outside, and sends it to the right program. {b>c order?} {hot b}
- The programs behind can move house. The app doesn't notice. {cool b} {shake d} {ok a}
@place 🪪 Who are you? | +✋ Not too fast | +🧺 One basket
- A door can do more, if it's the same for everyone. It checks who you are. {hot 1}
- It slows down somebody who asks too much. {show 2}
- And it can collect several answers, and bring them in one trip. {show 3}
@decide A new rule: big buyers pay less | 🏷️
- Now you. Where does this rule live?
A In the gateway = One rule today, many more next year. Then the door does everything. C is better: in the price program.
B In the phone app = Then the website doesn't know it. C is better: in the price program.
C* In the price program = Good choice! The people who know prices look after it. And the door stays simple.
@compare 🚪 At the door | 🏠 Inside
- The door knows the way, and your name. {left Shows the way} {left Checks who you are}
- What you may see, and what you pay, is decided inside. {right What may you see?} {right What do you pay?}
- But all go through this door, so it must never fall. {rule Read the label, | never the letter.}
@lesson ✉️ | One door for everyone. | The same small jobs for all. | The rules live inside
r: One door, one address. That's good.
j: But the business rules stay inside, with the people who know them.
p: And doorman, please: the letters stay closed! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
