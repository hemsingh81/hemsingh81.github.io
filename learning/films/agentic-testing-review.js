LabFilm.kit("agentic-testing-review", `
# agentic-testing-review | 🪞 | The mirror / by the front door
@title 🪞 🥬
- There's something green in your teeth. Who tells you, and when? {hop 2}
@stall
r: An AI agent used a command that doesn't exist. It sounded completely right! {sign Sounds right, isn't there}
r: On Monday morning, everything was red. {sign Monday: all red}
j: Then people have to look harder!
p: I smiled at a wedding all evening, with spinach in my teeth. They told me the next day! {table 🪞🥬}
@map a 🤖 Agent > m 🪞 Quick check > p 🧑 Person
- The agent writes something wrong. {a>m code}
- Four seconds later, a quick check sees it. {num 4 | seconds, not two days} {hot m}
- The agent looks in the mirror, and repairs it itself. {m>a wrong!} {ok a}
- Only then a person looks at it. {m>p code} {ok p}
@compare 🤖 AI looks | 🧑 Person looks
- Another AI can read the code first. It finds the small things. {left Looks first} {left Finds small things}
- But the last yes comes from a person. {right Says the last yes}
- The person knows what it's for. {right Knows what it's for}
@decide At night, a test is red | 🌙
- Now you. An agent may repair the code. What do you give it?
A* A few tries, no test changes = Good choice! It stops in time, and it can't break the mirror.
B All night = Then it changes the code again and again, and nobody looks. A is better: a few tries.
C The tests as well = Then it changes the test until it's green. A is better: hands off the tests.
@place | 🎲 Red by chance | 📥 Put aside | 📅 Name and date
- Some tests are red today and green tomorrow, only by chance. {shake 1}
- Soon nobody believes them. So put them aside. {hot 2}
- But with a name and a date, or they stay there for ever. {ok 3} {rule Quick and honest, | like a mirror.}
@lesson 🪞 | Tell the agent quickly. | A person has the last word. | Don't break the mirror
r: Tell the agent quickly what's wrong.
j: AI may look first, but a person has the last word.
p: There's a mirror at my stall now. I smile much less! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
