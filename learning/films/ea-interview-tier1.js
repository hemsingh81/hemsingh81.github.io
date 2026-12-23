LabFilm.kit("ea-interview-tier1", `
# ea-interview-tier1 | 🪑 | The chair / in front of the door
@title 🪑 🚪
- In a house, a chair stands in front of a door. Everybody walks around it. Nobody knows why. {hop 1}
@stall
r: In an interview they ask: which decisions do you write down? I tell this story. {sign What do you write down?}
r: A new man asked: why this database? It was the third time. {sign Why this database? (again)}
j: Somebody surely remembers!
r: The answer was in an old chat. Two days of talking began again. {sign 2 days, once more}
p: I write on the jar who gave me the recipe, and why less salt. {table 🫙📝}
@map a 🌍 Situation > b ✅ Decision > c 🔮 Results
- So write one page. First the situation, then the decision. {hot a} {a>b so we chose}
- Then the results, the good ones and the bad ones. {b>c and now?} {hot c}
- It's called an ADR, an architecture decision record. Reading it takes five minutes. {sign ADR: one page, 5 minutes}
@place 🗄️ Database | 🔐 Sign-in | 🔤 A name in code
- Which ones need a page? Those that are costly to change. {ok 1} {ok 2}
- A name inside the code doesn't. You change it, and it's done. {no 3} {bubble 3 Not me!}
@decide Later, the old decision isn't right any more | 📄
- Now you. The company grows, and you need another database. What about the old page?
A Correct the old page = Then the old reason is lost. B is better: write a new page.
B* Write a new page, link both = Good choice! Everybody sees what was right then, and what changed.
C Throw it away = Then someone tries the old way again. B is better: a new page, and a link.
@compare 📄 The page helps | 🧾 It costs
- New people understand quickly, and old fights stay finished. {left New people understand} {left No old fights}
- It costs a little time. So don't write one for everything. {right A little time} {right Only big decisions}
- Write down why, not only what. {rule Write down why, | not only what.}
@lesson 🪑 | Write down the why. | Never change the old page. | Now we know why the chair is there
r: Write down what is costly to change.
j: And always the reason, not only the result.
p: And the chair? The door is broken. A small note would have been enough! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
