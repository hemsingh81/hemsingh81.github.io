LabFilm.kit("llmops-story", `
# llmops-story | 🍝 | Fast, friendly, / and the wrong dish
@title 🤵 🍝 ❓
- The waiter is quick, and very friendly. He only brings you the wrong dish. {hop 2}
@scene office | Rajesh, chief executive ; Anita, head of engineering
- The morning after the launch party. There's still some cake. {table 🎂🥂}
Rajesh: The newspapers love our AI assistant! {hop rajesh}
- Then the phone rings. {sign 📞 The first call}
Anita: Two customers asked the same thing. One got a yes, and one got a no.
@scene control | Suresh, operations lead ; Pankaj, customer success lead
- A few days later. Every light is green. {sign 🟢🟢🟢 All green}
Suresh: For me, it was a perfect launch. {hop suresh}
Pankaj: And I have 63 complaints. {sign 📨 63 complaints}
- Both of them are right. {dark}
@stall
j: How can both be right?
r: Green says: an answer came, and it was quick. Nobody measured if it was good.
p: So your waiter runs very well. But who looks at the plate? {table 🍝🤵}
@decide The next AI can change card limits | 🤖
- Now you. The boss wants to start it for everybody. What do you say?
A Yes, all lights are green = Green only says that it runs. B is better: first measure if it's good.
B* Not until we can measure it = Good choice! First the test questions, then the start.
C No, never = Then nobody gets the help. B is better: measure first, then start.
@place 1 | 📋 Test questions | +🚦 Gate | +👀 Watching
- So they write down 600 questions, and what a good answer must say. {hot 1}
- Every change must pass them first. {show 2} {1>2 test}
- And after the start, they keep watching. {show 3} {2>3 live}
@scene office | Rajesh, chief executive ; Anita, head of engineering
- Eight months later. {sign 📅 Month 8}
Rajesh: So, is it good? {look rajesh}
Anita: Yes. And today I have a number for that. {table 📊}
- It was a lot of work for one short answer. {rule Don't only ask: does it run? | Ask: is it good?}
@lesson 🍝 | Green says: it runs. | Good needs its own test. | Look at the plate
r: Green only says that it runs.
j: If it's good is another question, and I must measure it.
p: Now I look at the plate first. Last week, I ate a birthday cake for table nine! {hop thing}
- On the page, ten crises are waiting, one for each chapter. Which one is yours?
`);
