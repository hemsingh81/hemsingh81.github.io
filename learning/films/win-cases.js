LabFilm.kit("win-cases", `
# win-cases | 💃 | It was the music! / Read the judges' cards
@title 💃 🎵 ✉️
- A dancer loses the contest. It was the music! And the judges' letter? Oh, that's still closed. {shake 2} {hop 3}
@scene office | Rajesh, CEO ; Sandeep, head of sales ; Arjun, architect
Rajesh: We lost the garden centres. Why? {sign 🌱 Lost!}
Sandeep: Price! It's always the price! {sign 💰 The price!}
Arjun: We were the cheapest. {look arjun}
Sandeep: Then it was politics. {sign 🎭 Politics!}
- On the desk lies a letter from the client. Nobody has opened it for six weeks. {table ✉️}
@compare 🗣️ We feel | 📋 We know
- What do they feel? The price. Politics. {left It was the price} {left It was politics}
- And what do they know? Only that they were the cheapest, and lost. {right We were the cheapest} {right We lost}
@scene office | Rajesh, CEO ; Arjun, architect
- Sandeep has told the whole team: it was the price. {sign 📣 It was the price!}
Arjun: Two people have already cut the rates in the next offer. {sign ✂️ Lower rates again}
Rajesh: So a wrong reason is hurting our next offer now? {look rajesh}
- Nobody speaks. All of them look at the letter. {dark}
@decide A closed letter on the desk | ✉️
- Now you. The next offer leaves soon. What do you do?
A Cut the rates even more = You were already the cheapest. B is better: read the points.
B* Open it, read the points = Good choice! The client wrote down where you were weak.
C Ask who made the mistake = Then everybody hides, and nobody learns. B is better: read the points.
@bars Points from the client | Our price = 30 = 30 of 30 | Their price = 27 = 27 | +Our total = 79 = 79 | +Their total = 86 = 86
- For the price, NeemTree got 30 of 30. That's the best possible! {hot 1}
- But look at the total. 79 against 86. {show 3 4} {hot 4}
- So it wasn't the price. Something else is missing. {rule Read the points first. | Then explain the result.}
@lesson 💃 | A feeling isn't a reason. | Ask the client for your points. | The music was fine!
r: The reason that people remember is often wrong.
j: So ask the client for the points.
p: My wife says I dance badly. I blame the floor! {hop thing}
- On the page, you open the letter. Where did 12 points disappear?
`);
