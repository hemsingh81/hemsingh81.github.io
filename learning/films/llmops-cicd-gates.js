LabFilm.kit("llmops-cicd-gates", `
# llmops-cicd-gates | 🎸 | Who tuned my guitar / last night?
@title 🎸 🌙
- In the evening, the guitar was perfect. In the morning, it sounds strange. And nobody touched it! {shake 1}
@scene home night | Nikhil, AI engineer
Nikhil: I can't sleep. It was only one sentence. {sign 📝 One small sentence}
- He told the AI assistant to answer in two sentences. All the tests were green. {sign 📝 Two sentences, please}
Nikhil: And now 300 of 1,000 answers are broken. Was that me? {num 300 | of 1,000 answers are broken}
@scene office | Suresh, operations lead ; Nikhil, AI engineer ; Swati, quality lead
Suresh: The answers were strange on Monday already. Nobody had touched anything. {sign Monday: strange answers}
Swati: At 2 at night, a new model came in by itself. {sign 🌙 A new model came in}
Nikhil: So which one was it? The model, or my sentence? {look nikhil}
- Nobody can say. {dark}
Swati: No test ever read your sentence. That's the hole, Nikhil. Not you. {dark off} {look swati}
@stall
p: My nephew's guitar has six strings. One is enough to spoil the song. {table 🎸🎶}
@place 🧠 Model | 📝 Instructions | 🔎 Search | 🧰 Tools
- An AI app has strings too. Change any one, and the answers change. {hot 1 2 3 4}
- So they go into one package, with one number. {ok 1 2 3 4} {sign 📦 One package, one number}
@decide New one: passes the test, but worse than the old | 📦
- Now you. The new package passes the test. But it's clearly worse than today's. What do you do?
A Release it, it passed = Then quality drops a little each time. C is better: compare with today's version.
B Make the test easier = Then the test tells you nothing. C is better: hold it and look.
C* Hold it and find out why = Good choice! A pass is not enough. It mustn't be worse than today.
@map a 📦 New > b 🧪 Test > c 🧑 Customers ; d 📦 Old > c
- Every change must pass the test first. That costs money, each time. {a>b one small word} {hot b}
- And the old package stays ready, for the way back. {d>c back again} {ok d}
- One number, one test, one way back. {rule Number the whole package, | and test every change.}
@lesson 🎸 | Model, words, search, tools. | One package, one number, one test. | Write down every string
r: Not only the code. The whole package makes the answer.
j: So even one small word gets a number and a test.
p: And my nephew writes down every string. The neighbours thank him! {hop thing}
- On the page, a new version gets 90 percent, passes, and is still stopped.
`);
