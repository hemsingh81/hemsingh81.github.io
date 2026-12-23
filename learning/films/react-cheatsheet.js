LabFilm.kit("react-cheatsheet", `
# react-cheatsheet | 📏 | Measure first, / then cut
@title 📏 ✂️
- A tailor holds the scissors over your best jacket. He hasn't measured anything yet. Do you feel safe? {shake 2}
@stall
r: A screen was slow. So somebody added memory tricks to every part of it. {sign 🐌 The screen is slow}
r: The code got longer. The screen stayed slow. {sign More code, still slow}
j: Maybe he needed even more tricks?
p: When a shirt doesn't fit, do you cut everywhere? Or do you look where it's tight? {table 👕✂️}
@place 1 | 📏 Measure | +🔎 Find why | +✂️ Change one | +📏 Measure
- The cheat sheet has a list for slow screens. Its first line is: measure. {hot 1}
- React has a tool for that, the Profiler. It shows which part takes the time. {show 2}
- Then you change one thing, and you measure again. {show 3} {show 4}
@map a 💻 Your laptop > c 📋 Decision ; b 📱 Real phones > c
- But where do you measure? Your laptop is fast, and a development build is slow. {hot a} {no a}
- So measure the production build, the one that users get. Look at real phones too. {hot b} {ok b} {b>c real times}
@decide A list of comments draws slowly | 📋
- Now you. The Profiler shows one slow list with very many rows. What do you do?
A Add tricks to every part = Most parts were never slow, so nothing gets better. C is better: fix the list.
B Buy a faster server = The time is lost in the browser, not there. C is better: fix the list.
C* Draw only the visible rows = Good choice! You fix the one slow place, and then you measure again.
@compare 📏 With measuring | ✂️ Without
- Measuring takes a little time first. But then you fix the right thing. {left A little time first} {left The right fix}
- Without it, you start at once, and you only guess. {right A quick start} {right Only a guess}
- That's the most useful line of the whole sheet. {rule Measure first, | then change one thing.}
@lesson 📏 | Measure what users really get. | Change one thing, measure again. | First measure, then cut
r: Measure the real build, on real phones.
j: Change one thing, and measure again.
p: My tailor cut first. Now I have a very nice jacket for my nephew! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
