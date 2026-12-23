LabFilm.kit("azure-workbench", `
# azure-workbench | 📱 | Save the number / under Plumber
@title 📱 🔧
- Water runs through the kitchen. Under which name is the plumber in your phone? {hop 1}
@stall
r: Imagine a team that writes a model's name into its code, in many places. {sign 🤖 One name, many places}
r: Then a better model comes, and they must search the whole code. {sign 🔎 Search the whole code}
j: So we never change the model. Then the code stays the same.
p: In my phone, he's called Plumber. When a new man comes, I change only the number. {table 📱🔧}
@map a 💻 Your code > b 🏷️ chat-main > c 🤖 Old model ; b > +d ✨ New model
- In Azure, you first deploy a model. You make your own copy, and give it a name.
- Your code calls that name, and never the model itself. {a>b hello} {hot b}
- Behind the name works the model. {b>c hello}
- When a better one comes, only this line changes. {cut b>c} {show d} {b>d hello}
- The code doesn't notice. {ok d} {rule Name it after its job, | not after the model.}
@decide A new model. Change it now? | ✨
- Now you. The new model is ready behind the name. One small change, and all users get it. What do you do?
A* Test it first, then change = Good choice! The new one gives other answers. Your test shows if they're good.
B Change it, the code is the same = The code is the same, but the answers aren't. A is better: test first.
C Wait until the old one ends = Then you must hurry, without a test. A is better: test it now.
@place 1 | 🪪 Sign in as you | +📄 One settings file | +🏗️ Setup as code
- The rest of the workshop is tidy too. Sign in as yourself, without a key that can get lost. {ok 1}
- Keep the settings in one place. {show 2}
- And write your Azure setup down as code. Then you can build it again. {show 3}
@compare 👍 Later | 🧾 Today
- Today, it takes a few more hours. {right A few more hours}
- Later, a change is one line, and not a long search. {left Change one line}
@lesson 📱 | Name it after its job. | Test before you change it. | He's Plumber, whoever comes
r: Give each copy the name of its job.
j: And test a new model before you change over.
p: My phone says Plumber. Whoever comes, the water stops! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
