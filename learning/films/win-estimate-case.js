LabFilm.kit("win-estimate-case", `
# win-estimate-case | 🚌 | The school trip / with spare money
@title 🚌 🎟️ 💰
- A teacher plans a school trip. She adds bus, food and tickets. Then she keeps some money aside. {hop 3}
@stall
r: A water company wants a portal. We split the work into 16 parts. {num 16 | parts of work}
j: Add the likely numbers. That's 1,000 days. Done!
r: Parts can run very late, but only a little early. {sign ⏳ Late is bigger than early}
p: If it rains, my milk, sugar and customers all suffer together. {table 🌧️🫖}
@place 📊 1,000 likely | 🧮 1,076 plan | 🤝 1,200 offer
- The likely sum is 1,000 days. It had only a 7% chance. {no 1} {bubble 1 Only 7%}
- A formula with three numbers gives 1,076 days. We plan with that. {hot 2}
- We offer 1,200. The 124 days between are a reserve. {ok 3} {sign 🛟 124 days reserve}
@map a 🧩 Parts > b 🎲 Play it > c ⚠️ Add risks > d 🤝 Offer
- A small program plays the project many times. Parts go wrong together. {a>b again and again} {hot b}
- Then add five big risks by name. {b>c 5 risks} {hot c}
- Then you choose a number that 8 of 10 runs stay below. {c>d 8 of 10} {hot d}
@decide Month 6: the total looks fine | 📒
- Now you. The total still fits inside the offer. Do you check each part?
A* Yes, part by part = Good choice! One part cost much more, and that teaches you something.
B No, the total is fine = One part can be far off and hide a lesson. A is better: check each part.
C Cut the reserve now = The work isn't finished yet. A is better: check each part first.
@compare 👀 Open reserve | 🙈 Hidden padding
- A reserve on its own line is honest, and you can follow it. {left One clear line} {left Easy to follow}
- But the client can see it and ask to cut it. {right Nobody sees it} {right Nobody learns}
- Plan with the middle, and show the reserve. {rule Plan with the middle. | Show the reserve openly.}
@lesson 🚌 | Likely numbers alone mislead. | Keep a reserve that people see. | Count the bus money twice
r: Never add the likely numbers and call the sum safe.
j: And check every part while the work goes on.
p: I keep spare milk now, where everybody can see it. {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
