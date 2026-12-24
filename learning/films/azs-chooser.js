LabFilm.kit("azs-chooser", `
# azs-chooser | 🛋️ | A sports car / for the sofa
@title 🏎️ 🛋️
- What do you do with a very good offer that isn't good for you? {shake 1}
@stall
p: A sports car, half price, only today! Shall I buy it? {sign 🏎️ Half price, only today}
j: Of course! Is it fast?
p: Very fast. But tomorrow, I have to bring home a sofa. {table 🏎️🛋️}
r: Then I must tell you about a meeting at Amit's company.
@scene office | Amit, developer ; Vikram, CTO ; Nisha, data and AI ; Ritu, cloud platform
Amit: My code takes messages from partners. It needs a new home. {sign 📨 One small job}
Vikram: Take Functions. It's made for short work.
Nisha: Or a big cluster, many machines together. It can do everything!
Ritu: The cluster that we don't have yet? {look ritu}
- Then somebody says Container Apps. Ten minutes, three answers, no decision. {sign 3 people, 3 answers}
@place 📦 What work? | +🔧 Who runs it? | +📈 Ten times more?
- Then Ritu stops talking about services. She asks about the job. {hot 1}
- Short messages, and already packed in a container. {bubble 1 A container!}
- And who looks after the machines at night? Nobody wants to. {show 2} {bubble 2 Not me!}
- Will it still fit with ten times the load? {show 3} {hot 3}
- Now the long list is short. {rule First ask about the job. | Then open the list.}
@decide One small container, no night team | 📨
- Now you. Which home do you give to Amit's code?
A* Container Apps, with a note = Good choice! It runs the container, and Azure looks after the machines. The note says why the others lost.
B The big cluster, for later = It would work. But somebody must look after it, year after year. A is better: Container Apps.
C The one that all know = Famous is not a reason. A is better: it fits a small container.
@compare 🥇 First choice | 🥈 Second choice
- The note has two names, not one. {left Container Apps} {right Functions}
- And one reason each. It takes a few minutes. {left It's a container already} {right Best for short code}
@scene office | Vikram, CTO ; Amit, developer
Vikram: Remind me. Why didn't we take Functions? {table 📄}
Amit: It's in the note. Second place, and why. {sign 📄 One note, no new meeting}
Vikram: Good. Then I can go to lunch.
@lesson 🛋️ | Ask about the job first. | Write down the second choice too. | First the sofa, then the car
r: A good service in the wrong place is a wrong service.
p: So I said no to the car. My sofa says thank you! {hop thing}
- On the page, 66 jobs wait for you, each with a first and a second choice.
`);
