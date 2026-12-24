LabFilm.kit("llmops-interview-tier1", `
# llmops-interview-tier1 | 🚆 | When does it leave? / The train is blue
@title 🚆 🟦 ❓
- You ask: when does the train leave? The man says: it's blue. True! {hop 1}
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Your assistant answers customers. How do you know that it's good? {sign ❓ How do you know?}
Neha: I tried it. Every answer was true! {hop neha}
Kavita: Then read me this one. Aloud, please. {table 📄}
@scene desk | Pankaj, customer success lead
- A customer asked about the fee on their card. {sign 💳 What's my fee?}
Pankaj: Our answer was: we review our fees every year. {sign We review fees every year}
Pankaj: It's true, word for word. But what do I tell the customer? {look pankaj}
@stall
p: I ask for onions, and he tells me the price of fish. {table 🧅🐟}
r: The price was right. But it wasn't your question. {sign True, but no answer}
@compare 📄 Is it supported? | 🎯 Does it answer?
- So there are two checks. Is it in our documents? That's groundedness. {left Look at the documents} {hot left}
- And does it answer the question? That's relevance. {right Look at the question} {hot right}
@bars Does it answer? Out of 5 | Before = 4.2 = 4.2 | +Careful = 3.4 = 3.4
- Then the team told the assistant: be very careful. Now its answers were better supported. {hot 1}
- But it answered less and less. The complaints doubled. {show 2} {hot 2}
@decide It often says: sorry, I can't find that | 🤷
- Now you. No answer is invented. But many customers only read: sorry. What do you do?
A Be happy, nothing is invented = True, but an empty answer helps nobody. C is better: check both.
B Check only if it answers = Then invented answers come through. C is better: check both.
C* Check both, every time = Good choice! One finds the inventions, the other finds the empty answers.
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: So, once more. How do you know that it's good? {sign ❓ How do you know?}
Neha: It's in our documents. And it answers the question! {hop neha}
- Kavita puts the pen down, and smiles. {rule Is it supported? | And does it answer the question?}
@lesson 🚆 | True is only half. | Supported, and on the question. | Blue is not a time
r: True is only half of a good answer.
j: It must also answer the question.
p: The train is blue, yes. And now it's gone! {hop thing}
- On the page, 16 questions wait. The first one sounds very easy.
`);
