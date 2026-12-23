LabFilm.kit("rag-interview-tier1", `
# rag-interview-tier1 | 🧮 | The poet / at the cash desk
@title 🪶 🧮
- A poet writes beautiful lines. Would you let him add up your bill? {hop 1}
@stall
r: This is a favourite interview question. Why is an AI model bad at sums? {sign Why is it bad at sums?}
r: A bot read an invoice with 23 lines. It said 21, and the total was wrong, too. {sign 23 lines, not 21}
j: But it's a computer! Computers can calculate.
p: My cousin writes poems. He helped at my till once. The numbers sounded lovely! {table 🪶🧾}
@map i 🧾 Invoice > m 🤖 Model > t 💬 Total
- The model doesn't calculate. It guesses which piece of text comes next. {i>m 23 lines} {hot m}
- A likely number comes out. It looks right, but nobody added anything. {m>t looks good} {no t}
@map i 🧾 Invoice > m 🤖 Reads > c 🧮 Code adds > e 💬 Explains
- So give each one the right job. The model reads the numbers from the page. {i>m page} {ok m}
- Normal code adds them up. It does that the same way every time. {m>c numbers} {ok c}
- Then the model explains the result in nice words. {c>e total}
@decide The total must be right. Every time | 🧾
- Now you. In the interview they ask: how do you make the total safe?
A Write "calculate carefully" = It's still guessing, only more carefully. B is better: code does the sum.
B* Let code do the sum = Good choice! The model reads and explains. Code adds and checks.
C Take a bigger model = It makes fewer mistakes, but it's still no calculator. B is better: code does the sum.
@compare 🤖 The model | 🧮 The code
- So remember two lists. Language is for the model. {left Reads} {left Explains}
- Sums and checks are for code. {right Adds} {right Checks}
- It's more to build, and the reading can go wrong, too. So check that as well. {rule The model reads, | the code calculates.}
@lesson 🧮 | The model guesses the next text. | Sums and checks belong in code. | Each one does its own job
r: A model guesses text. It doesn't add.
j: So code does the sums, and the model explains them.
p: And my cousin writes the poem on the bill. I write the number! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
