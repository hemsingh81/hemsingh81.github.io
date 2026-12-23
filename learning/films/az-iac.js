LabFilm.kit("az-iac", `
# az-iac | 🧂 | The salt / nobody wrote down
@title 🧂 📖
- Somebody adds salt to the pot, and not to the recipe. What happens next time? {hop 1}
@stall
r: A partner's files didn't come through. Someone fixed it by hand, in the Azure portal. {sign Fixed by hand}
r: Nine days later the fix was gone, and the files failed again. {sign 9 days later: broken}
j: Who removed it? Somebody was careless!
p: My wife corrects my soup. Next day I cook from the book, and it's wrong again. {table 🍲📖}
@map a 📖 Code > c ☁️ Azure ; d ✋ By hand > c
- AetherCorp writes its setup as code. A pipeline, an automatic helper, builds it. {a>c build}
- The fix by hand went straight to Azure. The code never heard of it. {d>c fix} {hot d}
- Then the pipeline ran. It made Azure look like the code again. {a>c build} {no d}
- So nobody was careless. The helper did its job. {cool d} {ok a}
@place | 📖 Code says | ☁️ Azure has | +🌙 Night check
- When code and Azure are different, we call it drift. {hot 1 2}
- You can't stop every quick fix. Some nights you need one. {cool 1 2}
- So a check looks for differences, every night. {show 3} {bubble 3 One is different!}
@decide The night check finds a change made by hand | 🌙
- Now you. The night check finds a fix that someone made by hand. It's a good fix. What do you do?
A Leave it, it works = It works until the pipeline runs again. B is better: put it in the code.
B* Put it in the code = Good choice! Now the book and the pot are the same, and the fix stays.
C Switch the pipeline off = Then nothing is repaired or updated any more. B is better: put it in the code.
@compare 👍 You get | 🧾 You pay
- Code gives you a review and a history. {left Review and history}
- But a small change takes longer than one click. {right Slower than a click}
- And someone must read the night report. {left No surprises} {right A daily look}
- Decide within a day. {rule Write it in the code, | or undo it.}
@lesson 🧂 | A fix by hand is only half. | Check for drift every night. | Write it down
r: A fix by hand is only half a fix.
j: Check every night, then write it down or undo it.
p: The salt is in my book now! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
