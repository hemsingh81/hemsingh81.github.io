LabFilm.kit("azure-how-ai-thinks", `
# azure-how-ai-thinks | 🦜 | The parrot / that is always sure
@title 🦜 💬
- It speaks beautifully, and it's always sure. But does it know? {hop 1}
@scene desk | Pankaj, support agent
- Pankaj tests the new helper with one question. {sign ⌨️ How long is the warranty?}
- The answer comes at once, with a number of years. {sign 🤖 One smooth, sure sentence}
Pankaj: Wonderful. So fast, and so sure! {hop pankaj}
@scene office | Kavya, support lead ; Pankaj, support agent
Kavya: I searched the whole warranty document. {num 40 | pages, and no such number}
Pankaj: So where did that come from? {look pankaj}
- Nobody in the room knows. {dark}
@map a 💬 See > +b 💬 You > +c 💬 Tomorrow
- The model asks only one thing: what comes next? {hot a}
- After see comes you. {show b} {a>b next?}
- And then? Tomorrow! {show c} {b>c next?}
- It writes likely words. It doesn't look anything up. {cool a} {hot c} {sign Likely isn't the same as true}
@stall
p: My neighbour's parrot says good morning at midnight. It sounds very sure. {table 🦜🌙}
j: So it isn't lying. It just can't see the clock!
@decide A number that's in no document | 📄
- Now you. The helper invents a number of years, and sounds sure. What do you do?
A Write: please don't lie = It didn't lie. It just doesn't have the fact. C is better: give it the text.
B Ask it: are you sure? = It may say yes, and still be wrong. C is better: give it the text.
C* Give it the warranty text = Good choice! Now it can read the number, and you can check it.
@compare 🙋 Only a question | 📄 With the text
- With only a question, you get a likely number. {left A likely number}
- With the text, you get the real one, and the place where it stands. {right The real number} {right The place in the text}
- And your code checks the place. {hot right} {rule It predicts words. | You bring the facts.}
@scene desk | Pankaj, support agent
- The same desk, the same question. {sign 📄 The number, with its source}
Pankaj: Now it shows me the line. I can read it myself. {hop pankaj}
@lesson 🦜 | It writes the likely next word. | Sounding sure is no proof. | Give the parrot a clock
r: A model writes what's likely, piece by piece.
j: So a sure answer can still be wrong.
p: Tonight I'll show the parrot a clock! {hop thing}
- On the page, one line of code catches two swapped digits.
`);
