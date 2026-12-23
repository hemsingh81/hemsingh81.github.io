LabFilm.kit("llmops-why", `
# llmops-why | 💐 | No two garlands / are the same
@title 💐 💐
- Order the same flower garland twice. You get two, and they're never quite the same. Is one of them wrong? {hop 2}
@stall
r: Our AI assistant got the same question ten times. We got three different answers. {sign 1 question, 3 answers}
j: Then it's broken!
r: No. A drinks machine always gives the same can. An AI writes new words each time. {sign 🥫 same · 💬 always new}
p: Like my flower man. Every garland is different, and most are fine. {table 💐💐}
@place 🥫 Drinks machine | +💐 Flower man
- For a machine, you compare exactly. It's the same can, or it's a mistake. {ok 1}
- Our first tests did that with the AI too. 17 of 20 answers failed. {show 2} {num 17 | of 20 failed}
- But 15 of those 17 were correct. They only used other words. {num 15 | of the 17 were correct}
@map a 💬 Answer > b 📋 Checklist > c ✅ Good ; b > +d ❌ Stop
- So don't check the words. Check the meaning, with a list. {a>b check} {hot b}
- Is it 120 days, as in our rules? Then the words are free. {b>c 120 days} {ok c}
- Does it say 60 days? Then it's wrong, even in nice words. {show d} {b>d 60 days}
@decide How do you test an AI answer? | 💬
- Now you. You changed one friendly line in the instructions. What do you do?
A Nothing, it's one line = One line can change many answers. C is better: test it all again.
B Try three questions = Three good answers can be luck. C is better: ask your whole list.
C* Ask all test questions again = Good choice! For an AI, every small change is a release.
@compare 💐 Check the meaning | 🧾 It costs
- Good answers pass, in any words. And wrong ones stop. {left Any good words pass} {left Wrong facts stop}
- But somebody must write the list, and compare it with people's opinion. {right Somebody writes the list} {right People check the checks}
- Check the meaning, not the exact words. {rule Check the meaning, | not the exact words.}
@lesson 💐 | New words are normal. | Check meaning, after every change. | Count flowers, not petals
r: With an AI, new words are normal.
j: So I check the meaning, after every change.
p: And I count the flowers, not the petals. Or the wedding starts without me! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
