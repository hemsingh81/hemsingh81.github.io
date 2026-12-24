LabFilm.kit("agentic-enterprise", `
# agentic-enterprise | 🕳️ | The slow gate, / the hole in the fence
@title 🚧 🕳️
- The gate is slow. So people have found a hole in the fence. {hop 2}
@scene office | Sandeep, CIO ; Shweta, head of security ; Manoj, platform lead
- In a bank, 40 engineers tried an AI agent. It went very well. {sign 40 happy engineers}
Sandeep: Wonderful. Then give it to all 650! {hop sandeep}
Shweta: Not yet. Where does our code go? And who can use the model? {look shweta}
- Nobody answers. {dark}
Manoj: We have rules. In 14 files. And they say 14 different things. {dark off} {num 14 | versions of the rules}
@place 📜 The rule | +🐌 Three weeks | +🕳️ Private account
- One rule is very clear: no private accounts. Everybody agrees. {hot 1}
- But the allowed way takes three weeks. {show 2} {shake 2}
- And the work can't wait. So some people find a hole. {show 3} {hot 3}
@stall
j: Then we need a higher fence!
p: I closed the hole in my fence three times. The next one was always there by evening. {table 🚧🔨}
@decide Everybody praises the rule | 🐌
- Now you. Everybody praises the rule, and nobody follows it. What do you do?
A Say it again, louder = Then people only hide it better. B is better: a fast gate.
B* Make the allowed way fast = Good choice! Nobody crawls through a hole when the gate is open.
C Look away = Then nobody knows where the bank's code goes. B is better: a fast gate.
@map l 💻 Laptop > g 🚪 One gate > m 🤖 Model
- So the bank builds one gate for everybody. It asks: who are you? {l>g question} {hot g}
- It counts every question. Then it lets you through. {g>m question} {ok m} {sign 🧾 Counted for each team}
@bars Waiting for access | Before = 3 = 3 weeks | +Now = 0.10 = Same day
- Before, you waited three weeks. {hot 1}
- Now you start on the same day. {show 2}
- Six people look after this road. That's the price. {rule The safe way must be | the easy way.}
@lesson 🕳️ | One gate checks every question. | A rule alone stops nobody. | Make the gate fast
r: One gate, and it knows who is asking.
j: And it must be faster than the hole.
p: Now I've closed my fence for good. With a door! {hop thing}
- On the page, the bank answers five hard questions, one by one.
`);
