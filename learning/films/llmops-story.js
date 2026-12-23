LabFilm.kit("llmops-story", `
# llmops-story | 🕰️ | A beautiful clock, / the wrong time
@title 🕰️ ✨
- The clock is clean. It runs, and it never stops. But it's two hours late. {hop 1}
@stall
r: FinPulse gave its customers an AI assistant. In the first week, every light was green. {sign 🟢 🟢 🟢 All green}
r: But 63 complaints were waiting. {sign 📨 63 complaints}
j: How? It was always there, and there were almost no errors!
r: Two people asked the same thing. They got two different answers. {sign Same question, two answers}
p: My clock also runs very well. I still missed my bus. {table 🕰️🚌}
@map a 🧑 Customer > b 🤖 Assistant > c 🟢 Dashboard
- The dashboard asks: did an answer come, and was it quick? {a>b question} {b>c quick!}
- A wrong answer also comes quickly, and in nice words. {b>a wrong} {hot b}
- Nobody had measured the most important thing. Is it good? {sign Is it good?} {no c}
@decide The boss asks: can the agent start? | 🚀
- Now you. The next AI can even change card limits. The boss wants it for everyone. What do you say?
A* Not until we can measure it = Good choice! First the test questions, then the start.
B Yes, all lights are green = Green only means that it runs. A is better: first measure if it's good.
C No, never = Then nobody gets the help. A is better: measure first, then start.
@place 1 | 📋 Test questions | +🚦 Gate | +👀 Watching
- So we wrote 600 questions, with what a good answer must say. {hot 1} {num 600 | questions with good answers}
- Every change must pass them first. That's the gate. {show 2} {1>2 test}
- And after that, we keep watching. Quality can fade without any error. {show 3} {2>3 live}
@compare 🕰️ You know it's good | 🧾 It costs
- Now you have a number, not only a good feeling. {left A number, not a feeling} {left Bad changes stop early}
- But it's a lot of work. The whole plan took eight months. {right Eight months of work} {right It never really ends}
- Don't only ask: does it run? Ask: is it good? {rule Don't only ask: does it run? | Ask: is it good?}
@lesson 🕰️ | Green means: it runs. | Good is another question. Measure it. | Look at the sun, too
r: Green only means that it runs.
j: If it's good is another question, and I must measure it.
p: Now I look at the clock, and then at the sun. And I catch my bus! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
