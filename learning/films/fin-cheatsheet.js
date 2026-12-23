LabFilm.kit("fin-cheatsheet", `
# fin-cheatsheet | 🍪 | Ten biscuits, / three sisters
@title 🍪 👧 👧 👧
- Ten biscuits, and three sisters. Everybody gets three. And who gets the last one? {hop 1}
@stall
r: We had to split a bill of 100 rupees into three parts. {sign 🧾 100 : 3}
j: Easy! Each one pays 33.33.
p: Three times 33.33? That makes 99.99. Who took my last coin? {table 🪙❓}
r: Nobody took it. The rounding lost it. {sign One paisa is lost}
@map a 🧾 Bill > b 👧 First ; a > c 👧 Second ; a > d 👧 Third
- So don't split rupees. Split the smallest coin, the paisa. {sign 🪙 10,000 paise}
- Everybody gets 3,333 whole coins. {a>b 3,333} {a>c 3,333} {a>d 3,333}
- One coin is left over. A fixed rule gives it to one of them. {hot b} {a>b +1} {sign 33.34 + 33.33 + 33.33}
@compare 🔢 Exact number | 🌫️ Almost exact
- Whole numbers and the type decimal keep every coin. {left Whole numbers} {left decimal}
- The type double is different. It keeps most of these numbers only almost right. {right double}
- One tiny error is nothing. Thousands of them are a real hole. {right Tiny errors add up}
@decide One coin is left over | 🪙
- Now you. Three people share, and one coin is left. What does your program do?
A Forget it, it's tiny = After many payments, the tiny coins are a big hole. C is better: a fixed rule.
B Round everybody up = Then the parts are more than the bill. C is better: a fixed rule.
C* Give it by a fixed rule = Good choice! Every coin has an owner, and the sum is right again.
@place 🧾 The bill | ➕ The parts | ✅ The same
- Before you save it, add the parts together. {hop 2}
- They must make the whole again. If one coin is missing, stop and look. {ok 3} {rule Split the smallest coin, | then add the parts again.}
@lesson 🍪 | Count whole coins. | Round once, by a fixed rule. | Who gets the last one?
r: Count in whole coins, never in almost.
j: Round only once, and give the rest by a fixed rule.
p: At my stall the last biscuit has a rule too. It's mine! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
