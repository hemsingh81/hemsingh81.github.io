LabFilm.kit("rag-interview-tier1", `
# rag-interview-tier1 | 🧮 | The poet / at the cash desk
@title 🪶 🧮
- A poet writes beautiful lines. Would you let the poet add up your bill? {hop 1}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: An easy one first. Why is an AI model bad at sums? {sign ❓ Why is it bad at sums?}
Neha: Basically, it isn't. It's a computer! {hop neha}
Kavita: Basically? Then please look at this invoice. {table 🧾}
@scene desk | Sunita, founder ; Vikram, technical chief
- Sunita shows the bot to a finance lead. How many lines has this invoice? {table 🧾💻}
Sunita: The bot says 21. {num 21 | lines, says the bot}
- The finance lead counts on the paper. 23. {num 23 | lines on the paper}
- And then they look at the total. {dark}
@map i 🧾 Invoice > m 🤖 Model > t 💬 Total
- The model doesn't add. It guesses the next piece of text. {i>m 23 lines} {hot m}
- The total looks fine. But two digits changed places! {m>t looks fine} {no t} {sign 48,317.50 or 48,371.50?}
@stall
p: My cousin writes poems. He helped me with the bills once. {table 🪶🧾}
p: The numbers sounded lovely! {sign 🎶 Lovely, but wrong}
@decide The total must be right, every time | 🧾
- Now you. The total must be right, every time. What do you do?
A Tell it to check twice = Then it guesses twice. B is better: let code do the sum.
B* Let code do the sum = Good choice! The model reads the lines, and code adds them.
C Take a stronger model = It's right more often, but not always. B is better: let code do the sum.
@map i 🧾 Invoice > r 🤖 Reads > c 🧮 Code adds > e 💬 Explains
- The model reads the lines. That's language. {i>r 23 lines} {ok r}
- Code adds them, and compares with the printed total. {r>c numbers} {ok c}
- Not the same? Then a person looks at it. {c>e same total}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: So, once more. Why is it bad at sums? {sign ❓ Why is it bad at sums?}
Neha: Basic... No. It guesses text. So code must add! {hop neha}
- Kavita smiles, and turns the page. {rule The model reads and explains. | The code calculates.}
@lesson 🧮 | A model guesses the next text. | Sums and checks belong in code. | Everyone does their own job
r: A model guesses the next text. It has no calculator inside.
j: So sums and checks belong in code.
p: My cousin writes a poem on each bill now. I write the number! {hop thing}
- On the page, you find out where the two lost lines went.
`);
