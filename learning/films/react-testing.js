LabFilm.kit("react-testing", `
# react-testing | 🚨 | The alarm that / stayed silent
@title 🚨 🍞
- Your fire alarm rings when you make toast. One night, there's a real fire. And it's silent. {shake 1}
@place ✅ 1,912 tests | +👆 Seven taps | +🛒 No order
- Thursday evening. 1,912 tests, and every one is green. {ok 1}
- In Pune, Raju taps Pay. He waits. He taps six more times. {show 2}
- No sound. No error. No hoodie. {show 3} {no 3}
@scene office night | Suresh, operations ; Manoj, platform
Suresh: Almost nobody on a phone is paying any more. {alarm}
Manoj: But everything is green! {look manoj}
- 21:26. Manoj brings the old version back. {alarm off} {sign ↩️ The old version}
@stall
j: Did no test try the Pay button?
r: One test sent the form. But it never touched the button. {sign 👆 Nobody tapped}
p: So my alarm smells every toast, and it has never seen a fire. {table 🚨🍞}
@scene office | Rohan, developer ; Kavita, architect ; Swati, tester
Rohan: This changed, and I approved it. 600 lines. {table 📄📄📄}
Kavita: Nobody can read that. It's the fault of the 600 lines, not yours. {look kavita}
Swati: Give me 400 tests that behave like Raju. {sign 🧪 400 tests like Raju}
@decide The paying test fails now and then | 🎲
- Now you. The same code, sometimes green, sometimes red. What do you do?
A Switch it off for now = That's what happened. Seven weeks later, nobody heard the fire. C is better: repair it first.
B Run it until it's green = Then you don't believe it when it's right. C is better: repair it first.
C* Repair it, then release = Good choice! Paying is too important for an alarm that's asleep.
@map a 🧪 New test > b 📱 Phone page > c 🔌 Fake server
- The new test finds the button by its name, and taps it. {a>b tap Pay}
- No order comes out? Then it's red, before any customer sees it. {cut b>c} {no b}
- {rule A test must fail | when a customer can't pay.}
@lesson 🚨 | Test what customers do. | Fail when they can't do it. | Fire, not toast
r: Test what customers do, not how the code looks.
j: And fail when they can't do it. Only then.
p: Now my alarm ignores my toast. So nobody tells me when it's black! {hop thing}
- On the page, you see how small the repair was.
`);
