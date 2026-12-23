LabFilm.kit("react-custom-hooks", `
# react-custom-hooks | 🍰 | One recipe, / many cakes
@title 📖 🍰 🍰
- Two houses bake from the same recipe. In one house, somebody eats a piece. Is the other cake smaller now? {hop 2}
@stall
r: Before a big launch, PulseStream had the same three ideas written eleven times. {num 11 | copies of three ideas}
r: And every copy had its own small mistake. {sign 🐞 11 copies, 11 mistakes}
j: So we repair all eleven!
p: If the recipe says too much salt, do you repair every cake? Or the recipe? {table 📖🧂}
@map h 📖 One hook > a 🔎 Search ; h > b 💬 Comments ; h > c 🛒 Cart
- In React, such a recipe is called a custom hook. It's a function, and its name starts with use. {hot h}
- For example: wait until the typing stops, and only then ask the server. {sign ⌨️ Wait, then ask}
- Every part uses the same recipe. One repair helps them all. {h>a fixed} {h>b fixed} {h>c fixed}
@place 📖 One recipe | 🍰 Cake one | 🍰 Cake two
- But be careful. The parts share the recipe, not the cake. {hot 1}
- Two counters use the same hook. One counts to 5. {bubble 2 5}
- The other one still says 0. Each part has its own copy of the data. {bubble 3 0}
@decide Two parts must show the same number | 🔢
- Now you. The header and the cart both show the number of items. They must always agree. What do you do?
A Use the same hook twice = Then each one gets its own number, and they don't agree. C is better: one shared place.
B Copy the number across = Soon somebody forgets to copy it. C is better: one shared place.
C* Keep it in one shared place = Good choice! One number lives in one place, and both parts read it.
@compare 📖 A shared hook | 🧾 It costs
- You write the idea once, and you test it once. {left Written once} {left Tested once}
- But many people use it now. So its inputs must stay simple, and it must clean up. {right Simple inputs} {right Always clean up}
- Remember the kitchen. {rule Share the recipe, | not the cake.}
@lesson 🍰 | A hook shares the logic. | Every part has its own data. | One recipe, many cakes
r: A hook shares the logic. You repair it once.
j: But every part has its own data.
p: So my neighbour can have my recipe. But the cake stays here! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
