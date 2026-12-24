LabFilm.kit("agentic-testing-review", `
# agentic-testing-review | 🪞 | The mirror / by the front door
@title 🪞 🥬
- There's something green in your teeth. Who tells you, and when? {hop 2}
@stall
p: I smiled at a wedding all evening, with spinach in my teeth. {table 🪞🥬}
j: And nobody told you?
p: Oh yes. The next day!
@scene office | Rohan, junior engineer ; Ritu, builds and Azure
Rohan: My first payments feature is in! {table 💻🎉}
- At 10:14, Ritu's phone buzzes. {alarm} {sign 🔴 The build is red}
Ritu: The agent uses a command to pay back a part. It sounds completely right. {alarm off} {sign Pay back a part}
Ritu: There's only one problem. It doesn't exist. {dark}
Rohan: But the test was green! {dark off} {look rohan}
Ritu: The test asked a copy, not the real thing. {look ritu}
@time 09:40 🤖 Invented | +10:14 🔴 All see it | +11:40 ✅ It's out
- At 09:40, the agent invents the command. {hot 1}
- At 10:14, the whole team sees it. {show 2}
- At 11:40, it's out again. Three others had to wait. {show 3} {sign 86 minutes of waiting}
@map a 🤖 Agent > m 🪞 Quick check > p 🧑 Person
- So hang a mirror next to the agent: a quick check after each change. {a>m code} {hot m}
- It says at once: this doesn't exist. {m>a not there!} {num 4 | seconds}
- The agent repairs it. Only then a person looks. {ok a} {m>p code}
@decide At night, a test is red | 🌙
- Now you. An agent may repair it while you sleep. What do you allow?
A As many tries as it needs = Then it changes the code all night, and nobody looks. B is better: three tries.
B* Three tries, no test changes = Good choice! It stops in time, and it can't break the mirror.
C It may change the tests, too = Then it changes the test until it's green. B is better: hands off the tests.
@scene office | Ritu, builds and Azure ; Rohan, junior engineer
Rohan: This morning, the agent invented something again. {table 💻☕}
Ritu: Really? I saw nothing! {look ritu}
Rohan: Nobody did. It took four seconds. {hop rohan}
- That's how it should be. {rule The sooner the mirror, | the smaller the trouble.}
@lesson 🪞 | Tell the agent at once. | A person has the last word. | Don't break the mirror
r: Tell the agent at once what's wrong.
j: Another AI may look first, but a person has the last word.
p: There's a mirror at my stall now. I smile much less! {hop thing}
- On the page, 47 changes wait for Deepak. Find out what makes his list shorter.
`);
