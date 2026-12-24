LabFilm.kit("win-business-case", `
# win-business-case | ☕ | Borrow the machine, / count the queue
@title ☕ 🚶 ⏱️
- A new coffee machine will save us hours! How many? Everybody looks at the ceiling. {hop 3}
@scene plant | Linda, contracts ; Robert, head of completions ; Arjun, architect
- A gas plant. For every tested part, somebody sends a paper. Many papers come back with mistakes. {sign 📄 300 papers a week}
Arjun: Our automatic check saves up to 96 hours a week! {sign ⏱️ Up to 96 hours!}
Robert: Wonderful! When can you start? {hop robert}
Linda: Up to? What's the lowest number? {look linda}
Linda: And how can I stop it if it doesn't work? {sign ✋ How can I stop it?}
- Arjun has no answer. {look arjun}
@stall
j: Then we guess a better number!
p: Guess? I put one bean in a jar for each guest. In the evening, I count beans. {table 🫘🫙}
@bars Hours in one week | The guess = 96 = up to 96 | +Counted: lost today = 70 = 70 | +Perhaps saved = 35 = 35
- So Robert's team counts for two weeks. The problem costs 70 hours a week. {show 2} {hot 2}
- The check may save half of that. {show 3} {hot 3}
@scene office | Linda, contracts ; Arjun, architect
Linda: Here's a minus. You show me that I can lose 376! {sign ➖ 376 in the low case}
Arjun: Yes. If too few mistakes disappear, you lose. I want you to know it. {look arjun}
- Linda puts down the pen, and reads the page again. {look linda}
@decide The idea can win or lose | ⚖️
- Now you. The likely case is good, the low case isn't. What do you ask Linda for?
A The money for everything = If it fails, all of it is gone. C is better: a small test first.
B Nothing, it's too risky = Then the 70 hours stay. C is better: a small test first.
C* A small test, with a stop = Good choice! You agree on the stop rule before you see the result.
@bars Papers that come back, of 100 | Before = 30 = 30 | The rule: go = 15 = 15 or less | +In the test = 13.9 = 13.9
- One vendor tests it for six weeks. The rule says: 15 or less, and we go on. {hot 2}
- 13.9! {show 3} {hot 3}
- It's a yes, and Linda trusts it. {rule Count first. | Then test the risky part.}
@lesson ☕ | Count the problem first. | Show the low case, too. | One bean for each guest
r: Count what the problem costs today.
j: And show the case where you lose.
p: Yesterday I had 60 beans. Then my goat found the jar! {hop thing}
- On the page, the real gain is smaller than planned. And Linda says thank you.
`);
