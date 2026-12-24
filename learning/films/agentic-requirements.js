LabFilm.kit("agentic-requirements", `
# agentic-requirements | 🖌️ | Paint it blue! / The window too?
@title 🖌️ 🪟
- Paint the house blue, said the man, and went out. The painter was very fast. {hop 1}
@scene desk | Sunita, chief executive ; Amit, senior engineer
Amit: Your wish is ready, on the same day. And all 41 tests are green! {table 💻✅}
Sunita: Bring a friend, get a reward. I'll write to all the shops! {sign 🎉 It's live!}
- Nine days later, a small shop sends a message. {dark}
Sunita: 138 times, somebody invited … himself? {dark off} {sign 138 times: I invite me}
Amit: Nobody told the agent that it's not allowed. {look amit}
Sunita: No. I didn't think of it. {look sunita}
@stall
p: My painter did the window, too. Now it's dark at noon! {table 🖌️🪟}
j: Did you tell him about the window?
p: No. But he never asked!
@map a 💬 Wish > b ❓ Questions > c 📝 Short note > d 🤖 Agent
- So turn it around. First, the agent asks. {a>b may I ask?} {hot b}
- One question at a time. What if the friend sends it back? {sign What if …?}
- The answers become a short note with examples. That's a spec. {b>c answers}
- A person says yes to it. Only now does the agent build. {ok c} {c>d go}
@decide A small wish, but it's about money | 📝
- Now you. How long should the note be?
A No note, we're only six = Six people can lose money, too. C is better: as long as a mistake would cost.
B Very long, to be safe = Then people say yes without reading. C is better: as long as a mistake would cost.
C* As long as a mistake costs = Good choice! Money needs more questions. A new button colour needs three lines.
@scene desk | Vivek, payments engineer ; Sunita, chief executive
- The second try. This time, the agent asks eleven questions. {table 💻❓}
Vivek: The same card? Blocked. The same address? Careful, families are real. {sign Same card: blocked}
Sunita: And can they buy gift cards with it? Oh. No! {look sunita}
- It takes 14 minutes. {rule Slow questions first, | fast hands later.}
@lesson 🖌️ | Let the agent ask first. | A person says yes to the note. | Then paint
r: Let the agent ask, before it builds.
j: Write down what done means, and a person says yes.
p: And I've cleaned my window. Good morning, sun! {hop thing}
- On the page, a bank has one clear rule, and builds it three different ways.
`);
