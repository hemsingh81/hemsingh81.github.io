LabFilm.kit("agentic-scorecard", `
# agentic-scorecard | ☂️ | Five cheap / umbrellas
@title ☂️ 🌧️
- Cheap umbrellas! Buy one today, and one more tomorrow. {hop 1}
@stall
r: A team was choosing an AI model. One of them was cheaper for each try. {sign Cheaper for each try}
j: That's easy! We take the cheap one.
r: But on hard jobs it failed more often. Then a person had to help. {sign More failed tries}
p: My cheap umbrella lived for one rain. I bought five. Now I'm poor and wet! {table ☂️💸}
@compare 🪙 Cheap model | 💪 Strong model
- An example with a hard job. The cheap one gets 80 percent right. {left 80 percent right}
- The strong one gets 92 percent right. {right 92 percent right}
- Each mistake costs somebody half an hour. {left More repairs} {right Fewer repairs}
- So here, the strong one is cheaper. For easy jobs, it's the cheap one. {left Good for easy jobs} {right Good for hard jobs}
@map o 📋 Offers > g ✋ Must rules > t 🧪 Fair test > c 🏆 Choice
- And how do you choose? First come the rules that everybody must keep. {o>g offers} {hot g}
- Then a fair test. Everybody gets the same jobs, from your own work. {g>t the rest} {hot t}
- At the end, count what a finished job costs. {t>c cost} {ok c}
@decide A wonderful tool breaks a rule | 🌟
- Now you. One tool is wonderful, but it breaks a must rule. What do you do?
A Take away a few points = Then it can still win, and the rule is still broken. C is better.
B Take it anyway = Then it wasn't a must rule. C is better: it's out.
C* It's out = Good choice! A pretty umbrella with a hole is still a hole.
@place | 🏷️ One try | ✅ Finished job
- So there are two prices. One is for a try. That's on the label. {hot 1}
- The other one is for a finished job. That one you have to find out. {ok 2}
- And the second one is what you really pay. {rule Don't count the tries, | count what's finished.}
@lesson ☂️ | Must rules come first. | Then test with your own jobs. | What does dry cost?
r: First the rules that everybody must keep.
j: Then test with your own jobs, and count what's finished.
p: Now I have one good umbrella. My brother has it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
