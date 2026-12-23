LabFilm.kit("net-aspire", `
# net-aspire | 🎺 | One whistle, / the whole band
@title 🎺 🥁 🎷
- A band has many players. How do they all start together? With one whistle. {hop 1}
@stall
r: At ParcelPath, a new laptop needed three days of setup. {sign 💻 3 days of setup}
r: The wiki page had 40 steps. Some lived only in people's heads. {sign 📄 40 steps}
j: Then write a better wiki page!
p: My nephew leads a wedding band. He has a list: who plays, and who follows whom. {table 🎺📋}
r: Yes. But our list must be one that a machine can play.
@map a 📋 AppHost > b 📦 Services ; a > c 🗄️ Database ; a > +d 📊 Dashboard
- That's Aspire. One small program, the AppHost, lists every part and how they connect. {hot a}
- Now one command, aspire run. The services and the database start on your laptop. {a>b start} {a>c start}
- And a dashboard shows what each part is doing. {show d} {a>d logs}
@place 💻 Laptop one | 💻 Laptop two | +📄 Old wiki
- Each developer gets their own copies. Nobody disturbs the others. {ok 1 2}
- A wiki gets old quietly. Code is reviewed, and a machine runs it. {show 3} {no 3}
@decide It works well on every laptop | 🚀
- Now you. Somebody says: let this local start run production too. What do you do?
A Yes, it works already = It only starts things for one developer. C is better: production needs its own runner.
B Go back to the wiki = Then the three days come back. C is better: keep it for laptops and tests.
C* Keep it for laptops and tests = Good choice! Production needs a real platform to run it.
@compare 🎺 It helps | 🧾 It costs
- You start in one step, and you see every log. {left One command} {left All logs in one place}
- But only the latest release is supported. Somebody must own the upgrades. {right Upgrades need an owner}
- Write the connections as code, and let the machine start them. {rule Write connections as code, | and let the machine start them.}
@lesson 🎺 | Connections become code. | It's for laptops, not production. | One whistle
r: Connections become code, and code can be reviewed.
j: It starts my laptop. It doesn't run production.
p: One whistle, and all play. But the rehearsal is not the wedding! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
