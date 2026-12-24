LabFilm.kit("og-pipelines", `
# og-pipelines | 😎 | The star never blinks. / He's made of cardboard
@title 😎 🍿
- A fan talks to the film star in front of the cinema. The star smiles, and never blinks! {big 1}
@scene control | Mary, production manager ; Rohan, junior developer ; David, control systems lead
- Monday morning, at an oil terminal. {sign 07:20}
Mary: Last week, 211,900 barrels went into the pipe. Only 209,600 came out. {sign In 211,900 · Out 209,600}
Rohan: So 2,300 are missing. Is it a leak? {num 2,300 | barrels missing}
- Nobody answers. The pipe is 180 kilometres long. {look david}
Mary: The patrol drives now. And you, find my barrels! {table 🚙🔎}
@scene office | Sarah, hydrocarbon accountant ; Arjun, architect
Sarah: These are the receipts for the oil. Look at the temperature. {table 🧾🧾🧾}
Arjun: 100.0. And 100.0. Seven days, always exactly the same! {sign 100.0 · 100.0 · 100.0}
Sarah: Did you ever see seven days without any weather? {look sarah}
@stall
p: I know somebody who never blinks. The star outside the cinema! {table 😎}
r: Right. The sensor was dead. The computer sent a stand-in, with a flag: not measured. {sign 🚩 Not measured!}
j: And our software threw the flag away!
@bars Where are the 2,300 barrels? | Never existed = 1886 = 1,886 | +Still in the pipe = 95 = 95 | +Nobody knows = 319 = 319
- Warm oil takes more space. It was really 118 degrees, so we counted too much. {hot 1}
- 95 barrels are still in the pipe. But 319 are left. {show 2 3} {shake 3}
@decide 319 barrels are still open | 🔎
- Now you're the detective. The meters can't measure that exactly. Do you close the case?
A Yes, the rest is small = A small leak can hide in a small rest. C is better: wait for the patrol.
B Yes, the dashboard is green = Green only says that all messages arrived. C is better: wait for the patrol.
C* No, I wait for the patrol = Good choice! The numbers say where to look. People go and look.
@scene control night | Mary, production manager ; David, control systems lead
David: The patrol found no oil. We closed the pipe for four hours. The pressure holds. {sign ✅ The pressure holds}
Mary: Then there's no leak. Case closed. {look mary}
Mary: But next time, show me the flag! {rule A stand-in isn't a measurement. | Its flag must travel with it.}
@lesson 😎 | Too calm? Look twice. | A stand-in needs a flag. | Nice smile, but it's cardboard
r: A number that never moves is suspicious.
j: And a stand-in must say that it's one.
p: My son hugged the star. The star fell over! {shake thing}
- On the page, two weeks later, barrels are missing again. Always on the same side.
`);
