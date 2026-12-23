LabFilm.kit("llmops-telemetry", `
# llmops-telemetry | 🚿 | Still waiting / for the warm water
@title 🚿 🥶
- You stand in the shower, and the water is cold. You wait, and wait. Then it's warm, and all is fine. {shake 2}
@stall
r: Customers wrote about our AI assistant: it just sits there! {sign 💬 It just sits there!}
j: But the dashboard says about 9 seconds for an answer. It's the same as before.
r: The same total, yes. But not the same feeling. {sign Total: about 9 seconds}
p: My shower takes the same time too. But now I'm cold for half of it. {table 🚿🥶}
@map a 💬 Question > b 🔎 Search > c 📖 Reading > d ✍️ Writing
- What happened inside? The search now brought 12 pieces of text, not 5. {b>c 12 pieces} {hot c}
- So the model read much longer, before its first word. {before 0.9 s} {after 3.4 s}
- And the answers were shorter. So the total looked the same. {hot d} {sign Longer wait, shorter answer}
@decide What do you put on the screen? | 📺
- Now you. You want to see what customers feel. What do you measure?
A Only the total time = It stayed the same, and customers were still unhappy. B is better: time the first word.
B* The time to the first word = Good choice! And then how fast the rest comes. That's what people feel.
C Only the errors = There were almost none. B is better: a slow start is not an error.
@place 1 | 🌳 Every step | +⏱️ First word | +🎯 Is it good?
- So write down every step of an answer. This is called a trace. {hot 1} {sign A trace: step by step}
- Then you see where the time goes. {show 2} {1>2 time}
- And grade a sample of real answers. A quick answer can still be wrong. {show 3}
@compare 🚿 You see it | 🧾 It costs
- You find quiet problems, when no red light is on. {left Quiet problems show} {left You know which step}
- But traces can copy private data. Remove card numbers before anything is stored. {right Private data can get in} {right Remove it before storing}
- Measure what people feel, not only what machines count. {rule Measure what people feel, | not only what machines count.}
@lesson 🚿 | The total can hide the wait. | Time the first word, see every step. | Mind the cold minutes
r: The total can hide a long wait.
j: So I time the first word, and I look at every step.
p: And I count the cold minutes. This morning, I sang three songs! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
