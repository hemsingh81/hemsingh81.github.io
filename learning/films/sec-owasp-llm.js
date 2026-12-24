LabFilm.kit("sec-owasp-llm", `
# sec-owasp-llm | 📝 | The boy who believed / every note
@title 👦 📝
- The new boy at the stall is quick and friendly. But he believes every note. {hop 1}
@scene desk | Rekha, audit manager
- Tuesday, 08:40. Rekha opens an email from a merchant. {sign 📧 14 marked rows}
Rekha: "Is your assistant supposed to do this?" Oh no. {look rekha}
- The AI assistant reads receipts. And 14 times, it paid money back by mistake. {num 14 | wrong refunds in nine days}
@map a 📏 Our rules > d 🤖 AI model ; b 💬 Question > d ; c 🧾 Receipt > d
- Why? Our rules go in as text. {a>d text}
- The question and the receipt are text, too. {b>d text} {c>d text}
- For the model, it's one long text. It can't see who the boss is. {hot d} {sign Who is the boss?}
@scene office | Meera, CTO ; Arjun, security architect
Meera: Can't we just tell it not to believe a receipt?
- They did. It was in line 14 of its rules. {sign 📏 Line 14}
- Nobody says a word. {dark}
Arjun: It will be fooled again. So we take away the cash box. {dark off} {sign 🪙 No more cash box}
@decide The assistant can be fooled | 🤖
- Now you. You can't make it perfect. So how do you protect the money?
A Write stricter rules = Rules are only more text. B is better: it may only suggest.
B* It suggests, a person approves = Good choice! If it's fooled, there's only a wrong suggestion. A person says no.
C Buy a bigger model = It can be fooled, too. B is better: it may only suggest.
@bars Time to say yes | Before = 3 = 3 sec | +Now = 40 = 40 sec
- But then, one person said yes after three seconds. Each time! {hot 1}
- That's clicking, not looking. {shake 1} {sign Clicking isn't looking}
- Now the screen shows both payments, side by side. That takes 40. {show 2} {hot 2}
@scene desk | Rekha, audit manager
- Another strange refund. But this time, it's only a proposal. {table 📝}
Rekha: And somebody looked, and said no. {hop rekha}
- The money never moved. {rule The model suggests. | A person decides.}
@lesson 📝 | The model can be fooled. | So give it very little power. | No cash box for the boy
r: The model can be fooled. Plan for it.
j: So it may suggest, and a person says yes or no.
p: The boy is nice. But the cash box stays with me! {hop thing}
- A table waits on the page. Its best row is the tool that isn't there any more.
`);
