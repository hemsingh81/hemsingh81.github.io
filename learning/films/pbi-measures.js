LabFilm.kit("pbi-measures", `
# pbi-measures | 👗 | Forty dresses at / the average price
@title 👗 ➗ 📸
- One price for forty dresses. A pen is ready at six. {hop 1}
@scene desk | Raju, wedding hall ; Sunita, owner ; Ashok, finance ; Rohan, junior developer
Raju: I need forty dresses. I pay your average price. {table 👗}
Rohan: The average is 19,131 rupees! {sign 19,131}
Ashok: No. It's 19,596. {sign 19,131 or 19,596?} {look ashok}
Sunita: Two averages? One of you gives away a dress! {shake rohan}
@compare 🧵 Rohan | 👗 Ashok
- Rohan took the average of three shops. A small shop counts as much as a big one. {left Each shop counts the same}
- Ashok added up all the dresses, and then he divided once. {right Each dress counts the same}
- Raju buys dresses, and not shops. {rule First add up, | then divide.}
@map f 📝 Formula > a 🧵 Station ; f > b 🧾 Total
- In Power BI, this formula is called a measure. {hot f}
- For Station, it uses only eight dresses. {f>a 8}
- For the total, it uses all of them. {f>b 25}
@stall
p: I sell tea and sweets. My average price is fifteen. {table 🍵🍬}
j: So I pay fifteen, and I only take the big sweets! {table 🍬🍬🍬}
r: And Gopal pays the rest.
@decide Raju's photo shows a rich dress. What now? | 📸
- Now you. At a quarter to six, Raju shows a photo. All forty must have beads and small mirrors. What do you do?
A Take 19,596 = That's the average of simple and rich dresses together. C is better.
B Take 19,131 = That's even less, and it answers a question about shops. C is better.
C* Look at the rich ones = Good choice! Make a column with groups, and use the same measure again.
@bars Average price | All = 19596 = 19,596 | +Rich = 24500 = 24,500
- For all the dresses, it's 19,596. {hot 1}
- For the rich ones, it's 24,500. {show 2} {hot 2}
- That's 4,904 rupees more, for each of forty dresses. {sign 4,904 more for each}
@lesson 👗 | First add up, then divide | An average belongs to a mix | Who buys the whole mix?
r: So first add up, and then divide.
j: And ask which things are in the average!
p: From today, big sweets have their own price. {hop thing}
- On the page, a shop earns infinity in January.
`);
