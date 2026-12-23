LabFilm.kit("llmops-guardrails", `
# llmops-guardrails | 👕 | The T-shirt / that says BOSS
@title 👕 😎
- A man walks into a shop. On his T-shirt it says: BOSS. Do you give him the keys? {hop 1}
@stall
r: Our AI agent helps customers with wrong payments. They can upload a paper. {sign 📄 Upload your paper}
r: One paper had hidden orders in it. And sometimes the agent followed them. {sign The paper gave orders!}
j: Then we tell the model: don't listen to papers!
r: It helps a bit. But for a model, everything is just text. {sign Orders and papers: all text}
p: I read every T-shirt. But I only listen to my wife. {table 👕👂}
@map a 📄 Paper > b 🛂 Check > c 🤖 Agent > d 🧰 Tool
- So don't trust one wall. Build several. First, check what comes in. {a>b text} {hot b}
- Then the agent may read it, but only as information. {b>c only to read} {sign Read it, don't obey it}
- The most important rule is in the tool itself. It's fixed code, and no text can change it. {c>d please pay} {hot d}
@place 1 | 🏋️ Attack yourself | +🧪 New test
- Then attack your own system, before others do. Count how often it fails. {hot 1} {sign How often does it fail?}
- And every trick that you find becomes a test for ever. {show 2} {1>2 trick}
@decide A paper says: the boss has already said yes | 📄
- Now you. The agent reads this, and wants to send money back. What should happen?
A* A person must say yes first = Good choice! A sentence in a paper is not a yes.
B Believe it, it's written = Anybody can write that. A is better: a real person decides.
C Never read papers again = Then honest customers get no help. A is better: read it, but ask a person.
@compare 🧱 Several walls | 🧾 It costs
- If one wall misses something, the next one is there. {left The next wall helps} {left Damage stays small}
- But sometimes you stop an honest customer. So count that too. {right Honest people are stopped} {right Testing never ends}
- Text may inform the agent. It may never give orders. {rule Text may inform the agent. | It may never give orders.}
@lesson 👕 | Text from outside is only text. | The limits are in the code. | A T-shirt is not a boss
r: Text from outside is only text.
j: And the limits are in the code, not in the instructions.
p: So wear any T-shirt you like. You still pay for your tea! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
