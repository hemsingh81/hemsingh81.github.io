LabFilm.kit("sql-interview-tier1", `
# sql-interview-tier1 | 🪑 | I gave the right answer. / Why is everybody silent?
@title 🪑❓
- Eighteen questions, and a chair that isn't comfortable. {hop 1}
@stall
p: They asked me something, and I said "left join". That was right! {table 🪑}
r: And then?
p: Then nobody said a word. For a very long time.
@scene office | Neha, junior developer ; Rohan, junior developer ; Nisha, database administrator
- Neha asks the questions today, for the first time. Nisha has lost her voice. {table 🍪📄}
Neha: The owner wants our three dearest orders. What do you write? {look neha}
Rohan: Sort by price, and take three. {hop rohan}
- It's correct. But two suits cost the same. One is on the list, and the other one isn't. {sign 4,200 = 4,200}
@compare 💬 An answer | 👂 A good answer
- The first one names a tool. The second one also gives the reason. {left Sort, take three} {right Why this way}
- The first one stops there. The second one says what can go wrong. {left Finished} {right Two are equal}
- And it says how you'd notice it. {left "It runs"} {right I check it like this}
@decide "Twelve orders. Five are red. The list of all others has five" | 🤔
- Now you. What do you say first?
A The data is broken = The data is fine. C is better: two orders have no colour, and the filter leaves them out.
B I write the query again = Then you get the same five. C is better: first find out which two are missing, and why.
C* Two orders are missing = Good choice! Their colour is empty, and unknown isn't true. That's what they want to hear.
@map q 🗣️ Question > t 🔑 Tool > h 🪤 Trap > c 🔎 Check
- So say the question back, and then name your tool. {hot q} {q>t reason}
- Then name the trap, and say how you check. {hot h} {t>h what if} {h>c compare}
@scene office | Neha, junior developer ; Rohan, junior developer ; Nisha, database administrator
- Rohan has a mistake in an old answer. Nobody has asked about it. {table 🍪📄}
Rohan: May I go back? My third answer wasn't good. {look rohan}
- Nisha takes a yellow slip, and writes three words. {rule Tool, reason, | trap, check.}
@lesson 🪑 | Say the question back | Name the trap | Say how you check it
r: So a good answer has a second half.
p: And I always stopped in the middle!
j: That's why they were silent. They were waiting for the rest.
- On the page, you find eighteen questions, with both halves.
`);
