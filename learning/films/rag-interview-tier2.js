LabFilm.kit("rag-interview-tier2", `
# rag-interview-tier2 | 📬 | The letter for / the other Sharma
@title 📬 🙎
- Two people in one house have the same name. Who gets the letter? {shake 1}
@stall
r: Interviewers like this one. A bot saves its answers, to be faster. When is that dangerous? {sign Saved answers}
j: Never! The same question gets the same answer. That's quick and cheap.
p: Two Sharmas live above my stall. One opened the other's letter. Now everybody knows his salary! {table 📬😳}
@map a 👩 Sharma 1 > c 🗃️ Saved > b 📄 Papers ; o 👨 Sharma 2 > c
- The first Sharma asks: what does my contract say? The bot reads her papers. {a>c my contract?} {c>b read}
- It saves the answer for the next time. {hot c}
- Now a second Sharma, from another company, asks nearly the same. {o>c my contract?}
- The quick bot gives the answer of the first one. {c>o not yours!} {no o}
@decide Quick answers, but everyone sees only their own | 🗃️
- Now you. How do you keep saved answers safe?
A Tell the bot to be discreet = A rule in the prompt is only a wish. C is better: the label says who may see it.
B Hide it on the screen = Then the wrong answer already left the store. C is better: the label says who may see it.
C* Put the owner on the label = Good choice! The label has the company and the permissions. The second Sharma's search doesn't find the first one's answer.
@map q 🙋 Question > f 🛂 Who asks? > s 🔍 Search > a 💬 Answer
- It's the same for every search. Your code first checks who's asking. {q>f who?} {hot f}
- Then it searches only what this person may read. {f>s only theirs} {s>a answer} {ok a}
@compare 👍 You get | 🧾 You pay
- So nobody reads a stranger's papers. {left Private stays private}
- But fewer saved answers fit, so it's a little slower. {right Fewer quick answers}
- And you test what each person must not see. {right More tests} {rule First ask who it is, | then search.}
@lesson 📬 | Check who asks before you search. | Saved answers need an owner, too. | Same words, other person
r: Check who's asking, before you search.
j: And saved answers need the same check.
p: So now I read the first name on the letter, too! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
